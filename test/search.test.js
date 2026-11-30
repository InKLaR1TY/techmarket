import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { parseQuery } from '../src/query.js';
import { createPriceEstimator } from '../src/pricing.js';
import { readExpertFilters } from '../src/expert-filter.js';
import { filterExpert, recommend } from '../src/ranking.js';

const { phones } = JSON.parse(await readFile(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const search = value => recommend(phones, parseQuery(value));
const expert = (options = {}) => filterExpert(phones, { query: '', checks: [], ...options });

test('исправляет опечатки в сценариях и сортирует модели в пределах бюджета', () => {
  const result = search('игравой смарфон до 30к с экрном 120 гц');
  assert.equal(result.results[0].phone.name, 'Poco X6 Pro');
  assert.ok(result.results.every(({ phone }) => phone.price <= 30000 && phone.refresh >= 120));
});

test('распознаёт ночные фото и ищет физические свойства камеры', () => {
  const result = search('камерa для ночных фото и батарея до 35 000 руб.');
  assert.equal(result.results[0].phone.name, 'Xiaomi 13T');
  assert.ok(result.results[0].reasons.includes('оптическая стабилизация'));
});

test('различает бюджет и ёмкость аккумулятора', () => {
  const result = search('аккумулятор от 5000 мАч, от 20 до 35 тысяч');
  assert.deepEqual(parseQuery('20–35к').budget, { min: 20000, max: 35000 });
  const technicalRange = parseQuery('от 4500 до 5500 мАч');
  assert.deepEqual(technicalRange.budget, {});
  assert.deepEqual(technicalRange.metrics.battery, { lower: 4500, value: 5500, max: true });
  assert.ok(result.matched);
  assert.ok(result.results.every(({ phone }) => phone.price >= 20000 && phone.price <= 35000 && phone.battery >= 5000));
});

test('понимает русские названия моделей, опечатки и варианты', () => {
  assert.equal(search('самсунг с24 ульта').results[0].phone.name, 'Samsung Galaxy S24 Ultra');
  assert.equal(search('пиксль 9а').results[0].phone.name, 'Google Pixel 9a');
  assert.deepEqual(search('айфон 16').results.map(({ phone }) => phone.name), ['iPhone 16']);
});

test('учитывает память, NFC и исключение бренда', () => {
  const result = search('8/256 ГБ и NFC до 30к без самсунга');
  assert.ok(result.matched);
  assert.ok(result.results.every(({ phone }) => phone.brand !== 'samsung' && phone.nfc
    && phone.ram >= 8 && phone.storage.some(size => size >= 256)));
  assert.equal(parseQuery('не для игр, нужна камера').wanted.gaming, undefined);
});

test('различает непонятный запрос и строгие условия без совпадений', () => {
  assert.equal(search('кот на крыше').recognized, false);
  assert.deepEqual(search('смартфон до 500 ₽').results, []);
  assert.equal(search('смартфон до 500 ₽').recognized, true);
});

test('каждый экспертный фильтр проверяет характеристики, включая матрицу и границу ШИМ', () => {
  const verify = {
    ois: phone => phone.ois === true,
    telephoto: phone => phone.telephoto === true,
    sensor: phone => phone.sensor >= 1 / 1.56,
    ufs: phone => phone.ufs === 'UFS 4.0',
    process: phone => phone.process !== null && phone.process <= 4,
    pwm: phone => phone.pwm > 1920,
    ip68: phone => phone.ip.includes('IP68')
  };
  for (const [key, condition] of Object.entries(verify)) {
    const results = expert({ checks: [key] });
    assert.ok(results.length, key);
    assert.ok(results.every(condition), key);
  }
  assert.deepEqual(expert({ checks: ['ois', 'telephoto', 'sensor', 'process', 'pwm', 'ip68'] })
    .map(phone => phone.name), ['Xiaomi 13T']);
});

test('оценка цены работает для всего каталога, включая старые записи без цены', () => {
  const estimate = createPriceEstimator(phones);
  const priced = phones.map(estimate);
  assert.ok(priced.every(phone => Number.isFinite(phone.price) && phone.price > 0));
  assert.equal(priced.find(phone => phone.id === 'poco-x6-pro').price, 27500);
  const samsung = priced.find(phone => phone.id === 'galaxy-s25');
  assert.equal(samsung.priceEstimated, true);
  assert.ok(samsung.price < priced.find(phone => phone.id === 'galaxy-s25-ultra').price);
  const results = filterExpert(priced, { query: 'snapdragon 8 elite', sort: 'price', checks: [] });
  assert.ok(results.length >= 2);
  assert.ok(results.every(phone => phone.chipset.includes('Snapdragon 8 Elite')));
  const prices = results.map(phone => phone.price);
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
});

test('экспертный каталог сочетает диапазоны, списки и флаги по данным смартфона', () => {
  const filters = readExpertFilters(new URLSearchParams(
    'brand=samsung&os=android&panel=oled&inchesMin=6,2&inchesMax=6.3&ramMin=8&storageMin=256&refreshMin=120&check=nfc&check=wifi6'
  ));
  const results = expert(filters);
  assert.ok(results.some(phone => phone.id === 'galaxy-s25'));
  assert.ok(results.every(phone => phone.brand === 'samsung' && phone.inches >= 6.2 && phone.inches <= 6.3
    && phone.storage.some(size => size >= 256) && phone.nfc === true));
  assert.deepEqual(expert({ query: 'пиксль 9а неизвестныйсенсор' }), []);
  assert.equal(expert({ query: 'пиксль 9а' })[0].id, 'pixel-9a');
  assert.ok(expert({ values: { brand: 'poco' } }).some(phone => phone.id === 'poco-x6-pro'));
  assert.throws(() => readExpertFilters(new URLSearchParams('inchesMin=6.9&inchesMax=6.1')), /Диагональ/i);
  assert.throws(() => readExpertFilters(new URLSearchParams('ramMin=-1')), /ОЗУ/);
  assert.throws(() => readExpertFilters(new URLSearchParams('check=unknown')), /Неизвестный/);
});
