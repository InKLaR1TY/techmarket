import { tokensForModel } from './query.js';

const fields = ['gpu', 'cpuCores', 'resolution', 'ppi', 'selfieMp', 'rearCameraCount', 'ultrawide', 'video',
  'material', 'height', 'width', 'depth', 'microSD', 'network5g', 'dualSim', 'headphoneJack', 'infrared',
  'fingerprint', 'faceUnlock', 'esim', 'sim', 'hasWireless'];

export function modelIdentity(phone, strict = false) {
  const words = tokensForModel(phone.name);
  const brand = ['poco', 'redmi'].includes(phone.brand) ? 'xiaomi' : phone.brand;
  if (words[0] === brand) words.shift();
  if (!strict && words.at(-1) === '5g' && words.length > 1) words.pop();
  return `${brand}:${words.join('')}`;
}

export function supplementSpecs(primary, secondary) {
  if (modelIdentity(primary, true) !== modelIdentity(secondary, true)
    || (primary.network5g != null && secondary.network5g != null && primary.network5g !== secondary.network5g)
    || (primary.battery && secondary.battery && Math.abs(primary.battery - secondary.battery) > 300)
    || (primary.weight && secondary.weight && Math.abs(primary.weight - secondary.weight) > 12)) return null;

  const extra = Object.fromEntries(fields.filter(key => primary[key] == null && secondary[key] != null)
    .map(key => [key, secondary[key]]));
  return Object.keys(extra).length ? { ...extra, sources: secondary.sources } : null;
}
