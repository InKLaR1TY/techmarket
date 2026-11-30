import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { catalogue, discoverFromFeed, findOnlineModels, online, refreshCatalogue, saveDiscoveries } from './src/catalogue.js';
import { matchesModel } from './src/ranking.js';
import { readSearch, searchCatalogue } from './src/search.js';

const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/phone_working_v7.html', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/custom.css', ['custom.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/api.js', ['api.js', 'text/javascript; charset=utf-8']],
  ['/view.js', ['view.js', 'text/javascript; charset=utf-8']],
  ['/expert-fields.js', ['expert-fields.js', 'text/javascript; charset=utf-8']],
  ['/expert-ui.js', ['expert-ui.js', 'text/javascript; charset=utf-8']],
  ['/inter-latin.woff2', ['inter-latin.woff2', 'font/woff2']],
  ['/inter-cyrillic.woff2', ['inter-cyrillic.woff2', 'font/woff2']]
]);

function json(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(data));
}

async function extendCatalogue(local, query) {
  const missing = query.modelHints.filter(hint => !hint.excluded && !local.phones.some(phone => matchesModel(phone, hint)));
  const exact = missing.length ? findOnlineModels(missing).then(phones =>
    phones.length && saveDiscoveries(phones.filter(phone => missing.some(hint => matchesModel(phone, hint))))) : false;
  const outcome = await Promise.allSettled([discoverFromFeed(), exact]);
  const updated = catalogue();
  const ids = new Set(local.phones.map(phone => phone.id));
  return {
    ...updated,
    added: updated.phones.filter(phone => !ids.has(phone.id)),
    onlineError: outcome.some(result => result.status === 'rejected')
  };
}

const server = createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  try {
    const { pathname, searchParams } = new URL(request.url, 'http://localhost');
    if (request.method !== 'GET') return json(response, 405, { error: 'Метод недоступен.' });
    if (pathname === '/favicon.ico') {
      response.writeHead(204);
      return response.end();
    }
    if (pathname === '/api/search' || pathname === '/api/catalog') {
      let search;
      try {
        search = readSearch(pathname === '/api/catalog', searchParams);
      } catch (error) {
        return json(response, 400, { error: error.message });
      }
      void refreshCatalogue().catch(error => console.warn('Сбой обновления каталога', error.name));
      const local = catalogue();
      const external = online && searchParams.get('online') === '1';
      const snapshot = external ? await extendCatalogue(local, search.query) : local;
      return json(response, 200, searchCatalogue(search, snapshot, online));
    }
    const asset = assets.get(pathname);
    if (!asset) return json(response, 404, { error: 'Страница не найдена.' });
    const [file, contentType] = asset;
    const body = await readFile(new URL(`./public/${file}`, import.meta.url));
    response.writeHead(200, { 'Content-Type': contentType });
    response.end(body);
  } catch (error) {
    console.error('Ошибка запроса', error);
    if (!response.headersSent) json(response, 500, { error: 'Не удалось загрузить результаты. Повторите поиск.' });
    else response.end();
  }
});

const port = Number(process.env.PORT || 3000);
server.listen(port, '127.0.0.1', () => console.log(`TechMarket — http://127.0.0.1:${server.address().port}`));
