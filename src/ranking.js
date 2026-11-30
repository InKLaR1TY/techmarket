import { closeWord, normalize, tokensForExpert, tokensForModel } from './query.js';
import { matchesExpertSpecs } from './expert-filter.js';

const compareDate = (a, b) => (b.date ?? '').localeCompare(a.date ?? '') || a.name.localeCompare(b.name);
const priceOrder = (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) || compareDate(a, b);
const clamp = value => Math.max(0, Math.min(1, value));
const scale = (value, low, high) => value ? clamp((value - low) / (high - low)) : 0;
const has = value => value !== null && value !== undefined && value !== '';

function matchBrand(phone, { brand, family }) {
  const sameBrand = phone.brand === brand
    || (brand === 'xiaomi' && ['poco', 'redmi'].includes(phone.brand))
    || (brand === 'vivo' && phone.brand === 'iqoo');
  return sameBrand && (!family || tokensForModel(phone.name).includes(family));
}

export function matchesModel(phone, hint) {
  if (hint.brand && !matchBrand(phone, hint)) return false;
  const tokens = tokensForModel(phone.name);
  const variants = ['pro', 'plus', 'ultra', 'max', 'mini', 'fe', 'lite', 'e', 'fusion', 'power'];
  return hint.words.every(word => tokens.includes(word))
    && !tokens.some(word => variants.includes(word) && !hint.words.includes(word));
}

function matchesPrice(phone, { min, max, target }) {
  if (min === undefined && max === undefined && target === undefined) return true;
  return has(phone.price) && phone.price >= (min ?? 0) && phone.price <= (max ?? Infinity);
}

const metricLabels = {
  battery: ['АКБ', 'мАч'], refresh: ['Экран', 'Гц'], charge: ['Зарядка', 'Вт'],
  ram: ['ОЗУ', 'ГБ'], storage: ['Накопитель', 'ГБ'], inches: ['Диагональ', '″'],
  weight: ['Вес', 'г'], cameraMp: ['Камера', 'Мп']
};

const featureLabels = {
  nfc:'NFC', esim:'eSIM', ois:'OIS', oled:'OLED / AMOLED', ip68:'IP68', ip69:'IP69', ip67:'IP67',
  '5g':'5G', ios:'iOS', android:'Android', wireless:'беспроводная зарядка',
  water:'влагозащита IPX7–IPX9', ufs:'UFS 4.0'
};

function feature(phone, key) {
  switch (key) {
    case 'oled': return phone.display ? /oled/i.test(phone.display) : null;
    case 'ip68': case 'ip69': case 'ip67': return phone.ip ? phone.ip.includes(key.toUpperCase()) : null;
    case 'water': return phone.ip ? /IP[\dX][789]/i.test(phone.ip) : null;
    case 'ios': case 'android': return phone.os ? phone.os.toLowerCase().startsWith(key) : null;
    case 'wireless': return phone.wireless ? true : null;
    case '5g': return phone.network5g;
    case 'ufs': return phone.ufs ? /\b4\.0\b/.test(phone.ufs) : null;
    default: return phone[key];
  }
}

function meetsMetric(phone, key, bound) {
  const options = key === 'storage' ? phone.storage : [phone[key]];
  return options.some(value => has(value)
    && value >= (bound.lower ?? 0) && (bound.max ? value <= bound.value : value >= bound.value));
}

const intentLabels = {
  night: 'ночная съёмка', camera: 'камера', battery: 'автономность', gaming: 'игры',
  compact: 'компактность', cheap: 'экономия', fastCharge: 'быстрая зарядка', zoom: 'оптический зум',
  everyday: 'повседневные задачи'
};

function preference(phone, key, query) {
  switch (key) {
    case 'night':
      return 0.45 * Number(phone.ois === true) + 0.35 * scale(phone.sensor, 0.38, 0.8)
        + 0.2 * scale(phone.aperture && 1 / phone.aperture, 0.4, 0.72);
    case 'camera':
      return 0.55 * scale(phone.cameraScore, 15, 75) + 0.3 * Number(phone.ois === true)
        + 0.15 * scale(phone.sensor, 0.38, 0.8);
    case 'battery':
      return 0.85 * scale(phone.battery, 3200, query.twoDays ? 7000 : 6200)
        + 0.15 * scale(phone.batteryScore, 30, 80);
    case 'gaming':
      return 0.75 * scale(phone.performance, 30, 94) + 0.15 * scale(phone.refresh, 60, 144)
        + 0.1 * scale(phone.ram, 4, 12);
    case 'compact':
      return 0.45 * scale(phone.inches && 8 - phone.inches, 1, 2.1)
        + 0.3 * scale(phone.weight && 300 - phone.weight, 60, 145)
        + 0.25 * scale(phone.width && 100 - phone.width, 20, 33);
    case 'cheap': return scale(phone.price && 110000 - phone.price, 40000, 100000);
    case 'fastCharge': return scale(phone.charge, 15, 100);
    case 'zoom': return phone.telephoto ? 0.3 + 0.7 * scale(phone.zoom, 1, 5) : 0;
    case 'everyday':
      return 0.35 * scale(phone.battery, 3000, 5500) + 0.35 * preference(phone, 'cheap', query)
        + 0.3 * scale(phone.inches, 5.5, 6.7);
    default: return 0;
  }
}

function reasons(phone, query) {
  const list = [];
  if (query.wanted.camera && phone.ois) list.push('оптическая стабилизация');
  if (query.wanted.camera && phone.sensor) list.push(`сенсор 1/${(1 / phone.sensor).toFixed(2)}″`);
  if (query.wanted.gaming && phone.chipset) list.push(phone.chipset);
  if ((query.wanted.gaming || query.metrics.refresh) && phone.refresh) list.push(`экран ${phone.refresh} Гц`);
  if ((query.wanted.battery || query.metrics.battery) && phone.battery) list.push(`АКБ ${phone.battery} мАч`);
  if ((query.wanted.compact || query.metrics.inches) && phone.inches) list.push(`диагональ ${phone.inches}″`);
  if ((query.wanted.compact || query.metrics.weight) && phone.weight) list.push(`вес ${phone.weight} г`);
  if ((query.wanted.fastCharge || query.metrics.charge) && phone.charge) list.push(`зарядка ${phone.charge} Вт`);
  if (query.wanted.zoom && phone.telephoto) list.push(phone.zoom ? `оптический зум ${phone.zoom}×` : 'телеобъектив');
  if (query.metrics.storage) list.push(`накопитель ${phone.storage.join(' / ')} ГБ`);
  if (query.metrics.ram && phone.ram) list.push(`${phone.ram} ГБ ОЗУ`);
  if (query.metrics.cameraMp && phone.cameraMp) list.push(`камера ${phone.cameraMp} Мп`);
  for (const [key, required] of Object.entries(query.features)) list.push(required ? featureLabels[key] : `без ${featureLabels[key]}`);
  if (phone.price && (has(query.budget.min) || has(query.budget.max) || has(query.budget.target) || query.wanted.cheap)) {
    list.push(`ориентир ${phone.price.toLocaleString('ru-RU')} ₽`);
  }
  return [...new Set(list)].join(' · ') || phone.chipset || 'См. технические характеристики';
}

export function recommend(phones, query) {
  const positiveModels = query.modelHints.filter(hint => !hint.excluded);
  const forbiddenModels = query.modelHints.filter(hint => hint.excluded);
  const brands = query.brandHints.filter(hint => !hint.excluded);
  const forbiddenBrands = query.brandHints.filter(hint => hint.excluded
    && !forbiddenModels.some(model => model.brand === hint.brand));
  const metrics = Object.entries(query.metrics).filter(([, bound]) => bound);
  const features = Object.entries(query.features);
  const intents = Object.keys(query.wanted).filter(intent => intent !== 'camera' || !query.wanted.night);
  const active = positiveModels.length || forbiddenModels.length || brands.length || forbiddenBrands.length
    || metrics.length || features.length || intents.length || Object.keys(query.budget).length;
  if (!active) return { recognized: false, results: [], matched: 0 };
  const matched = phones.filter(phone => matchesPrice(phone, query.budget)
    && (!positiveModels.length || positiveModels.some(hint => matchesModel(phone, hint)))
    && (positiveModels.length || !brands.length || brands.some(hint => matchBrand(phone, hint)))
    && !forbiddenModels.some(hint => matchesModel(phone, hint))
    && !forbiddenBrands.some(hint => matchBrand(phone, hint))
    && metrics.every(([key, bound]) => meetsMetric(phone, key, bound))
    && features.every(([key, needed]) => feature(phone, key) === needed));

  const scored = matched.map(phone => {
    const weights = intents.map(intent => preference(phone, intent, query));
    const useCase = weights.length ? weights.reduce((sum, value) => sum + value, 0) / weights.length : 0;
    const proximity = query.budget.target && phone.price
      ? clamp(1 - Math.abs(phone.price - query.budget.target) / query.budget.target) : 0;
    return { phone, score: useCase + proximity, reasons: reasons(phone, query) };
  });
  scored.sort((a, b) => b.score - a.score || compareDate(a.phone, b.phone));
  return { recognized: true, results: scored.slice(0, 3).map(({ phone, reasons }) => ({ phone, reasons })), matched: matched.length };
}

export function describe(query) {
  const { min, max, target } = query.budget;
  const price = value => `${value.toLocaleString('ru-RU')} ₽`;
  const budget = [has(min) && `от ${price(min)}`, has(max) && `до ${price(max)}`, has(target) && `около ${price(target)}`].filter(Boolean).join(' ');
  const parameters = [
    ...Object.keys(query.wanted).map(key => intentLabels[key]),
    ...query.modelHints.map(hint => `${hint.excluded ? 'без ' : ''}${hint.words.join(' ')}`),
    ...(!query.modelHints.length ? query.brandHints.map(hint => `${hint.excluded ? 'без ' : ''}${hint.family ?? hint.brand}`) : []),
    ...Object.entries(query.features).map(([key, required]) => `${required ? '' : 'без '}${featureLabels[key]}`),
    ...Object.entries(query.metrics).filter(([, bound]) => bound).map(([key, { value, max, lower }]) => {
      const [name, unit] = metricLabels[key];
      if (has(lower)) return `${name} ${lower.toLocaleString('ru-RU')}–${value.toLocaleString('ru-RU')} ${unit}`;
      return `${name} ${max ? '≤' : '≥'} ${value.toLocaleString('ru-RU')} ${unit}`;
    })
  ];
  return { budget, parameters: [...new Set(parameters)], priceLimited: has(min) || has(max) || has(target), approximateBattery: query.twoDays };
}

function expertText(phone, query) {
  if (!query) return true;
  const fields = [phone.name, phone.brand, phone.chipset, phone.gpu, phone.sensorName, phone.display,
    phone.os, phone.osVersion, phone.ip, phone.ufs, phone.wifi, phone.usb, ...(phone.modelNumbers ?? []),
    phone.ois && 'ois', phone.telephoto && 'зум телеобъектив', phone.nfc && 'nfc', phone.network5g && '5g'].filter(Boolean);
  const available = tokensForExpert(fields.join(' '));
  return tokensForExpert(query).every(word => available.some(token => closeWord(word, token)
    || (word.length >= 3 && token.startsWith(word))));
}

const metadata = new Set(['id', 'name', 'brand', 'date', 'price', 'msrpUsd', 'priceEstimated', 'sources', 'origin', 'specsVersion']);

function completeness(phone) {
  return Object.entries(phone).filter(([key, value]) => !metadata.has(key)
    && (Array.isArray(value) ? value.length : has(value))).length;
}

export function filterExpert(phones, { query, min, max, checks, values, sort }) {
  const filtered = phones.filter(phone => matchesPrice(phone, { min, max })
    && matchesExpertSpecs(phone, values, checks)
    && expertText(phone, normalize(query)));
  if (sort === 'price') return filtered.sort(priceOrder);
  if (sort === 'specs') return filtered.sort((a, b) => completeness(b) - completeness(a) || compareDate(a, b));
  if (sort === 'weight') return filtered.sort((a, b) => (a.weight ?? Infinity) - (b.weight ?? Infinity) || compareDate(a, b));
  if (['battery', 'refresh', 'brightness', 'ram'].includes(sort)) {
    return filtered.sort((a, b) => (b[sort] ?? 0) - (a[sort] ?? 0) || compareDate(a, b));
  }
  return filtered.sort(compareDate);
}
