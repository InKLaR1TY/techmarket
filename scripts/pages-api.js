import { createPriceEstimator } from '../src/pricing.js';
import { readSearch, searchCatalogue } from '../src/search.js';

export const supportsOnlineSearch = false;

let catalogue;

async function loadCatalogue() {
  const response = await fetch(new URL('../data/catalog.json', import.meta.url));
  if (!response.ok) throw new Error('Не удалось загрузить каталог. Повторите поиск.');
  const { phones, date } = await response.json();
  return { phones: phones.map(createPriceEstimator(phones)), date };
}

export async function load(path, parameters, signal) {
  const request = readSearch(path === '/api/catalog', parameters);
  catalogue ??= loadCatalogue().catch(error => {
    catalogue = undefined;
    throw error;
  });
  const snapshot = await catalogue;
  signal.throwIfAborted();
  return searchCatalogue(request, snapshot, false);
}
