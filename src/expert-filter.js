import { expertGroups } from '../public/expert-fields.js';

const numbers = expertGroups.flatMap(group => group.numbers ?? []);
const selects = expertGroups.flatMap(group => group.selects ?? []);
const checks = new Set(expertGroups.flatMap(group => (group.checks ?? []).map(([key]) => key)));

export function readExpertFilters(params) {
  const values = {};
  const selected = [...new Set(params.getAll('check'))];
  if (selected.some(key => !checks.has(key))) throw new Error('Неизвестный фильтр.');
  for (const [key, label, , , , min = 0, max = 1000000] of numbers) {
    const value = params.get(key);
    if (value === null || value === '') continue;
    const number = Number(value.replace(',', '.'));
    if (!value.trim() || !Number.isFinite(number) || number < min || number > max) {
      throw new Error(`Проверьте значение поля «${label}».`);
    }
    values[key] = number;
  }
  for (const [key, label, options] of selects) {
    const value = params.get(key);
    if (!value) continue;
    if (options ? !options.some(([id]) => id === value) : !/^[a-z0-9][a-z0-9-]{0,60}$/.test(value)) {
      throw new Error(`Проверьте значение поля «${label}».`);
    }
    values[key] = value;
  }
  if (values.inchesMin > values.inchesMax) throw new Error('Минимальная диагональ больше максимальной.');
  return { values, checks: selected };
}

const hasIp = (phone, grade) => new RegExp(`\\b${grade}${grade === 'ip69' ? 'k?' : ''}\\b`, 'i').test(phone.ip ?? '');
const wireless = phone => phone.wireless > 0 || phone.hasWireless === true;
const osFamily = value => value?.toLowerCase().match(/^(android|ios|harmonyos)/)?.[0];

export function expertBrand(phone) {
  return phone.name.toLowerCase().match(/^(?:xiaomi\s+|vivo\s+)?(poco|redmi|iqoo)\b/)?.[1] ?? phone.brand;
}

const required = {
  sensor: phone => phone.sensor >= 1 / 1.56,
  ufs: phone => /\b4[.,]0\b/.test(phone.ufs ?? ''),
  process: phone => phone.process > 0 && phone.process <= 4,
  pwm: phone => phone.pwm > 1920,
  ip68: phone => hasIp(phone, 'ip68'),
  ltpo: phone => /\bltpo\b/i.test(phone.display ?? ''),
  video4k: phone => /\b(?:[48]k|2160p|4320p)\b/i.test(phone.video ?? ''),
  wifi6: phone => /(?:wi[ -]?fi\s*[678]|802\.11(?:ax|be|bn))/i.test(phone.wifi ?? ''),
  usbC: phone => /(?:usb[ -]?c|type[ -]?c)/i.test(phone.usb ?? ''),
  wireless
};

export function matchesExpertSpecs(phone, values = {}, selected = []) {
  if (values.brand && values.brand !== expertBrand(phone)) return false;
  if (values.os && values.os !== osFamily(phone.os)) return false;
  if (values.panel && !new RegExp(values.panel === 'oled' ? 'oled' : 'lcd|ips|tft', 'i').test(phone.display ?? '')) return false;
  if (values.ip && !hasIp(phone, values.ip)) return false;
  if (!selected.every(key => checks.has(key) && (required[key] ? required[key](phone) : phone[key] === true))) return false;
  return numbers.every(([key, , field, direction]) => {
    if (values[key] === undefined) return true;
    const actual = field === 'year' ? Number(phone.date?.slice(0, 4)) : phone[field];
    const options = Array.isArray(actual) ? actual : [actual];
    return options.some(value => Number.isFinite(value) && value > 0
      && (direction === 'min' ? value >= values[key] : value <= values[key]));
  });
}
