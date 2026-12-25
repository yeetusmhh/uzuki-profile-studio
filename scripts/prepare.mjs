import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';

const template = await readFile('src/index.template.html', 'utf8');
const assets = [
  ['__UZUKI_LOGO_DATA__', 'assets/UzukiLogo.png', 'image/png'],
  ['__SAMPLE_AV_DATA__', 'assets/sample-avatar.jpg', 'image/jpeg'],
  ['__SAMPLE_BN_DATA__', 'assets/sample-banner.jpg', 'image/jpeg']
];
let html = template;
for (const [marker, path, mime] of assets) {
  const data = await readFile(path);
  html = html.replaceAll(marker, 'data:' + mime + ';base64,' + data.toString('base64'));
}
await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', html);
await copyFile('.build/codecs.bundle.js', 'dist/codecs.bundle.js');
