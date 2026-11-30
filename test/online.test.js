import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const cache = new URL('../.cache/', import.meta.url);
const root = new URL('../', import.meta.url);

async function startApp(env) {
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root, env: { ...process.env, PORT: '0', ...env }, stdio: ['ignore', 'pipe', 'inherit']
  });
  let address;
  for await (const chunk of child.stdout) {
    address = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
    if (address) break;
  }
  assert.ok(address);
  return {
    get: async (path, params) => {
      const response = await fetch(`${address}${path}?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(9000) });
      assert.equal(response.status, 200);
      return response.json();
    },
    async stop() {
      if (child.exitCode !== null || child.signalCode !== null) return;
      const ended = once(child, 'exit');
      child.kill();
      await ended;
    }
  };
}

test('оба режима показывают локальные данные, догружают модели и используют их после перезапуска', { timeout: 20000 }, async t => {
  await mkdir(cache, { recursive: true });
  const dir = await mkdtemp(fileURLToPath(new URL('online-test-', cache)));
  t.after(() => rm(dir, { recursive: true, force: true }));
  let requests = 0;
  let detailRequests = 0;
  let release;
  const waitForRelease = new Promise(resolve => { release = resolve; });
  const source = createServer(async (request, response) => {
    if (request.url === '/xperia-99/index.json') {
      detailRequests++;
      response.setHeader('Content-Type', 'application/json');
      return response.end(JSON.stringify({
        slug: 'xperia-99', name: 'Xperia 99', brand: { slug: 'sony', name: 'Sony' },
        battery_mah: 5400, ip_rating: 'IP68', os: 'Android', release_date: '2026-11-01'
      }));
    }
    if (request.url !== '/feed') {
      response.writeHead(404);
      return response.end();
    }
    requests++;
    await waitForRelease;
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify([
      {
        id: 'sony_test', brand: 'Sony', model: 'Xperia Test',
        battery_capacity: '7400mAh', nfc: true, os: 'Android 15',
        refresh_rate: '120Hz', water_resistance: 'IP68', launch_date: '2026-11-01',
        screen_type: 'OLED', screen_size: '6.3', storage: '512GB', ram: '12GB',
        network_5g: true, sim_type: 'Dual SIM + eSIM', storage_expandable: true,
        charging_wireless: '15W', headphone_jack: true, infrared: false,
        dimensions: '145.3x70.5x7.8mm', video: '4K@60fps'
      },
      {
        id: 'duplicate', brand: 'Xiaomi', model: 'POCO X6 Pro',
        battery_capacity: '5000mAh'
      }
    ]));
  });
  await new Promise(resolve => source.listen(0, '127.0.0.1', resolve));
  t.after(() => { release(); source.closeAllConnections(); source.close(); });
  const sourceAddress = `http://127.0.0.1:${source.address().port}/`;
  const config = { CATALOG_CACHE_DIR: dir, CATALOG_FEED_URL: sourceAddress + 'feed', CATALOG_URL: sourceAddress, CATALOG_ONLINE: '1' };
  const app = await startApp(config);
  t.after(() => app.stop());
  const query = 'Android и батарея от 5500 мАч';
  const onlineSearch = app.get('/api/search', { q: query, online: '1' });
  const onlineExpert = app.get('/api/catalog', { q: 'Sony', check: 'ip68', online: '1' });
  const local = await app.get('/api/search', { q: query });
  const initialExpert = await app.get('/api/catalog', { q: 'Sony', check: 'ip68' });
  assert.ok(local.matched);
  assert.ok(initialExpert.total);
  assert.ok(local.results.every(item => item.phone.id !== 'feed-sony_test'));
  release();
  const [expanded, expert] = await Promise.all([onlineSearch, onlineExpert]);
  assert.equal(expanded.catalogSize, local.catalogSize + 1);
  assert.equal(expanded.onlineMatches, 1);
  assert.equal(expanded.additional[0].phone.id, 'feed-sony_test');
  assert.equal(expert.total, initialExpert.total + 1);
  const advanced = new URLSearchParams({
    q: 'Xperia Test', panel: 'oled', inchesMax: '6.3', depthMax: '7.8',
    refreshMin: '120', ramMin: '12', storageMin: '512', wirelessMin: '15'
  });
  for (const check of ['nfc', 'video4k', 'ip68', 'microSD', 'network5g', 'esim', 'dualSim', 'wireless', 'headphoneJack']) {
    advanced.append('check', check);
  }
  const exactSpecs = await app.get('/api/catalog', advanced);
  assert.equal(exactSpecs.total, 1);
  assert.equal(exactSpecs.results[0].video, '4K@60fps');
  advanced.append('check', 'infrared');
  assert.equal((await app.get('/api/catalog', advanced)).total, 0);
  const estimate = expanded.additional[0].phone.price;
  assert.ok(Number.isFinite(estimate) && estimate > 0);
  assert.equal(expanded.additional[0].phone.priceEstimated, true);
  const budgeted = await app.get('/api/search', { q: `до ${estimate} ₽ с NFC и батареей от 7000 мАч` });
  assert.ok(budgeted.results.some(({ phone }) => phone.id === 'feed-sony_test'));
  const filtered = await app.get('/api/catalog', { q: 'Xperia Test', max: estimate - 1 });
  assert.equal(filtered.total, 0);
  const detail = await app.get('/api/search', { q: 'Sony Xperia 99', online: '1' });
  assert.equal(detail.results[0].phone.id, 'xperia-99');
  const disk = JSON.parse(await readFile(`${dir}/discovered.json`, 'utf8'));
  assert.deepEqual(disk.phones.map(phone => phone.id), ['feed-sony_test', 'xperia-99']);
  await app.stop();
  const restarted = await startApp(config);
  t.after(() => restarted.stop());
  const repeated = await restarted.get('/api/catalog', { q: 'Sony', check: 'ip68', online: '1' });
  assert.equal(repeated.total, expert.total + 1);
  assert.equal(repeated.results.find(phone => phone.id === 'feed-sony_test').price, estimate);
  assert.equal(repeated.onlineMatches, 0);
  const repeatedDetail = await restarted.get('/api/search', { q: 'Sony Xperia 99', online: '1' });
  assert.equal(repeatedDetail.results[0].phone.id, 'xperia-99');
  assert.equal(repeatedDetail.onlineMatches, 0);
  assert.equal(requests, 1);
  assert.equal(detailRequests, 1);
});
