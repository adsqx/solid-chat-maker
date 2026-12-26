// The same tests on Solid 2: dist and test beside the install in this folder. Run after `npm run build`.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const home = dirname(fileURLToPath(import.meta.url)), root = dirname(home), work = join(home, 'work'), modules = join(work, 'node_modules');
const run = (command, args, cwd) => spawnSync(command, args, { cwd, stdio: 'inherit' }).status ?? 1;
if (!existsSync(join(home, 'node_modules/solid-js')) && run('npm', ['ci'], home)) process.exit(1);
rmSync(work, { recursive: true, force: true });
for (const name of ['dist', 'test', 'package.json']) cpSync(join(root, name), join(work, name), { recursive: true });
mkdirSync(modules);
const own = name => /^(solid-js|@solidjs)$/.test(name);
for (const [from, wanted] of [[join(root, 'node_modules'), name => !own(name)], [join(home, 'node_modules'), own]])
  for (const name of readdirSync(from)) if (!name.startsWith('.') && wanted(name)) symlinkSync(join(from, name), join(modules, name));
for (const name of readdirSync(join(work, 'test'))) if (name !== 'support') {
  const file = join(work, 'test', name);
  writeFileSync(file, readFileSync(file, 'utf8').replaceAll('solid-js/web', '@solidjs/web').replace('@jsxImportSource solid-js', '@jsxImportSource @solidjs/web')
    .replace("'--jsx', 'preserve',", "'--jsx', 'preserve', '--customConditions', 'solid-2',"));
}
// The whole source against the types of 2, then the tests.
const code = run('npx', ['tsc', '-p', join(home, 'tsconfig.check.json')], root)
  || run('node', ['--conditions=browser', '--conditions=solid-2', '--test', ...readdirSync(join(work, 'test')).filter(name => name.endsWith('.test.mjs')).map(name => 'test/' + name)], work);
if (!process.env.KEEP) rmSync(work, { recursive: true, force: true });
process.exit(code);
