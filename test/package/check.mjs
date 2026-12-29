// Checks the package as users get it: packs it, unpacks it into a temporary
// project, loads it through `require` and `import`, and type-checks types.mts
// and every ```typescript block in README.md against it. Run a build first.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '../..');
const project = mkdtempSync(join(tmpdir(), 'error-extender-'));
const run = (command, args, cwd = project) =>
  execFileSync(command, args, { cwd, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' });

try {
  const packed = run('npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', project], root);
  const [{ filename }] = Object.values(JSON.parse(packed));
  const installed = join(project, 'node_modules/error-extender');
  mkdirSync(installed, { recursive: true });
  run('tar', ['-xzf', filename, '-C', installed, '--strip-components=1']);

  for (const file of ['smoke.cjs', 'smoke.mjs', 'types.mts']) {
    cpSync(join(import.meta.dirname, file), join(project, file));
  }
  for (const file of ['smoke.cjs', 'smoke.mjs']) run(process.execPath, [file]);

  // Files are named after the README line their block starts on.
  const readme = readFileSync(join(root, 'README.md'), 'utf8');
  const examples = [...readme.matchAll(/^```typescript\n(.*?)^```$/gms)].map((match) => {
    const line = readme.slice(0, match.index).split('\n').length + 1;
    const file = `readme-line-${line}.ts`;
    writeFileSync(join(project, file), `${match[1]}\nexport {};\n`);
    return file;
  });
  if (examples.length === 0) throw new Error('found no typescript blocks in README.md');

  try {
    run(process.execPath, [
      join(root, 'node_modules/typescript/bin/tsc'),
      '--ignoreConfig', '--noEmit', '--strict', '--target', 'es2022', '--module', 'nodenext',
      '--typeRoots', join(root, 'node_modules/@types'), '--types', 'node',
      'types.mts', ...examples,
    ]);
  } catch (error) {
    throw new Error(`type check failed:\n${error.stdout}`);
  }
  console.log(`Package OK: require, import, types, and ${examples.length} README examples.`);
} finally {
  rmSync(project, { recursive: true, force: true });
}
