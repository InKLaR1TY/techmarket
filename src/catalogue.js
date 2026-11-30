import { readFile, mkdir, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { dualSim, normalizeFeedPhone } from './discovery-feed.js';
import { createPriceEstimator } from './pricing.js';
import { modelIdentity, supplementSpecs } from './spec-enrichment.js';
import { tokensForModel } from './query.js';

const data = name => new URL(`../data/${name}`, import.meta.url);
const cacheDir = process.env.CATALOG_CACHE_DIR
  ? pathToFileURL(resolve(process.env.CATALOG_CACHE_DIR) + '/')
  : new URL('../.cache/', import.meta.url);
const cache = new URL('catalog.json', cacheDir);
const discoveredFile = new URL('discovered.json', cacheDir);
const load = async file => JSON.parse(await readFile(file, 'utf8'));
const selection = await load(data('selection.json'));
const supplements = await load(data('specs.json'));
const bundled = await load(data('catalog.json'));
const withPrice = createPriceEstimator(bundled.phones);
const cacheAge = 24 * 60 * 60 * 1000;
export const online = process.env.CATALOG_ONLINE !== '0';
const base = new URL(process.env.CATALOG_URL || 'https://gettechapi.github.io/TechAPI/v1/smartphones/');
const feedUrl = process.env.CATALOG_FEED_URL || 'https://raw.githubusercontent.com/rinehartwang1979/phone-specs-api/master/data/phones.json';
let snapshot = await load(cache).catch(() => null);
const saved = await load(discoveredFile).catch(() => null);
const discoveries = new Map((saved?.phones ?? []).map(phone => [phone.id, phone]));
const enrichments = new Map(Object.entries(saved?.enrichments ?? {}));
const specsVersion = 1;
let feedAt = saved?.specsVersion === specsVersion ? saved.feedAt ?? 0 : 0;
let feedJob;
let nextFeed = 0;
let saveJob = Promise.resolve();
let refreshJob;
let indexJob;
let nextRefresh = 0;
const fetched = new Map();
let assembled;

function positive(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

const bool = value => typeof value === 'boolean' ? value : null;
const text = value => typeof value === 'string' && value.trim() ? value.trim() : null;

function httpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function cameraSensor(size) {
  if (positive(size) && size < 2) return size;
  const value = String(size).match(/^1\s*\/\s*(\d+(?:\.\d+)?)/);
  return value && Number(value[1]) >= 1 ? 1 / Number(value[1]) : null;
}

export function normalizePhone(raw, key = raw.slug) {
  if (!raw?.name || !raw.brand?.slug) return null;
  const cpu = raw.soc ?? {};
  const display = raw.display ?? {};
  const cameras = Array.isArray(raw.cameras) ? raw.cameras : [];
  const main = cameras.find(camera => camera.type === 'main') ?? {};
  const tele = cameras.find(camera => /tele/i.test(camera.type));
  const selfie = cameras.find(camera => /selfie|front/i.test(camera.type));
  const ultra = cameras.find(camera => /ultra.?wide/i.test(camera.type));
  const rear = cameras.filter(camera => /^(?:main|ultrawide|telephoto|depth|macro|periscope)$/i.test(camera.type));
  const connection = raw.connectivity ?? {};
  const sim = text(connection.sim) ?? text(raw.variant?.sim);
  const cellular = text(connection.network) ?? text(raw.variant?.network?.cellular);
  const local = selection[key] ?? {};
  const extra = supplements[key] ?? {};
  const brand = raw.brand.name ?? raw.brand.slug;
  const named = raw.name.toLowerCase().startsWith(brand.toLowerCase() + ' ')
    || /^(?:iphone|poco|redmi|iqoo|nubia|redmagic)\b/i.test(raw.name);
  return {
    id: key, origin: 'techapi', specsVersion, name: local.name ?? (named ? raw.name : `${brand} ${raw.name}`),
    brand: raw.brand.slug, date: raw.release_date ?? '', os: raw.os ?? '', osVersion: text(raw.os_version),
    modelNumbers: Array.isArray(raw.model_numbers) ? raw.model_numbers.filter(item => text(item)) : [],
    price: local.price ?? null, msrpUsd: positive(raw.msrp_usd), chipset: cpu.name ?? null,
    process: positive(extra.process ?? cpu.process_nm), performance: positive(raw.score?.performance),
    gpu: text(cpu.gpu_name), cpuCores: positive(cpu.cpu_cores),
    cameraScore: positive(raw.score?.camera), batteryScore: positive(raw.score?.battery),
    cameraMp: positive(extra.cameraMp ?? main.mp), aperture: positive(extra.aperture ?? main.aperture), sensorName: extra.sensorName ?? main.sensor ?? null,
    sensor: cameraSensor(main.sensor_size_inch ?? main.sensor_size ?? extra.sensor),
    ois: extra.ois ?? (typeof main.ois === 'boolean' ? main.ois : null),
    telephoto: extra.telephoto ?? (tele ? true : null), zoom: positive(extra.zoom ?? tele?.optical_zoom),
    ultrawide: ultra ? true : null, selfieMp: positive(selfie?.mp), telephotoMp: positive(tele?.mp),
    ultrawideMp: positive(ultra?.mp), rearCameraCount: rear.length || null, video: text(raw.video),
    battery: positive(raw.battery_mah), charge: positive(extra.charge ?? raw.charging_wired_w),
    wireless: positive(raw.charging_wireless_w), weight: positive(extra.weight ?? raw.weight_g),
    hasWireless: bool(raw.wireless_charging),
    width: positive(raw.dimensions?.width_mm), height: positive(raw.dimensions?.height_mm),
    depth: positive(raw.dimensions?.depth_mm), inches: positive(display.size_inch),
    display: display.type ?? null, refresh: positive(extra.refresh ?? display.refresh_hz),
    resolution: text(display.resolution), ppi: positive(display.ppi),
    brightness: positive(display.brightness_nits), pwm: positive(display.pwm_hz ?? extra.pwm),
    ram: positive(raw.ram_gb), storage: Array.isArray(raw.storage_options_gb) ? raw.storage_options_gb.filter(positive) : [],
    ufs: raw.storage_type ?? extra.ufs ?? null, ip: (extra.ip ?? raw.ip_rating)?.toUpperCase() ?? null,
    wifi: text(connection.wifi) ?? text(connection.wlan), bluetooth: text(connection.bluetooth), usb: text(connection.usb),
    sim, dualSim: bool(connection.dual_sim) ?? dualSim(sim), material: text(raw.body?.material),
    nfc: extra.nfc ?? bool(connection.nfc), esim: bool(connection.esim) ?? (/\besim\b/i.test(sim) ? true : null),
    network5g: bool(connection.network_5g ?? connection['5g'])
      ?? (cellular ? /\b5g\b/i.test(cellular) : /\b5g\b/i.test(key) ? true : null),
    sources: [...new Set([extra.source, ...(raw.source_urls ?? [])].map(httpsUrl).filter(Boolean))]
  };
}

async function requestJson(path, timeout = 6000) {
  const response = await fetch(new URL(path, base), { signal: AbortSignal.timeout(timeout) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`TechAPI HTTP ${response.status}`);
  return response.json();
}

function lookup(key) {
  if (!/^[a-z0-9][a-z0-9-]{0,150}$/.test(key)) return Promise.resolve(null);
  if (fetched.size >= 200 && !fetched.has(key)) fetched.delete(fetched.keys().next().value);
  const previous = fetched.get(key);
  if (previous && previous.until > Date.now()) return previous.result;
  const record = { until: Date.now() + cacheAge };
  record.result = requestJson(`${key}/index.json`)
    .then(raw => raw && normalizePhone(raw, key))
    .catch(() => {
      if (fetched.get(key) === record) fetched.delete(key);
      return null;
    });
  fetched.set(key, record);
  return record.result;
}

function basePhones() {
  const phones = new Map(bundled.phones.map(phone => [phone.id, phone]));
  for (const phone of snapshot?.phones ?? []) {
    const documented = Object.fromEntries(Object.entries(phone).filter(([, value]) =>
      value != null && value !== '' && (!Array.isArray(value) || value.length)));
    phones.set(phone.id, { ...phones.get(phone.id), ...documented });
  }
  return phones;
}

export function catalogue() {
  if (assembled) return assembled;
  const phones = basePhones();
  for (const phone of discoveries.values()) phones.set(phone.id, phone);
  for (const [id, extra] of enrichments) {
    const phone = phones.get(id);
    if (!phone) continue;
    const fallback = Object.fromEntries(Object.entries(extra).filter(([key]) => phone[key] == null && key !== 'sources'));
    if (Object.keys(fallback).length) phones.set(id, { ...phone, ...fallback, sources: [...new Set([...phone.sources, ...extra.sources])] });
  }
  assembled = { phones: [...phones.values()].map(withPrice), date: snapshot?.date ?? bundled.date };
  return assembled;
}

async function save(file, value) {
  const temporary = new URL(`${file.pathname.split('/').pop()}-${process.pid}.tmp`, cacheDir);
  await mkdir(cacheDir, { recursive: true });
  await writeFile(temporary, JSON.stringify(value));
  await rename(temporary, file);
}

export async function saveDiscoveries(phones, updatedFeedAt) {
  const known = new Map([...basePhones().values(), ...discoveries.values()].map(phone => [modelIdentity(phone), phone]));
  for (const phone of phones) {
    const key = modelIdentity(phone);
    const previous = known.get(key);
    if (previous && previous.origin !== 'feed' && phone.origin === 'feed') {
      const extra = supplementSpecs(previous, phone);
      if (extra) enrichments.set(previous.id, extra);
      continue;
    }
    if (previous && previous.id !== phone.id && !(previous.origin === 'feed' && phone.origin !== 'feed')) continue;
    if (previous) discoveries.delete(previous.id);
    discoveries.set(phone.id, phone);
    known.set(key, phone);
  }
  assembled = undefined;
  if (updatedFeedAt) feedAt = updatedFeedAt;
  saveJob = saveJob.catch(() => {}).then(() => save(discoveredFile, {
    feedAt, specsVersion, phones: [...discoveries.values()], enrichments: Object.fromEntries(enrichments)
  }));
  await saveJob;
}

export function discoverFromFeed() {
  if (!online || Date.now() - feedAt < cacheAge || Date.now() < nextFeed) return Promise.resolve(false);
  if (feedJob) return feedJob;
  feedJob = (async () => {
    const response = await fetch(feedUrl, { signal: AbortSignal.timeout(6500) });
    if (!response.ok) throw new Error(`Phone Specs HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error('Unexpected phone feed');
    const phones = data.map(normalizeFeedPhone).filter(Boolean);
    if (!phones.length) throw new Error('Empty phone feed');
    const previousFeedAt = feedAt;
    try {
      await saveDiscoveries(phones, Date.now());
    } catch (error) {
      feedAt = previousFeedAt;
      throw error;
    }
    return true;
  })().catch(error => {
    nextFeed = Date.now() + 60_000;
    throw error;
  }).finally(() => { feedJob = undefined; });
  return feedJob;
}

export async function refreshCatalogue() {
  if (!online) return false;
  if (refreshJob) return refreshJob;
  if (Date.now() < nextRefresh || (snapshot?.specsVersion === specsVersion
    && Date.now() - Date.parse(snapshot.date) < cacheAge)) return false;
  nextRefresh = Date.now() + 10 * 60 * 1000;
  refreshJob = (async () => {
    const outdated = [...discoveries.values()].filter(phone => phone.origin === 'techapi' && phone.specsVersion !== specsVersion)
      .slice(0, 20).map(phone => phone.id);
    const keys = [...Object.keys(selection), ...outdated];
    const phones = [];
    for (let index = 0; index < keys.length; index += 10) {
      const batch = (await Promise.all(keys.slice(index, index + 10).map(lookup))).filter(Boolean);
      phones.push(...batch);
      if (!index && !batch.length) return false;
    }
    if (phones.length < keys.length * 0.8) return false;
    const merged = new Map(bundled.phones.map(phone => [phone.id, phone]));
    for (const phone of snapshot?.phones ?? []) merged.set(phone.id, phone);
    for (const phone of phones.filter(phone => Object.hasOwn(selection, phone.id))) merged.set(phone.id, phone);
    const updated = { date: new Date().toISOString(), specsVersion, phones: [...merged.values()] };
    try {
      await save(cache, updated);
    } catch (error) {
      console.warn('Кеш каталога недоступен', error.code ?? error.name);
    }
    snapshot = updated;
    assembled = undefined;
    const restored = phones.filter(phone => outdated.includes(phone.id));
    if (restored.length) await saveDiscoveries(restored);
    return true;
  })().finally(() => { refreshJob = undefined; });
  return refreshJob;
}

function onlineIndex() {
  if (indexJob) return indexJob;
  indexJob = requestJson('index.json', 8500).then(data => {
    if (!Array.isArray(data?.results)) return [];
    return data.results.map(entry => ({ slug: entry.slug, words: tokensForModel(entry.name) }));
  }).catch(() => {
    indexJob = undefined;
    return [];
  });
  return indexJob;
}

export async function findOnlineModels(modelHints) {
  if (!online) return [];
  const hints = modelHints.filter(hint => !hint.excluded).slice(0, 3);
  if (!hints.length) return [];
  const direct = await Promise.all(hints.map(async hint => {
    const key = hint.words.join('-');
    const keys = hint.brand && !key.startsWith(hint.brand + '-') ? [key, `${hint.brand}-${key}`] : [key];
    const phones = (await Promise.all(keys.map(lookup))).filter(phone => phone
      && (!hint.brand || (hint.brand === phone.brand || (hint.brand === 'xiaomi' && /poco|redmi/.test(phone.brand)))));
    return phones.length ? phones : null;
  }));
  const unresolved = hints.filter((_, index) => !direct[index]);
  if (!unresolved.length) return direct.flat();
  const index = await onlineIndex();
  const candidates = new Set();
  for (const hint of unresolved) {
    const matches = index.filter(entry => hint.words.every(word => entry.words.includes(word)));
    matches.sort((a, b) => a.words.length - b.words.length || a.slug.length - b.slug.length);
    for (const match of matches.slice(0, 6)) candidates.add(match.slug);
  }
  return [...direct.flat().filter(Boolean), ...(await Promise.all([...candidates].map(lookup))).filter(Boolean)];
}
