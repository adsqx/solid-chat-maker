import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('public JSX contracts and typed stream fields compile in strict mode', () => {
  execFileSync(process.execPath, [
    fileURLToPath(import.meta.resolve('typescript/bin/tsc')),
    '--noEmit', '--strict', '--skipLibCheck', '--target', 'ES2022',
    '--module', 'NodeNext', '--jsx', 'preserve',
    fileURLToPath(new URL('./types.tsx', import.meta.url))
  ], { stdio: 'inherit' });
});
