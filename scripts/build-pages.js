import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const assets = [
  'public/app.js', 'public/view.js', 'public/expert-ui.js', 'public/expert-fields.js',
  'public/styles.css', 'public/custom.css', 'public/inter-latin.woff2', 'public/inter-cyrillic.woff2',
  'public/INTER-LICENSE.txt', 'public/TAILWIND-LICENSE.txt',
  'src/search.js', 'src/query.js', 'src/ranking.js', 'src/pricing.js', 'src/expert-filter.js',
  'data/catalog.json'
];

await Promise.all(['public/', 'src/', 'data/'].map(directory => mkdir(new URL(directory, dist), { recursive: true })));
await Promise.all(assets.map(file => copyFile(new URL(file, root), new URL(file, dist))));
await copyFile(new URL('scripts/pages-api.js', root), new URL('public/api.js', dist));
const html = await readFile(new URL('public/index.html', root), 'utf8');
await writeFile(new URL('index.html', dist), html.replace(/(href|src)="\.\//g, '$1="./public/'));
await writeFile(new URL('data/README.md', dist), [
  '# Каталог смартфонов',
  '',
  'Нормализованный снимок данных [TechAPI](https://github.com/GetTechAPI/TechAPI).',
  'Лицензия [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).',
  ''
].join('\n'));
