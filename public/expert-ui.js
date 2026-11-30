import { expertGroups } from './expert-fields.js';
import { element } from './view.js';

const controlClass = 'bg-slate-950 border border-slate-700 rounded p-1.5 text-xs text-slate-200';
const inputClass = `${controlClass} w-full`;
const brands = {
  asus: 'ASUS', htc: 'HTC', iqoo: 'iQOO', lg: 'LG', oneplus: 'OnePlus', oppo: 'OPPO',
  poco: 'POCO', realme: 'realme', vivo: 'vivo', zte: 'ZTE'
};

function create(tag, css, label) {
  const node = document.createElement(tag);
  node.className = css;
  if (label) node.textContent = label;
  return node;
}

function options(select, list) {
  const previous = select.value;
  select.replaceChildren(new Option('Любой', ''), ...list.map(([value, label]) => new Option(label, value)));
  select.value = list.some(([value]) => previous === value) ? previous : '';
}

function labelled(control, label) {
  const wrapper = create('label', 'block text-xs text-slate-300');
  wrapper.append(create('span', 'block text-[10px] text-slate-400 mb-1', label), control);
  return wrapper;
}

export function buildExpertFilters() {
  const host = element('expertFilterGroups');
  for (const group of expertGroups) {
    const section = create('details', 'bg-slate-900/80 border border-slate-800 rounded-lg p-2');
    section.append(create('summary', 'text-xs font-semibold text-slate-300 cursor-pointer', group.title));
    const content = create('div', 'mt-3 space-y-2');
    for (const [key, label, list] of group.selects ?? []) {
      const select = create('select', inputClass);
      select.name = key;
      options(select, list ?? []);
      content.append(labelled(select, label));
    }
    if (group.numbers?.length) {
      const grid = create('div', 'grid grid-cols-2 gap-2');
      for (const [key, label, , , step = 1, min = 0, max = 1000000] of group.numbers) {
        const input = create('input', inputClass);
        Object.assign(input, { name: key, type: 'number', min, max, step });
        grid.append(labelled(input, label));
      }
      content.append(grid);
    }
    for (const [key, label] of group.checks ?? []) {
      const wrapper = create('label', 'flex items-center gap-2 text-xs text-slate-300');
      const input = create('input', 'rounded bg-slate-950 border-slate-800');
      Object.assign(input, { name: 'check', type: 'checkbox', value: key });
      wrapper.append(input, document.createTextNode(label));
      content.append(wrapper);
    }
    section.append(content);
    host.append(section);
  }
}

export function updateExpertBrands(list) {
  const select = element('expertFilters').elements.namedItem('brand');
  const items = list.map(brand => [brand, brands[brand] ?? brand[0].toUpperCase() + brand.slice(1)]);
  if (select.value && !list.includes(select.value)) items.push([select.value, select.selectedOptions[0].textContent]);
  options(select, items);
}

export function expertParameters(filters) {
  const params = new URLSearchParams();
  for (const field of filters.elements) {
    if (!field.name || (field.type === 'checkbox' && !field.checked)) continue;
    if (field.validity.badInput || (field.value && !field.validity.valid)) params.append(field.name, 'invalid');
    else if (field.value) params.append(field.name, field.value);
  }
  const caption = params.size ? `Фильтры (${params.size})` : 'Фильтры';
  element('expertFilterTitle').textContent = caption;
  return params;
}
