import { copyFile, mkdir } from 'node:fs/promises';
import { build } from 'esbuild';

await mkdir('public', { recursive: true });
await build({
  entryPoints: ['client/main.jsx'],
  bundle: true,
  minify: true,
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  outfile: 'public/app.js',
});
await copyFile('client/index.html', 'public/index.html');
await copyFile('client/styles.css', 'public/styles.css');
console.log('Built public/');
