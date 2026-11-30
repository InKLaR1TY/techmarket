export const element = id => document.getElementById(id);
const format = new Intl.NumberFormat('ru-RU');

function node(tag, css, text) {
  const item = document.createElement(tag);
  if (css) item.className = css;
  if (text) item.textContent = text;
  return item;
}

const join = (...items) => items.filter(Boolean).join(' · ');
const unit = (value, suffix) => value ? `${format.format(value)} ${suffix}` : '';
const amount = value => `около ${unit(value, '₽')}`;

const specs = [
  ['Дисплей', phone => join(phone.display, unit(phone.inches, '″'), unit(phone.refresh, 'Гц'))],
  ['ШИМ', phone => unit(phone.pwm, 'Гц'), 'Частота импульсов, которыми регулируется яркость дисплея.'],
  ['Процессор / Память', phone => join(phone.chipset, unit(phone.process, 'нм'), phone.ufs), 'UFS — стандарт встроенной памяти. Версия может зависеть от объёма накопителя.'],
  ['Камера', phone => join(unit(phone.cameraMp, 'Мп'), phone.sensorName, phone.ois && 'OIS', phone.telephoto && (phone.zoom ? `зум ${format.format(phone.zoom)}×` : 'телеобъектив')), 'OIS компенсирует движение смартфона при съёмке.'],
  ['АКБ / Корпус', phone => join(unit(phone.battery, 'мАч'), unit(phone.charge, 'Вт'), phone.ip, unit(phone.weight, 'г'))]
];

function tooltip(label, description, position = 'absolute bottom-full left-0 mb-2 w-48') {
  const icon = node('span', 'has-tooltip', `${label} ⓘ`);
  icon.tabIndex = 0;
  icon.append(node('span', `tooltip-box ${position} p-2 bg-slate-900 border border-slate-700 rounded-lg text-[10px] text-slate-300 shadow-xl z-30`, description));
  return icon;
}

function specGrid(phone, expert) {
  const grid = node('div', expert ? 'grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs' : 'mt-4 grid grid-cols-2 gap-2 text-xs');
  for (const index of expert ? [0, 2, 3, 4] : [3, 0, 2, 4]) {
    const [label, value, hint] = specs[index];
    const box = node('div', 'bg-slate-900/80 p-2 rounded-lg border border-slate-800');
    box.append(node('span', 'text-[10px] text-slate-500 uppercase block font-semibold', label));
    const detail = node('span', 'text-slate-200 font-medium');
    const content = value(phone) || 'Нет данных';
    if (hint && value(phone)) detail.append(tooltip(content, hint, 'absolute bottom-full right-0 mb-2 w-48'));
    else detail.textContent = content;
    box.append(detail);
    if (expert && index === 0 && phone.pwm) box.append(node('span', 'block text-[10px] text-slate-400', `ШИМ ${unit(phone.pwm, 'Гц')}`));
    grid.append(box);
  }
  return grid;
}

const primaryButton = 'bg-blue-600 hover:bg-blue-500 text-white';
const secondaryButton = 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700';

function link(text, url, css) {
  const item = node('a', css, text);
  item.href = url;
  item.target = '_blank';
  item.rel = 'noopener noreferrer';
  return item;
}

function links(phone, expert, index) {
  const footer = node('div', expert
    ? 'flex items-center justify-between gap-2 text-xs pt-1'
    : 'mt-5 pt-3 border-t border-slate-800 flex flex-wrap items-center gap-2');
  if (phone.sources[0]) footer.append(link('Характеристики ↗', phone.sources[0], 'text-slate-400 hover:text-white text-xs'));
  const marketUrl = new URL('https://market.yandex.ru/search');
  marketUrl.searchParams.set('text', phone.name);
  footer.append(link('Посмотреть цены', marketUrl,
    `${index === 0 ? primaryButton : secondaryButton} ${expert ? 'ml-auto px-4 py-1.5' : 'w-full py-2 text-center'} rounded-lg text-xs font-medium transition`));
  return footer;
}

function smartCard({ phone, reasons }, index, label) {
  const css = index === 0 ? 'border-blue-500/40 hover:border-blue-500/70 shadow-md' : 'border-slate-800 hover:border-slate-700';
  const card = node('article', `card-base border ${css} rounded-2xl p-5 flex flex-col justify-between relative transition`);
  const body = node('div');
  body.append(node('span', 'text-[10px] text-slate-400 font-bold uppercase tracking-wider', label ?? (index ? 'Альтернатива' : 'Основная рекомендация')));
  body.append(node('h3', 'font-bold text-lg text-white mt-1', phone.name));
  body.append(node('div', 'text-2xl font-extrabold text-white mt-1', amount(phone.price)));
  body.append(specGrid(phone, false));
  const reason = node('div', 'mt-4 text-xs text-slate-300 bg-slate-900/60 p-2.5 rounded-lg border border-slate-800/80');
  reason.append(node('strong', 'text-blue-400', 'Почему подходит: '), document.createTextNode(reasons));
  body.append(reason);
  card.append(body, links(phone, false, index));
  return card;
}

function compare(results) {
  element('aiSpecsTable').classList.toggle('hidden', results.length < 2);
  const head = element('comparisonHead');
  const body = element('comparisonBody');
  head.replaceChildren(node('th', 'p-3.5 w-1/4', 'Характеристика'));
  for (const [index, { phone }] of results.entries()) {
    head.append(node('th', index === 0 ? 'p-3.5 w-1/4 text-white bg-slate-900 border-x border-slate-800' : 'p-3.5 w-1/4', phone.name));
  }
  body.textContent = '';
  for (const [label, value, hint] of specs) {
    const row = node('tr');
    const key = node('td', 'p-3.5 text-slate-400 font-medium');
    if (hint) key.append(tooltip(label, hint, 'absolute top-full left-0 mt-1 w-56'));
    else key.textContent = label;
    row.append(key);
    for (const [index, { phone }] of results.entries()) {
      row.append(node('td', index === 0 ? 'p-3.5 text-slate-200 bg-slate-900/40 border-x border-slate-800' : 'p-3.5 text-slate-300', value(phone) || 'Нет данных'));
    }
    body.append(row);
  }
}

export function renderRecommendations(results, additional = []) {
  element('recommendations').replaceChildren(...results.map((item, index) => smartCard(item, index)));
  compare(results);
  element('onlineSection').classList.toggle('hidden', !additional.length);
  element('onlineRecommendations').replaceChildren(...additional.map(item => smartCard(item, 1, 'Найдена онлайн')));
}

const yesNo = value => value === true ? 'Есть' : value === false ? 'Нет' : '';
const apert = value => value ? `f/${format.format(value)}` : '';
const size = value => value ? `1/${format.format(1 / value)}″` : '';
const dimensions = phone => [phone.height, phone.width, phone.depth].every(Boolean)
  ? `${[phone.height, phone.width, phone.depth].map(value => format.format(value)).join(' × ')} мм` : '';

const detailGroups = [
  ['Экран', [
    ['Тип', p => p.display], ['Диагональ', p => unit(p.inches, '″')],
    ['Разрешение', p => p.resolution?.replace(/\s*[x×]\s*/i, ' × ')],
    ['Частота', p => unit(p.refresh, 'Гц')], ['Яркость', p => unit(p.brightness, 'нит')],
    ['Плотность', p => unit(p.ppi, 'ppi')], ['ШИМ', p => unit(p.pwm, 'Гц')]
  ]],
  ['Процессор и память', [
    ['Чипсет', p => p.chipset], ['Графика', p => p.gpu], ['Ядра ЦП', p => p.cpuCores],
    ['Техпроцесс', p => unit(p.process, 'нм')], ['ОЗУ', p => unit(p.ram, 'ГБ')],
    ['Накопитель', p => p.storage?.length ? `${p.storage.map(value => format.format(value)).join(' / ')} ГБ` : ''],
    ['Тип накопителя', p => p.ufs], ['microSD', p => yesNo(p.microSD)]
  ]],
  ['Камеры и видео', [
    ['Основная камера', p => join(unit(p.cameraMp, 'Мп'), p.sensorName, apert(p.aperture))],
    ['Размер сенсора', p => size(p.sensor)], ['OIS', p => yesNo(p.ois)],
    ['Фронтальная камера', p => unit(p.selfieMp, 'Мп')], ['Тыльных камер', p => p.rearCameraCount],
    ['Сверхширокоугольная', p => unit(p.ultrawideMp, 'Мп') || yesNo(p.ultrawide)],
    ['Телеобъектив', p => join(unit(p.telephotoMp, 'Мп'), p.zoom && `${format.format(p.zoom)}×`) || yesNo(p.telephoto)],
    ['Режим записи видео', p => p.video]
  ]],
  ['Аккумулятор', [
    ['Ёмкость', p => unit(p.battery, 'мАч')], ['Проводная зарядка', p => unit(p.charge, 'Вт')],
    ['Беспроводная зарядка', p => unit(p.wireless, 'Вт') || yesNo(p.hasWireless)]
  ]],
  ['Связь и разъёмы', [
    ['Wi-Fi', p => p.wifi], ['Bluetooth', p => p.bluetooth], ['USB', p => p.usb],
    ['5G', p => yesNo(p.network5g)], ['NFC', p => yesNo(p.nfc)], ['eSIM', p => yesNo(p.esim)],
    ['Две SIM', p => yesNo(p.dualSim)], ['Формат SIM', p => p.sim],
    ['Разъём 3,5 мм', p => yesNo(p.headphoneJack)], ['ИК-порт', p => yesNo(p.infrared)]
  ]],
  ['Корпус и система', [
    ['Вес', p => unit(p.weight, 'г')], ['Габариты', p => dimensions(p)],
    ['Ширина', p => unit(p.width, 'мм')], ['Толщина', p => unit(p.depth, 'мм')],
    ['Материалы', p => p.material], ['Степень защиты', p => p.ip],
    ['Сканер отпечатка', p => yesNo(p.fingerprint)], ['Распознавание лица', p => yesNo(p.faceUnlock)],
    ['Дата выпуска', p => p.date?.split('-').reverse().join('.')],
    ['ОС при выпуске', p => join(p.os, p.osVersion)], ['Номера модели', p => p.modelNumbers?.join(' / ')]
  ]]
];

function expertDetails(phone) {
  const details = node('details', 'bg-slate-900/80 border border-slate-800 rounded-lg p-3 text-xs');
  details.append(node('summary', 'font-semibold text-blue-400 cursor-pointer', 'Все характеристики'));
  const grid = node('div', 'mt-3 grid sm:grid-cols-2 gap-3');
  for (const [title, rows] of detailGroups) {
    const group = node('section', 'bg-slate-950 p-2 rounded-lg border border-slate-800 min-w-0');
    group.append(node('h4', 'uppercase text-[10px] text-slate-400 font-semibold mb-2', title));
    const list = node('dl', 'space-y-1.5');
    for (const [label, value] of rows) {
      const row = node('div', 'grid grid-cols-2 gap-2');
      row.append(node('dt', 'text-slate-400', label), node('dd', 'text-slate-200 break-words', String(value(phone) || 'Нет данных')));
      list.append(row);
    }
    group.append(list);
    grid.append(group);
  }
  details.append(grid);
  return details;
}

export function renderExpert(phones, append = false) {
  const cards = phones.map((phone, index) => {
    const card = node('article', 'card-base border border-slate-800 hover:border-slate-700 transition rounded-xl p-4 space-y-3');
    const header = node('div', 'flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-800/80 pb-3');
    const title = node('div');
    const released = /^\d{4}/.exec(phone.date)?.[0];
    const memory = join(unit(phone.ram, 'ГБ ОЗУ'), phone.storage.length && `${phone.storage.join(' / ')} ГБ`);
    title.append(node('h3', 'font-bold text-base text-white', phone.name),
      node('div', 'text-xs text-slate-400 mt-0.5', join(released && `Год выпуска ${released}`, phone.os, memory)));
    const price = node('div', 'text-right');
    price.append(node('div', 'text-xl font-extrabold text-white', amount(phone.price)));
    header.append(title, price);
    card.append(header, specGrid(phone, true), expertDetails(phone), links(phone, true, append ? 1 : index));
    return card;
  });
  const list = element('expertResults');
  if (append) list.append(...cards);
  else list.replaceChildren(...cards);
}
