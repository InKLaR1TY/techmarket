import { element, renderExpert, renderRecommendations } from './view.js';
import { buildExpertFilters, expertParameters, updateExpertBrands } from './expert-ui.js';
import { load, supportsOnlineSearch } from './api.js';

const presets = {
  night: 'Нужен телефон с хорошей камерой для ночных фото',
  gaming: 'Ищу мощный смартфон для игр с экраном от 120 Гц',
  battery: 'Телефон с большой батареей, чтобы держал 2 дня',
  compact: 'Компактный лёгкий смартфон для управления одной рукой'
};

const searchInput = element('searchInput');
const expertQuery = element('expertQuery');
const sort = element('expertSort');
const more = element('moreResults');
const filters = element('expertFilters');
const modal = element('defenseModal');
let pickerRequest;
let expertRequest;
let expertTimer;
let expertOffset = 0;
let modalTrigger;

async function loadPhases(path, params, signal, render, expand = true) {
  const localPromise = load(path, params, signal);
  const externalParams = new URLSearchParams(params);
  externalParams.set('online', '1');
  const externalPromise = supportsOnlineSearch && expand && load(path, externalParams, signal).catch(() => null);
  const local = await localPromise;
  if (signal.aborted) return;
  render(local, { pending: local.online && expand });
  if (!local.online || !expand) return;
  const updated = await externalPromise;
  if (!signal.aborted) render(updated ?? { ...local, onlineError: true }, { local });
}

async function search() {
  pickerRequest?.abort();
  const controller = new AbortController();
  pickerRequest = controller;
  const status = element('aiReasoningText');
  const button = element('searchBtnText');
  const badges = ['tagPrice', 'tagCamera', 'tagBattery'].map(element);
  badges.forEach(badge => { badge.textContent = ''; badge.classList.add('hidden'); });
  element('catalogSize').textContent = '';
  renderRecommendations([]);
  if (!searchInput.value.trim()) {
    status.textContent = 'Введите запрос. Например: смартфон до 30 тысяч с NFC.';
    button.textContent = 'Анализ';
    return;
  }
  button.textContent = 'Поиск…';
  status.textContent = 'Проверяем характеристики в каталоге…';
  try {
    await loadPhases('/api/search', new URLSearchParams({ q: searchInput.value }), controller.signal, (data, { pending, local }) => {
      const [first, ...rest] = data.parameters;
      [data.budget && `Бюджет: ${data.budget}`, first, rest.join(' · ')].forEach((value, index) => {
        badges[index].textContent = value ?? '';
        badges[index].classList.toggle('hidden', !value);
      });
      element('catalogSize').textContent = `(В каталоге: ${data.catalogSize})`;
      const initial = local?.results.length ? local.results : data.results;
      const visibleIds = new Set(initial.map(item => item.phone.id));
      const additional = data.additional.filter(item => !visibleIds.has(item.phone.id));
      const messages = [];
      if (!data.recognized) messages.push('Укажите модель, бюджет или задачу. Например: лёгкий телефон для фото.');
      else if (!data.matched) messages.push(pending ? 'В локальном каталоге совпадений пока нет.' : 'По всем условиям совпадений нет.');
      else messages.push(`Подходит моделей: ${data.matched}. Показано: ${initial.length + additional.length}.`);
      if (data.priceLimited) messages.push('Бюджет проверен по приблизительным ценам.');
      if (data.approximateBattery) messages.push('Автономность оценивается по характеристикам аккумулятора и данным каталога.');
      if (data.onlineMatches) messages.push(`Новых совпадений в интернете: ${data.onlineMatches}.`);
      if (pending) messages.push('Ищем дополнительные модели в интернете…');
      if (data.onlineError) messages.push('Один из онлайн-источников недоступен.');
      status.textContent = messages.join(' ');
      renderRecommendations(initial, additional);
    });
  } catch (error) {
    if (!controller.signal.aborted) status.textContent = error.message || 'Не удалось выполнить поиск.';
  } finally {
    if (!controller.signal.aborted) button.textContent = 'Анализ';
  }
}

async function expertSearch(append = false) {
  expertRequest?.abort();
  const controller = new AbortController();
  expertRequest = controller;
  const status = element('expertStatus');
  const params = expertParameters(filters);
  params.set('q', expertQuery.value.trim());
  params.set('sort', sort.value);
  params.set('offset', append ? expertOffset : 0);
  more.disabled = true;
  if (!append) {
    renderExpert([]);
    more.classList.add('hidden');
    expertOffset = 0;
  }
  status.textContent = 'Проверяем каталог…';
  try {
    await loadPhases('/api/catalog', params, controller.signal, (data, { pending }) => {
      expertOffset = (append ? expertOffset : 0) + data.results.length;
      status.textContent = data.total > 0 ? `Показано ${expertOffset} из ${data.total}. В каталоге: ${data.catalogSize}.`
        : pending ? 'В локальном каталоге совпадений пока нет.' : 'Совпадений нет. Попробуйте изменить запрос или убрать часть фильтров.';
      if (params.has('min') || params.has('max')) status.textContent += ' Использованы приблизительные цены.';
      if (data.onlineMatches) status.textContent += ` Добавлено онлайн: ${data.onlineMatches}.`;
      if (pending) status.textContent += ' Ищем дополнительные модели в интернете…';
      if (data.onlineError) status.textContent += ' Один из онлайн-источников недоступен.';
      updateExpertBrands(data.brands);
      renderExpert(data.results, append);
      more.classList.toggle('hidden', expertOffset >= data.total);
    }, !append);
  } catch (error) {
    if (!controller.signal.aborted) status.textContent = error.message || 'Не удалось загрузить каталог.';
  } finally {
    if (!controller.signal.aborted) more.disabled = false;
  }
}

function expertChanged() {
  clearTimeout(expertTimer);
  expertRequest?.abort();
  more.disabled = true;
  expertTimer = setTimeout(() => expertSearch(), 250);
}

function switchMode(expert) {
  const activeButton = 'bg-blue-600 text-white shadow';
  const passiveButton = 'text-slate-400 hover:text-white';
  const base = 'px-3 py-1.5 rounded-lg text-xs font-semibold transition ';
  element('modeAiBtn').className = base + (expert ? passiveButton : activeButton);
  element('modeExpertBtn').className = base + (expert ? activeButton : passiveButton);
  element('modeAiBtn').setAttribute('aria-pressed', String(!expert));
  element('modeExpertBtn').setAttribute('aria-pressed', String(expert));
  element('aiModeContainer').classList.toggle('hidden', expert);
  element('expertModeContainer').classList.toggle('hidden', !expert);
  if (expert && !expertRequest) void expertSearch();
}

function toggleModal(trigger) {
  const opening = modal.classList.toggle('hidden') === false;
  if (opening) {
    modalTrigger = trigger;
    modal.querySelector('button').focus();
  } else modalTrigger?.focus();
}

element('searchForm').addEventListener('submit', event => {
  event.preventDefault();
  void search();
});
document.querySelectorAll('[data-preset]').forEach(button => button.addEventListener('click', () => {
  searchInput.value = presets[button.dataset.preset];
  void search();
}));
document.querySelectorAll('[data-toggle-modal]').forEach(button => button.addEventListener('click', () => toggleModal(button)));
modal.addEventListener('click', event => { if (event.target === modal) toggleModal(); });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !modal.classList.contains('hidden')) toggleModal();
});
element('modeAiBtn').addEventListener('click', () => switchMode(false));
element('modeExpertBtn').addEventListener('click', () => switchMode(true));
expertQuery.addEventListener('input', expertChanged);
buildExpertFilters();
filters.addEventListener('input', expertChanged);
filters.addEventListener('submit', event => {
  event.preventDefault();
  clearTimeout(expertTimer);
  void expertSearch();
});
sort.addEventListener('change', expertChanged);
element('resetExpert').addEventListener('click', () => {
  filters.reset();
  expertQuery.value = '';
  sort.value = 'date';
  clearTimeout(expertTimer);
  void expertSearch();
});
more.addEventListener('click', () => expertSearch(true));
switchMode(false);
void search();
