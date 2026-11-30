const words = value => normalize(value).match(/[\p{L}\d]+/gu) ?? [];

export function normalize(value) {
  return String(value ?? '').toLowerCase().replace(/ё/g, 'е').replace(/\u00a0|\u202f/g, ' ')
    .replace(/[–—−]/g, '-').replaceAll('+', ' plus ').trim();
}

export function closeWord(word, target) {
  if (word === target) return true;
  if (target.length < 4 || Math.abs(word.length - target.length) > 1 || /\d/.test(word + target)) return false;
  if (word.length > target.length) return closeWord(target, word);
  let index = 0;
  while (word[index] === target[index]) index++;
  if (word.length < target.length) return word.slice(index) === target.slice(index + 1);
  return word.slice(index + 1) === target.slice(index + 1)
    || (word[index] === target[index + 1] && word[index + 1] === target[index]
      && word.slice(index + 2) === target.slice(index + 2));
}

const brands = {
  apple: ['эпл', 'эппл', 'айфон', 'айфоны', 'iphone'],
  samsung: ['самсунг', 'самсунги', 'samsung', 'galaxy', 'галакси'],
  xiaomi: ['ксиаоми', 'сяоми', 'шаоми', 'сиоми', 'xiaomi', 'redmi', 'редми', 'poco', 'поко'],
  google: ['гугл', 'google', 'pixel', 'пиксель', 'пиксел'],
  oneplus: ['ванплас', 'ванплюс', 'oneplus'],
  realme: ['реалми', 'реалме', 'realme'],
  honor: ['хонор', 'онор', 'honor'],
  huawei: ['хуавей', 'huawei'],
  motorola: ['моторола', 'motorola'],
  nothing: ['насинг', 'nothing'],
  vivo: ['виво', 'vivo', 'iqoo'],
  oppo: ['оппо', 'oppo'],
  sony: ['сони', 'sony', 'xperia'],
  asus: ['асус', 'asus', 'zenfone'],
  infinix: ['инфиникс', 'infinix'],
  tecno: ['текно', 'tecno'],
  nubia: ['нубия', 'nubia', 'redmagic'],
  nokia: ['нокиа', 'nokia'],
  lenovo: ['леново', 'lenovo'],
  meizu: ['мейзу', 'meizu'],
  fairphone: ['fairphone', 'фейрфон']
};

const modelAliases = {
  айфон: 'iphone', айфоны: 'iphone', пиксель: 'pixel', пиксел: 'pixel',
  галакси: 'galaxy', редми: 'redmi', поко: 'poco', ультра: 'ultra',
  про: 'pro', плюс: 'plus', макс: 'max', мини: 'mini', норд: 'nord',
  ноут: 'note', нот: 'note', эдж: 'edge', флип: 'flip', фолд: 'fold'
};

const families = new Set(['iphone','pixel','galaxy','redmi','poco','iqoo','xperia','zenfone','redmagic']);
const modelParts = new Set([...families, 'pro','max','plus','ultra','mini','fe','note','nord','edge','flip','fold','phone','magic','reno','lite','fusion','power','turbo','neo','gt','rog','ace','find','razr','xcover','se','nova','pura','legion','duel','camon','spark','zero','hot','redmagic','motorola','note']);
const keyboard = 'авсектмнорхуы';
const corresponding = 'abcektmhopxys';

function modelToken(word) {
  if (/^с\d/.test(word)) word = 's' + word.slice(1);
  if (/\d/.test(word)) return word.replace(/[авсектмнорхуы]/g, letter => corresponding[keyboard.indexOf(letter)]);
  return modelAliases[word] ?? Object.entries(modelAliases).find(([alias]) => closeWord(word, alias))?.[1]
    ?? [...modelParts].find(part => closeWord(word, part)) ?? word;
}

function findBrand(word) {
  return Object.keys(brands).find(brand => brands[brand].includes(word))
    ?? Object.keys(brands).find(brand => brands[brand].some(alias => closeWord(word, alias)));
}

function negative(tokens, index) {
  return ['не', 'без', 'кроме'].includes(tokens[index - 1])
    || (['не', 'без', 'кроме'].includes(tokens[index - 2])
      && /^(нуж|хоч|над|обязатель|для$)/.test(tokens[index - 1] ?? ''));
}

const intents = {
  night: ['ночные', 'ночи', 'ночной', 'ночью', 'ночных', 'ночная', 'вечером', 'сумерки'],
  camera: ['камера', 'камерой', 'камеру', 'фото', 'фотки', 'съемка', 'снимать', 'фоток', 'фотографировать', 'видео', 'портреты', 'фотографий', 'фотографии'],
  battery: ['батарея', 'батареей', 'батарейкой', 'аккумулятор', 'аккумулятором', 'аккум', 'автономность', 'долго', 'долгий', 'долгая', 'емкий', 'живучий', 'дня', 'держал', 'автономный'],
  gaming: ['игры', 'игр', 'играть', 'игровой', 'игровые', 'гейминг', 'мощный', 'производительный', 'fps', 'genshin', 'pubg', 'перегрева'],
  compact: ['компактный', 'компактная', 'небольшой', 'маленький', 'легкий', 'легкая', 'компакт', 'рукой'],
  cheap: ['дешевый', 'дешевые', 'недорогой', 'недорого', 'бюджет', 'бюджетный', 'дешево', 'подешевле', 'экономный'],
  fastCharge: ['быстро', 'быстрая', 'быстрой', 'быструю', 'зарядкой', 'зарядка'],
  zoom: ['зум', 'телевик', 'телеобъектив'],
  everyday: ['бабушки', 'родителей', 'звонков', 'мессенджеров', 'повседневный', 'пожилого', 'ребенка', 'учебы']
};

const money = '(\\d{1,3}(?: \\d{3})+|\\d+(?:[.,]\\d+)?)';
const denomination = '(тыс(?:яч[аи]?)?\\.?|[кk](?![\\p{L}\\d])|₽|руб(?:лей|ля)?\\.?|р\\.(?![\\p{L}]))';
const cost = (value, unit = '') => Math.round(Number(value.replace(/ /g, '').replace(',', '.'))
  * (/^(тыс|[кk]$)/u.test(unit) ? 1000 : 1));
const technicalUnit = /^(?:м\s*[аa]\s*ч|mah|гб|gb|гц|hz|нм|nm|вт|w|мп|mp|грамм|дюйм)/u;

function followedBySpec(text, match) {
  return technicalUnit.test(text.slice(match.index + match[0].length).trimStart());
}

function budget(text) {
  const range = text.match(new RegExp(`(?:^|\\s)(?:от\\s+)?${money}\\s*${denomination}?\\s*(?:-|до)\\s*${money}\\s*${denomination}?`, 'u'));
  if (range && !followedBySpec(text, range) && (range[2] || range[4] || cost(range[1]) >= 1000)) {
    return { min: cost(range[1], range[2] ?? (cost(range[1]) < 1000 ? range[4] : '')), max: cost(range[3], range[4] ?? range[2]) };
  }
  const bounds = text.matchAll(new RegExp(`(?:^|\\s)(до|не\\s+дороже|не\\s+более|меньше|максимум|в\\s+пределах|от|не\\s+дешевле|не\\s+менее|больше|дороже|начиная\\s+с|бюджет(?:ом)?|за|около|примерно)\\s*[:=]?\\s*${money}\\s*${denomination}?`, 'gu'));
  for (const bound of bounds) {
    if (!bound[3] && (cost(bound[2]) < 1000 || followedBySpec(text, bound)
      || text.slice(bound.index + bound[0].length).trimStart().startsWith('до '))) continue;
    const value = cost(bound[2], bound[3]);
    if (/^(от|не дешевле|не менее|больше|дороже|начиная)/u.test(bound[1])) return { min: value };
    if (/^(около|примерно)/u.test(bound[1])) return { target: value };
    return { max: value };
  }
  const marked = text.match(new RegExp(`(?:^|\\s)${money}\\s*${denomination}`, 'u'));
  return marked ? { max: cost(marked[1], marked[2]) } : {};
}

function metric(text, units) {
  const number = '(\\d+(?:[.,]\\d+)?)';
  const suffix = `\\s*(?:${units})(?![\\p{L}\\d])`;
  const range = text.match(new RegExp(`${number}\\s*(?:-|до)\\s*${number}${suffix}`, 'u'));
  if (range) return { lower: Number(range[1].replace(',', '.')), value: Number(range[2].replace(',', '.')), max: true };
  const match = text.match(new RegExp(`(?:(не (?:больше|меньше|более|менее)|до|от|минимум|максимум|≥|≤)\\s*)?${number}${suffix}`, 'u'));
  if (!match) return undefined;
  return { value: Number(match[2].replace(',', '.')), max: /^(?:не больше|не более|до|максимум|≤)$/.test(match[1] ?? '') };
}

function requestedModels(tokens) {
  const hints = [];
  for (let index = 0; index < tokens.length; index++) {
    const token = modelToken(tokens[index]);
    const brand = findBrand(tokens[index]);
    const genericName = /^(galaxy|pixel|iphone|redmi|poco|iqoo|xperia|zenfone|redmagic)$/.test(token);
    const standalone = /^(?:[samfz]\d{2,3}|\d{2}t)$/.test(token) && (token.length > 2);
    if (!brand && !genericName && !standalone) continue;
    const parts = genericName || standalone ? [token] : [];
    for (let next = index + 1; next < tokens.length && next <= index + 6; next++) {
      const part = modelToken(tokens[next]);
      if (!modelParts.has(part) && !/^\d{1,3}[a-z]?$|^[a-z]{1,3}\d{1,3}[a-z]?$|^(?:vi|iv|iii|ii|vii|viii)$/.test(part)) break;
      if (/^\d+$/.test(part) && Number(part) > 99 && !/reno|nova|honor/.test(parts.join(' ') + brand)) break;
      parts.push(part);
    }
    if (parts.some(part => /\d/.test(part))) {
      if (parts[0] === 'pro') parts.shift();
      hints.push({ words: parts, brand, excluded: negative(tokens, index) });
      index += parts.length - (genericName || standalone ? 1 : 0);
    }
  }
  return hints;
}

export function parseQuery(query) {
  const text = normalize(query).replace(/\bdj\b/g, 'до');
  const tokens = words(text);
  const wanted = {};
  const excludedIntents = [];
  for (const [key, aliases] of Object.entries(intents)) {
    const indexes = tokens.flatMap((word, index) => aliases.some(alias => closeWord(word, alias)) ? [index] : []);
    if (indexes.some(index => !negative(tokens, index))) wanted[key] = true;
    if (indexes.length && !wanted[key]) excludedIntents.push(key);
  }
  const modelHints = requestedModels(tokens);
  const brandHints = tokens.flatMap((token, index) => {
    const brand = findBrand(token);
    return brand ? [{ brand, family: families.has(modelToken(token)) ? modelToken(token) : null, excluded: negative(tokens, index) }] : [];
  });
  if (wanted.night && excludedIntents.includes('camera')) delete wanted.night;
  if (wanted.night) wanted.camera = true;
  if (wanted.fastCharge && !/(заряд|\d\s*вт|charg)/u.test(text)) delete wanted.fastCharge;
  const features = {};
  tokens.forEach((token, index) => {
    const key = {
      nfc:'nfc', нфс:'nfc', esim:'esim', есим:'esim', ois:'ois', окс:'ois',
      oled:'oled', oledэкран:'oled', олед:'oled', amoled:'oled', амолед:'oled',
      ip68:'ip68', ip69:'ip69', ip67:'ip67', '5g':'5g', '5г':'5g',
      андроид:'android', android:'android', ios:'ios', айос:'ios'
    }[token];
    if (key) features[key] = !negative(tokens, index);
  });
  if (/(беспроводн\p{L}*|wireless)\s+(заряд\p{L}*|charging)/u.test(text)) {
    features.wireless = !/без\s+беспроводн/u.test(text);
    if (!/(быстр\p{L}*|\d+\s*вт)/u.test(text)) delete wanted.fastCharge;
  }
  if (/оптическ\p{L}*\s+стабилизац/u.test(text)) features.ois = !/без\s+оптическ/u.test(text);
  if (/(водозащит|влагозащит)/u.test(text) && !Object.keys(features).some(key => key.startsWith('ip'))) {
    features.water = !/без\s+(водозащит|влагозащит)/u.test(text);
  }
  if (/\bufs\s*4[.,]0\b/u.test(text)) features.ufs = !/без\s+ufs/u.test(text);
  const memoryText = text.replace(/(\d+)\s*\/\s*(\d+)(?!\d)\s*(?:гб|gb)?/gu,
    (original, ram, storage) => Number(ram) <= 32 && Number(storage) >= 64 ? `${ram} гб озу ${storage} гб` : original);
  const ram = metric(memoryText, '(?:гб|gb)\\s*(?:озу|ram|оператив\\p{L}*)');
  const storage = metric(memoryText.replace(/\d+\s*(?:гб|gb)\s*(?:озу|ram|оператив\p{L}*)/gu, ''), 'гб|gb');
  return {
    budget: budget(text), wanted, brandHints, modelHints, features,
    metrics: {
      battery: metric(text, 'м\\s*[аa]\\s*ч|mah'), refresh: metric(text, 'гц|hz'),
      charge: metric(text, 'вт|w'), ram, storage,
      inches: metric(text, 'дюйм\\p{L}*|inches|["″]'), weight: metric(text, 'грамм\\p{L}*|г(?!б)'),
      cameraMp: metric(text, 'мп|mp')
    },
    twoDays: /(?:\b2|дв[аое])\s*(?:дн[яей]|сут)/u.test(text)
  };
}

export function tokensForModel(value) {
  return words(value).map(modelToken);
}

export function tokensForExpert(value) {
  return words(value).map(word => {
    const model = modelToken(word);
    return model === word && !families.has(word) ? findBrand(word) ?? word : model;
  });
}
