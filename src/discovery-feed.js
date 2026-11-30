const dataset = 'https://github.com/rinehartwang1979/phone-specs-api/blob/master/data/phones.json';

const quantity = (value, suffix = '') => {
  const match = String(value ?? '').match(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(?:${suffix})`, 'i'));
  const number = Number(match?.[1]?.replace(',', '.'));
  return Number.isFinite(number) && number > 0 ? number : null;
};

const memory = value => [...new Set([...String(value ?? '').matchAll(/(\d+(?:\.\d+)?)\s*(GB|TB)/gi)]
  .map(([, size, unit]) => Number(size) * (unit.toLowerCase() === 'tb' ? 1024 : 1)))];

const flag = value => {
  if (typeof value === 'boolean') return value;
  if (/^(?:是|yes)$/i.test(value)) return true;
  if (/^(?:否|无|no)$/i.test(value)) return false;
  return null;
};

export function dualSim(sim) {
  return /dual|双|nano[- ]sim\s*\+\s*nano[- ]sim/i.test(sim ?? '') ? true : null;
}

function materialNames(material) {
  if (!material) return null;
  const names = [['钛', 'титан'], ['铝', 'алюминий'], ['玻璃', 'стекло'], ['塑料', 'пластик'],
    ['陶瓷', 'керамика'], ['素皮', 'искусственная кожа'], ['碳纤维', 'углеволокно'], ['金属', 'металл']];
  const translated = names.filter(([source]) => material.includes(source)
    && (source !== '金属' || !/[钛铝]/.test(material))).map(([, name]) => name);
  return translated.join(' / ') || (/\p{Script=Han}/u.test(material) ? null : material);
}

function sourceLinks(raw) {
  const links = [raw.gsmarena_url, raw.source_url].filter(value => {
    try { return new URL(value).protocol === 'https:'; } catch { return false; }
  });
  return [...new Set([...links, dataset])];
}

export function normalizeFeedPhone(raw) {
  const brandName = raw?.brand?.trim();
  const model = (raw?.model_name || raw?.model)?.trim();
  if (!brandName || !model || !/^[a-z0-9_-]+$/i.test(raw.id ?? '')) return null;
  const brand = brandName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const hasBrand = model.toLowerCase().startsWith(brandName.toLowerCase() + ' ')
    || /^(?:iphone|poco|redmi|iqoo|nubia|redmagic)\b/i.test(model);
  const rear = raw.rear_camera_specs ?? '';
  const main = rear.split(/\+|\n/)[0];
  const tele = rear.split(/\+|\n/).find(lens => /长焦|telephoto|periscope/i.test(lens));
  const zoom = tele ? quantity(tele, '[x×]') : null;
  const battery = quantity(raw.battery_capacity, 'mAh');
  const inches = quantity(raw.screen_size);
  if (!battery && !inches && !raw.chipset) return null;
  const dimensions = String(raw.dimensions ?? '').match(/^\s*([\d.]+)\s*[x×]\s*([\d.]+)\s*[x×]\s*([\d.]+)\s*mm/i);
  const sim = raw.sim_type?.replace(/双卡/g, 'Dual SIM').replace(/双(?=nano)/gi, 'Dual ');
  const front = quantity(raw.front_camera, 'MP');
  const fingerprint = flag(raw.fingerprint) ?? (raw.fingerprint ? true : null);
  return {
    id: `feed-${raw.id.toLowerCase()}`, origin: 'feed',
    name: hasBrand ? model : `${brandName} ${model}`, brand,
    date: /^\d{4}-\d{2}(?:-\d{2})?$/.test(raw.launch_date) ? raw.launch_date : '',
    os: (raw.os || '').split(',')[0], price: null, chipset: raw.chipset || null,
    gpu: typeof raw.gpu === 'string' ? raw.gpu.replace(/核/g, ' cores') : null,
    cpuCores: quantity(raw.cpu_cores, '(?:核|cores?)?'),
    process: quantity(raw.chipset, 'nm'), performance: null, cameraScore: null, batteryScore: null,
    cameraMp: quantity(raw.rear_camera_main, 'MP'), aperture: quantity(main.match(/f\/([\d.]+)/i)?.[1]),
    sensorName: null, sensor: null, ois: /\bois\b/i.test(main) ? true : null, telephoto: tele ? true : null, zoom,
    ultrawide: /超广角|ultra[ -]?wide/i.test(rear) ? true : null,
    rearCameraCount: quantity(raw.rear_camera_count), selfieMp: front, video: raw.video || null,
    microSD: flag(raw.storage_expandable),
    battery, charge: quantity(raw.charging_wired, 'W'), wireless: quantity(raw.charging_wireless, 'W'),
    hasWireless: quantity(raw.charging_wireless, 'W') ? true : flag(raw.charging_wireless),
    weight: quantity(raw.weight, 'g'), height: quantity(dimensions?.[1]), width: quantity(dimensions?.[2]),
    depth: quantity(dimensions?.[3]), inches, material: materialNames(raw.material),
    display: raw.screen_type || null, resolution: raw.resolution || null,
    refresh: quantity(raw.refresh_rate, 'Hz'), brightness: null, pwm: null,
    ram: Math.max(...memory(raw.ram), 0) || null, storage: memory(raw.storage),
    ufs: raw.storage?.match(/UFS\s*[\d.]+/i)?.[0] ?? null,
    ip: (raw.water_resistance ?? '').match(/IP[\dX]{2}/gi)?.join(' / ').toUpperCase() ?? null,
    nfc: flag(raw.nfc), esim: /\besim\b/i.test(raw.sim_type) ? true : null, network5g: flag(raw.network_5g),
    sim: sim || null, dualSim: dualSim(sim), headphoneJack: flag(raw.headphone_jack),
    wifi: raw.wifi || null, bluetooth: raw.bluetooth || null, usb: raw.usb || null,
    infrared: flag(raw.infrared), fingerprint, faceUnlock: flag(raw.face_unlock),
    sources: sourceLinks(raw)
  };
}
