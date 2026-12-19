import { defineConfig, type Plugin } from 'vitest/config';
import preact from '@preact/preset-vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/** Schreibt nach dem Build dist/sw.js mit der Dateiliste und einer Version aus dem Inhalt. */
function serviceWorker(): Plugin {
  let ausgabe = 'dist';
  const sammle = (ordner: string): string[] =>
    readdirSync(ordner).flatMap((n) => {
      const pfad = join(ordner, n);
      return statSync(pfad).isDirectory() ? sammle(pfad) : [pfad];
    });
  return {
    name: 'service-worker',
    apply: 'build',
    configResolved(c) {
      ausgabe = c.build.outDir;
    },
    closeBundle() {
      const dateien = sammle(ausgabe)
        .map((f) => relative(ausgabe, f).split('\\').join('/'))
        .filter((f) => f !== 'sw.js')
        .sort();
      const hash = createHash('sha256');
      for (const f of dateien) hash.update(f).update(readFileSync(join(ausgabe, f)));
      const liste = ['./', ...dateien.map((f) => './' + f)];
      const vorlage = readFileSync('scripts/sw.template.js', 'utf8')
        .replace('__VERSION__', 'bennotiert-' + hash.digest('hex').slice(0, 12))
        .replace('__FILES__', JSON.stringify(liste));
      writeFileSync(join(ausgabe, 'sw.js'), vorlage);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [preact(), serviceWorker()],
  test: { environment: 'node', setupFiles: ['./src/test-setup.ts'] },
});
