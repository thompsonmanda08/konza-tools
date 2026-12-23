/**
 * Copies the files pdf.js fetches only when a PDF needs them: decoders for
 * scans, fonts and character maps. They need a folder with fixed names, which
 * the bundler cannot give. The version in the path keeps old copies out of use.
 */
import { cp, mkdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';

const web = path.resolve(import.meta.dirname, '..');
const source = path.join(web, 'node_modules/pdfjs-dist');
const { version } = JSON.parse(
  await readFile(path.join(source, 'package.json'), 'utf8'),
);
const all = path.join(web, 'public/pdfjs');
const target = path.join(all, version);

await rm(all, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await cp(path.join(source, 'LICENSE'), path.join(target, 'LICENSE'));
for (const folder of ['cmaps', 'standard_fonts', 'iccs', 'wasm']) {
  await cp(path.join(source, folder), path.join(target, folder), {
    recursive: true,
  });
}
