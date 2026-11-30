import { expertBrand, readExpertFilters } from './expert-filter.js';
import { parseQuery } from './query.js';
import { describe, filterExpert, recommend } from './ranking.js';

function toNumber(value) {
  if (value === null || value === '') return undefined;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : NaN;
}

export function readSearch(expert, params) {
  const input = (params.get('q') ?? '').slice(0, 300);
  const query = parseQuery(input);
  if (!expert) {
    if (query.budget.min > query.budget.max) throw new Error('Минимальный бюджет выше максимального.');
    return { query };
  }
  const min = toNumber(params.get('min'));
  const max = toNumber(params.get('max'));
  if (Number.isNaN(min) || Number.isNaN(max) || min > max) throw new Error('Проверьте границы бюджета.');
  const options = { query: input, min, max, ...readExpertFilters(params), sort: params.get('sort') };
  const offset = Math.min(10000, Math.floor(toNumber(params.get('offset')) || 0));
  return { query, options, offset };
}

export function searchCatalogue({ query, options, offset }, { phones, date, added = [], onlineError = false }, online) {
  const metadata = { catalogSize: phones.length, date, online, onlineError };
  if (!options) {
    const extra = recommend(added, query);
    return { ...recommend(phones, query), ...describe(query), ...metadata,
      additional: extra.results, onlineMatches: extra.matched };
  }
  const results = filterExpert(phones, options);
  const brands = [...new Set(phones.map(expertBrand).filter(Boolean))].sort();
  return { results: results.slice(offset, offset + 16), total: results.length, ...metadata,
    onlineMatches: filterExpert(added, options).length, brands };
}
