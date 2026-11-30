const valid = value => Number.isFinite(value) && value > 0;
const round = value => Math.max(1000, Math.round(value / 1000) * 1000);

function family(phone) {
  return phone.name.toLowerCase().match(/\b(?:(?:galaxy\s+[aszmf]|poco\s+[xmfcb]|moto\s+g)(?=\d|\b)|(?:redmi\s+note|redmi|pixel|iphone|xperia|edge|nord|find|reno|magic)\b)/)?.[0] ?? '';
}

function profile(phone, msrpUsd) {
  const words = phone.name.toLowerCase();
  return {
    brand: phone.brand,
    os: phone.os?.toLowerCase().split(' ')[0] ?? '',
    family: family(phone),
    tier: /\b(?:ultra|pro max|fold)\b/.test(words) ? 2 : /\b(?:pro|plus|flip)\b|\+/.test(words) ? 1 : 0,
    year: Number(phone.date?.slice(0, 4)) || null,
    chipset: phone.chipset?.toLowerCase().replace(/[^a-z0-9+]/g, '') ?? '',
    oled: phone.display ? /oled/i.test(phone.display) : null,
    storage: (phone.storage ?? []).filter(valid).reduce((lowest, size) => Math.min(lowest || size, size), 0),
    ram: phone.ram, performance: phone.performance, msrpUsd
  };
}

function difference(a, b, scale) {
  return valid(a) && valid(b) ? Math.min(2, Math.abs(a - b) / scale) : 0.45;
}

function distance(a, b) {
  const sameChip = a.chipset && a.chipset === b.chipset;
  return (a.brand === b.brand ? 0 : 0.9)
    + (a.os && b.os && a.os !== b.os ? 3 : 0)
    + (a.family && a.family === b.family ? 0 : 1.3)
    + (sameChip ? 0 : 1.1 * difference(a.performance, b.performance, 20))
    + Math.abs(a.tier - b.tier) * 0.9
    + difference(a.year, b.year, 3)
    + difference(a.ram, b.ram, 6) * 0.55
    + difference(a.storage, b.storage, 256) * 0.45
    + (a.oled !== null && b.oled !== null && a.oled !== b.oled ? 0.6 : 0);
}

function blend(candidates, value) {
  const weights = candidates.map(({ phone, gap }) => ({ value: value(phone), weight: 1 / (0.35 + gap) ** 2 }));
  return weights.reduce((sum, row) => sum + row.value * row.weight, 0) / weights.reduce((sum, row) => sum + row.weight, 0);
}

export function createPriceEstimator(bundled) {
  const msrpById = new Map(bundled.map(phone => [phone.id, phone.msrpUsd]));
  const references = bundled.filter(phone => valid(phone.price))
    .map(phone => ({ price: phone.price, ...profile(phone, phone.msrpUsd) }));
  const withMsrp = references.filter(phone => valid(phone.msrpUsd));
  const cache = new WeakMap();
  return phone => {
    if (valid(phone.price)) return phone;
    if (cache.has(phone)) return cache.get(phone);
    const target = profile(phone, phone.msrpUsd ?? msrpById.get(phone.id));
    const useMsrp = valid(target.msrpUsd) && withMsrp.length > 0;
    const neighbours = (useMsrp ? withMsrp : references).map(reference => ({
      phone: reference,
      gap: distance(target, reference) + (useMsrp ? difference(target.msrpUsd, reference.msrpUsd, 350) : 0)
    })).sort((a, b) => a.gap - b.gap).slice(0, 5);
    const estimate = useMsrp
      ? target.msrpUsd * blend(neighbours, reference => reference.price / reference.msrpUsd)
      : blend(neighbours, reference => reference.price);
    const priced = { ...phone, price: round(estimate), priceEstimated: true };
    cache.set(phone, priced);
    return priced;
  };
}
