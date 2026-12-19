import {
  type City,
  type Crop,
  type Disease,
  type LocalizedText,
  cities,
  crops,
  diseaseDocument,
  getCity,
  getDiseasesForCrop,
} from '../data.js';
import { formatPkr, getMandiOverview, getMandiPrices, mandiCrops } from './mandi.js';
import { getWeather } from './weather.js';

export type AssistantIntent =
  | 'greeting'
  | 'thanks'
  | 'weather'
  | 'spray'
  | 'mandi'
  | 'disease'
  | 'fertiliser'
  | 'irrigation'
  | 'sowing'
  | 'fallback';

export type AssistantAction = 'scan' | 'weather' | 'mandi' | null;

export interface AssistantResponse {
  intent: AssistantIntent;
  reply: LocalizedText;
  suggestedAction: AssistantAction;
  meta?: { cityId?: string; cropId?: string };
}

type CropId = Crop['id'];

const cropWords: Record<CropId, string[]> = {
  cotton: ['cotton', 'kapas', 'phutti', 'کپاس', 'پھٹی'],
  wheat: ['wheat', 'gandum', 'gandam', 'گندم'],
  rice: ['rice', 'paddy', 'chawal', 'dhan', 'چاول', 'دھان', 'باسمتی', 'basmati', 'irri'],
};

const mandiCropWords: Record<(typeof mandiCrops)[number]['id'], string[]> = {
  cotton: ['cotton', 'kapas', 'phutti', 'کپاس', 'پھٹی'],
  wheat: ['wheat', 'gandum', 'gandam', 'گندم'],
  basmati: ['basmati', 'باسمتی', 'super basmati'],
  irri: ['irri', 'آئی آر آر آئی', 'irri-6', 'irri 6'],
};

const diseaseAliases: Record<string, string[]> = {
  cotton_bacterial_blight: ['bacterial blight', 'بیکٹیریل بلائٹ'],
  cotton_curl_virus: ['curl virus', 'leaf curl', 'مروڑا', 'مروڑ'],
  cotton_herbicide_damage: ['herbicide damage', 'herbicide', 'جڑی بوٹی مار'],
  cotton_leaf_hopper_jassids: ['jassid', 'leaf hopper', 'leafhopper', 'جیسڈ', 'پتہ ٹڈا'],
  cotton_leaf_redding: ['leaf redding', 'leaf reddening', 'پتے سرخ', 'سرخ پتے'],
  cotton_leaf_variegation: ['variegation', 'variegated', 'رنگت کا بگاڑ'],
  rice_bacterial_leaf_blight: ['bacterial leaf blight', 'bacterial blight', 'بیکٹیریل جھلساؤ'],
  rice_brown_spot: ['brown spot', 'بھورا دھبہ'],
  rice_leaf_blast: ['leaf blast', 'rice blast', 'بلاسٹ'],
  rice_leaf_scald: ['leaf scald', 'scald', 'اسکالڈ'],
  rice_narrow_brown_leaf_spot: ['narrow brown', 'تنگ بھورا'],
  rice_hispa: ['hispa', 'ہسپا'],
  rice_sheath_blight: ['sheath blight', 'شیٹھ بلائٹ'],
  wheat_black_point: ['black point', 'blackpoint', 'کالا نقطہ', 'بلیک پوائنٹ'],
  wheat_fusarium_foot_rot: ['fusarium', 'foot rot', 'جڑ کا گلنا', 'فیوزیریم'],
  wheat_leaf_blight: ['leaf blight', 'جھلساؤ'],
  wheat_blast: ['wheat blast', 'گندم کا بلاسٹ'],
};

const cropLabels: Record<CropId, { en: string; ur: string }> = {
  cotton: { en: 'cotton', ur: 'کپاس' },
  wheat: { en: 'wheat', ur: 'گندم' },
  rice: { en: 'rice', ur: 'چاول' },
};

function both(en: string, ur: string): LocalizedText {
  return { en, ur };
}

function normalize(message: string): string {
  return message.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}

function includesAny(message: string, keywords: string[]): boolean {
  return keywords.some((keyword) => message.includes(keyword.toLowerCase()));
}

function findCity(message: string, fallbackCityId?: string | null): City {
  for (const city of cities) {
    if (message.includes(city.name.toLowerCase()) || message.includes(city.nameUr)) return city;
  }
  return getCity(fallbackCityId);
}

function findCrop(message: string): CropId | null {
  for (const crop of crops) {
    if (includesAny(message, cropWords[crop.id])) return crop.id;
  }
  return null;
}

function findMandiCrop(message: string): (typeof mandiCrops)[number]['id'] | null {
  const order: (typeof mandiCrops)[number]['id'][] = ['basmati', 'irri', 'cotton', 'wheat'];
  for (const cropId of order) {
    if (includesAny(message, mandiCropWords[cropId])) return cropId;
  }
  return null;
}

function findDisease(message: string, cropId: CropId | null): { disease?: Disease; ambiguous?: Disease[] } {
  const pool = cropId ? getDiseasesForCrop(cropId) : diseaseDocument.diseases;
  const matches = pool.filter((disease) => {
    const names = [disease.label.toLowerCase(), disease.name.en.toLowerCase(), disease.name.ur];
    if (names.some((name) => message.includes(name))) return true;
    const aliases = diseaseAliases[disease.id] ?? [];
    return aliases.some((alias) => message.includes(alias.toLowerCase()));
  });
  const unique = [...new Map(matches.map((disease) => [disease.id, disease])).values()];
  if (unique.length === 1) return { disease: unique[0] };
  if (unique.length > 1) return { ambiguous: unique };
  return {};
}

function cropListForHumans(): string {
  return 'cotton, wheat and rice';
}

function cropListForHumansUr(): string {
  return 'کپاس، گندم اور چاول';
}

function weatherReply(city: City, weather: Awaited<ReturnType<typeof getWeather>>, askedAboutRain: boolean): LocalizedText {
  const today = weather.daily[0];
  const conditionEn = weather.current.condition.en.toLowerCase();
  const conditionUr = weather.current.condition.ur;
  const caveatEn = weather.isFallback ? ' The live weather service is unavailable, so this is a sample forecast.' : '';
  const caveatUr = weather.isFallback ? ' لائیو موسم کی سروس دستیاب نہیں، اس لیے یہ نمونہ پیش گوئی ہے۔' : '';
  const leadEn = askedAboutRain
    ? `In ${city.name}, the chance of rain today is ${today?.rainChance ?? 0}%.`
    : `In ${city.name}, it is currently ${weather.current.temperature}°C with ${conditionEn}.`;
  const leadUr = askedAboutRain
    ? `${city.nameUr} میں آج بارش کا امکان ${today?.rainChance ?? 0} فیصد ہے۔`
    : `${city.nameUr} میں اس وقت درجہ حرارت ${weather.current.temperature} ڈگری اور موسم ${conditionUr} ہے۔`;
  const adviceDetailEn = weather.sprayAdvice.detail.en;
  const adviceEn = ` ${weather.sprayAdvice.title.en}: ${
    adviceDetailEn ? adviceDetailEn.charAt(0).toLowerCase() + adviceDetailEn.slice(1) : adviceDetailEn
  }`;
  const adviceUr = ` ${weather.sprayAdvice.title.ur}: ${weather.sprayAdvice.detail.ur}`;
  const highAlert = weather.alerts.find((alert) => alert.severity === 'high');
  const alertEn = highAlert ? ` ${highAlert.title.en}: ${highAlert.detail.en}` : '';
  const alertUr = highAlert ? ` ${highAlert.title.ur}: ${highAlert.detail.ur}` : '';
  return both(
    `${leadEn}${adviceEn}${alertEn}${caveatEn}`.replace(/\s+/g, ' ').trim(),
    `${leadUr}${adviceUr}${alertUr}${caveatUr}`.replace(/\s+/g, ' ').trim(),
  );
}

function mandiReply(city: City, cropId: (typeof mandiCrops)[number]['id'] | null): { reply: LocalizedText; cropId?: string } {
  if (!cropId) {
    const overview = getMandiOverview(city.id);
    const rows = overview.rows.filter((row) => row.crop.id !== 'irri');
    const enLines = rows
      .filter((row) => row.localMarket)
      .map((row) => `${row.crop.name}: PKR ${formatPkr(row.localMarket!.price)} per 40 kg, ${row.localMarket!.change >= 0 ? 'up' : 'down'} ${Math.abs(row.localMarket!.changePct)}% from yesterday`);
    const urLines = rows
      .filter((row) => row.localMarket)
      .map((row) => `${row.crop.nameUr}: ${formatPkr(row.localMarket!.price)} روپے فی 40 کلو، کل سے ${Math.abs(row.localMarket!.changePct)} فیصد ${row.localMarket!.change >= 0 ? 'اضافہ' : 'کمی'}`);
    return {
      cropId: undefined,
      reply: both(
        `Indicative rates in ${city.name} today — ${enLines.join('; ')}. Tell me which crop you want to sell, and I can compare nearby mandis.`,
        `${city.nameUr} میں آج کے اندازاً ریٹ — ${urLines.join('؛ ')}۔ بتائیں کون سی فصل بیچنی ہے، میں قریبی منڈیوں کا موازنہ کر دوں گا۔`,
      ),
    };
  }

  const data = getMandiPrices(cropId, city.id);
  const local = data.localMarket;
  const best = data.bestMarket;
  if (!local || !best) {
    return {
      cropId,
      reply: both(
        `I could not find a rate for ${cropId} in ${city.name} today. Please check the Mandi board.`,
        `آج ${city.nameUr} میں ${cropId} کا ریٹ نہیں ملا۔ براہ کرم منڈی بورڈ دیکھیں۔`,
      ),
    };
  }
  const changeEn = local.change === 0 ? 'unchanged from yesterday' : `${local.change > 0 ? 'up' : 'down'} PKR ${formatPkr(Math.abs(local.change))} from yesterday`;
  const changeUr = local.change === 0 ? 'کل کے مقابلے میں کوئی تبدیلی نہیں' : `کل کے مقابلے میں ${formatPkr(Math.abs(local.change))} روپے ${local.change > 0 ? 'زیادہ' : 'کم'}`;
  const bestEn = best.cityId === local.cityId
    ? 'This is also the best rate on today\'s board.'
    : `${best.marketName.en} is higher at PKR ${formatPkr(best.price)} per 40 kg.`;
  const bestUr = best.cityId === local.cityId
    ? 'یہ آج کے بورڈ کی سب سے اچھی قیمت بھی ہے۔'
    : `${best.marketName.ur} پر یہ ${formatPkr(best.price)} روپے فی 40 کلو ہے۔`;
  return {
    cropId,
    reply: both(
      `In ${local.marketName.en} today, ${data.crop.name.toLowerCase()} is PKR ${formatPkr(local.price)} per 40 kg, ${changeEn}. ${bestEn} These are indicative rates, so confirm with the market before selling.`,
      `آج ${local.marketName.ur} میں ${data.crop.nameUr} ${formatPkr(local.price)} روپے فی 40 کلو ہے، ${changeUr}۔ ${bestUr} یہ اندازاً ریٹ ہیں، اس لیے فروخت سے پہلے منڈی سے تصدیق کر لیں۔`,
    ),
  };
}

function directDiseaseReply(disease: Disease, ambiguous?: Disease[]): AssistantResponse {
  if (ambiguous && ambiguous.length > 1) {
    const cropNames = [...new Set(ambiguous.map((item) => item.crop))];
    return {
      intent: 'disease',
      reply: both(
        `That name can match more than one crop problem (${ambiguous.map((item) => item.name.en).join(', ')}). Which crop is it? For a reliable answer, please scan the leaf in Crop Doctor.`,
        `یہ نام ایک سے زیادہ فصلوں کی بیماری سے میل کھاتا ہے (${ambiguous.map((item) => item.name.ur).join('، ')})۔ کون سی فصل ہے؟ قابلِ اعتماد جواب کے لیے کراپ ڈاکٹر میں پتہ اسکین کریں۔`,
      ),
      suggestedAction: 'scan',
      meta: { cropId: cropNames[0] },
    };
  }
  const treatment = disease.treatment.en[0] ?? '';
  const treatmentUr = disease.treatment.ur[0] ?? '';
  return {
    intent: 'disease',
    reply: both(
      `${disease.name.en}: ${disease.summary.en} First step: ${treatment} For a closer look, scan the leaf in Crop Doctor.`,
      `${disease.name.ur}: ${disease.summary.ur} پہلا قدم: ${treatmentUr} مزید تصدیق کے لیے کراپ ڈاکٹر میں پتہ اسکین کریں۔`,
    ),
    suggestedAction: 'scan',
    meta: { cropId: disease.crop },
  };
}

function unknownCropProblemReply(cropId: CropId | null): AssistantResponse {
  if (!cropId) {
    return {
      intent: 'disease',
      reply: both(
        `I can help shortlist a crop problem, but a photo gives a much better answer. Which crop is affected — ${cropListForHumans()}? Open Crop Doctor and upload a close-up of the leaf in daylight.`,
        `میں فصل کے مسئلے کے بارے میں بتا سکتا ہوں، مگر تصویر سے بہتر اندازہ ہوتا ہے۔ کون سی فصل متاثر ہے — ${cropListForHumansUr()}؟ کراپ ڈاکٹر کھولیں اور دن کی روشنی میں پتے کی قریبی تصویر اپ لوڈ کریں۔`,
      ),
      suggestedAction: 'scan',
    };
  }
  const examples: Record<CropId, { en: string; ur: string }> = {
    cotton: { en: 'bacterial blight, leaf curl virus and jassid damage', ur: 'بیکٹیریل بلائٹ، مروڑا وائرس اور جیسڈز کا نقصان' },
    rice: { en: 'leaf blast, brown spot and bacterial leaf blight', ur: 'پتوں کا بلاسٹ، بھورا دھبہ اور بیکٹیریل جھلساؤ' },
    wheat: { en: 'leaf blight, black point and wheat blast', ur: 'پتوں کا جھلساؤ، بلیک پوائنٹ اور گندم کا بلاسٹ' },
  };
  return {
    intent: 'disease',
    reply: both(
      `For ${cropLabels[cropId].en}, common leaf problems include ${examples[cropId].en}. A clear close-up photo is the safest way to narrow it down, so open Crop Doctor and scan the leaf.`,
      `${cropLabels[cropId].ur} میں پتوں کے عام مسائل میں ${examples[cropId].ur} شامل ہیں۔ درست اندازے کے لیے پتے کی صاف قریبی تصویر لیں اور کراپ ڈاکٹر میں اسکین کریں۔`,
    ),
    suggestedAction: 'scan',
    meta: { cropId },
  };
}

function farmTipReply(
  intent: 'fertiliser' | 'irrigation' | 'sowing',
  cropId: CropId | null,
): AssistantResponse {
  const tips: Record<CropId, Record<'fertiliser' | 'irrigation' | 'sowing', LocalizedText>> = {
    cotton: {
      fertiliser: both(
        'For cotton, use a soil-test-based balanced NPK dose and avoid excess nitrogen, which invites jassids and rank growth. Split nitrogen with irrigation.',
        'کپاس کے لیے مٹی کے ٹیسٹ کے مطابق متوازن این پی کے استعمال کریں اور اضافی نائٹروجن سے بچیں، کیونکہ اس سے جیسڈز اور بے جا بڑھوتری ہوتی ہے۔ نائٹروجن آبپاشی کے ساتھ تقسیم کریں۔',
      ),
      irrigation: both(
        'Irrigate cotton at the critical growth stages and keep moisture steady during flowering and boll formation. Avoid waterlogging.',
        'کپاس کو اہم بڑھوتری کے مراحل پر آبپاشی کریں اور پھول اور ٹینڈے بننے کے دوران نمی یکساں رکھیں۔ کھیت میں پانی جمع نہ ہونے دیں۔',
      ),
      sowing: both(
        'Plant cotton with certified seed when the soil is warm and use proper plant spacing so leaves dry quickly after rain.',
        'مٹی گرم ہونے پر تصدیق شدہ بیج سے کپاس بوئیں اور مناسب فاصلہ رکھیں تاکہ بارش کے بعد پتے جلدی خشک ہوں۔',
      ),
    },
    wheat: {
      fertiliser: both(
        'For wheat, apply full phosphorus and potassium at sowing and split nitrogen into two or three doses with irrigation. Avoid excess nitrogen.',
        'گندم کے لیے بوائی کے وقت پوری فاسفورس اور پوٹاشیم ڈالیں اور نائٹروجن کو آبپاشی کے ساتھ دو یا تین قسطوں میں تقسیم کریں۔ اضافی نائٹروجن سے بچیں۔',
      ),
      irrigation: both(
        'Wheat needs water most at crown root initiation, tillering, booting and grain filling. Avoid waterlogging at all stages.',
        'گندم کو تاج جڑوں کی ابتدا، کلیوں، بالی نکلنے اور دانہ بھرنے کے مراحل پر پانی کی سب سے زیادہ ضرورت ہوتی ہے۔ ہر مرحلے پر پانی جمع ہونے سے بچیں۔',
      ),
      sowing: both(
        'Sow wheat at the recommended time for your area using certified, treated seed. Avoid very late sowing and too-deep planting.',
        'اپنے علاقے کے تجویز کردہ وقت پر تصدیق شدہ اور علاج شدہ بیج سے گندم بوئیں۔ بہت دیر سے بوائی اور زیادہ گہرا کاشت سے بچیں۔',
      ),
    },
    rice: {
      fertiliser: both(
        'For rice, use balanced NPK and apply nitrogen in splits. Excess nitrogen makes leaves soft and increases blast and hispa damage.',
        'چاول کے لیے متوازن این پی کے استعمال کریں اور نائٹروجن قسطوں میں ڈالیں۔ زیادہ نائٹروجن پتے نرم بناتی ہے اور بلاسٹ اور ہسپا کا نقصان بڑھاتی ہے۔',
      ),
      irrigation: both(
        'Keep shallow standing water during rice establishment and avoid water stress at panicle initiation. Drain the field before harvest.',
        'چاول کی ابتدائی بڑھوتری میں ہلکا کھڑا پانی رکھیں اور بالی بننے کے وقت پانی کی کمی نہ ہونے دیں۔ کٹائی سے پہلے کھیت کا پانی نکال دیں۔',
      ),
      sowing: both(
        'Use certified seed of a rice variety suited to your area and season, and raise a healthy nursery without dense sowing.',
        'اپنے علاقے اور موسم کے مطابق چاول کی قسم کا تصدیق شدہ بیج استعمال کریں اور گھنی بوائی کے بغیر صحت مند نرسری اگائیں۔',
      ),
    },
  };
  const generic: Record<'fertiliser' | 'irrigation' | 'sowing', LocalizedText> = {
    fertiliser: both(
      'Apply fertiliser on a soil-test basis and use a balanced NPK dose. Excess nitrogen causes soft growth and more pest attack. Tell me the crop for a more specific plan.',
      'کھاد مٹی کے ٹیسٹ کے مطابق اور متوازن این پی کے مقدار میں ڈالیں۔ زیادہ نائٹروجن نرم بڑھوتری اور کیڑوں کا حملہ بڑھاتی ہے۔ زیادہ تفصیل کے لیے فصل کا نام بتائیں۔',
    ),
    irrigation: both(
      'Irrigate at the crop\'s critical stages and avoid both drought stress and standing water. Tell me the crop and I can be more specific.',
      'فصل کے اہم مراحل پر آبپاشی کریں اور خشکی اور پانی جمع ہونے دونوں سے بچیں۔ فصل کا نام بتائیں تو میں مزید تفصیل دے سکتا ہوں۔',
    ),
    sowing: both(
      'Use certified seed of a variety suited to your area and sow at the recommended time. Tell me the crop for more specific advice.',
      'اپنے علاقے کے مطابق تصدیق شدہ بیج استعمال کریں اور تجویز کردہ وقت پر بوائی کریں۔ زیادہ تفصیل کے لیے فصل کا نام بتائیں۔',
    ),
  };
  const tip = cropId ? tips[cropId][intent] : generic[intent];
  return {
    intent,
    reply: tip,
    suggestedAction: null,
    meta: cropId ? { cropId } : undefined,
  };
}

export async function askAssistant(input: {
  message: string;
  language?: string;
  cityId?: string | null;
}): Promise<AssistantResponse> {
  const message = normalize(input.message ?? '');
  if (!message) {
    return {
      intent: 'fallback',
      reply: both(
        'Please type or say a question. I can help with weather, mandi prices, spraying windows and crop problems.',
        'براہ کرم سوال لکھیں یا بولیں۔ میں موسم، منڈی کے ریٹ، اسپرے کے موسم اور فصل کے مسائل میں مدد کر سکتا ہوں۔',
      ),
      suggestedAction: null,
    };
  }

  const city = findCity(message, input.cityId);
  const isGreeting = includesAny(message, ['assalam', 'salam', 'hello', 'hi ', 'hey', 'السلام', 'سلام', 'ہیلو', 'ہائے']) || /^hi[!.]?$/.test(message);
  const isThanks = includesAny(message, ['thank', 'shukriya', 'شکریہ', 'جزاک']);
  const asksRain = includesAny(message, ['rain', 'barish', 'بارش', 'بارشیں', 'بارش ہوگی']);
  const asksSpray = includesAny(message, ['spray', 'اسپرے', 'سپرے', 'چھڑکاؤ', 'چھڑکاو']);
  const asksMandi = includesAny(message, ['price', 'rate', 'mandi', 'market', 'sell', 'قیمت', 'منڈی', 'بھاؤ', 'نرخ', 'ریٹ', 'بیچ']);
  const asksWeather = includesAny(message, [
    'weather', 'temperature', 'garmi', 'sardi', 'mausam', 'mosam', 'humidity', 'wind', 'fog',
    'موسم', 'درجہ حرارت', 'گرمی', 'سردی', 'نمی', 'ہوا', 'دھند',
  ]);
  const asksDisease = includesAny(message, [
    'disease', 'leaf', 'leaves', 'spot', 'spots', 'yellow', 'yellowing', 'curl', 'pest', 'insect', 'scan', 'problem',
    'بیماری', 'پتہ', 'پتے', 'پیلا', 'پیلے', 'کیڑا', 'کیڑے', 'دھبہ', 'دھبے', 'مروڑ', 'سکین', 'مسئلہ', 'خراب',
  ]);
  const asksFertiliser = includesAny(message, ['fertiliser', 'fertilizer', 'khad', 'urea', 'dap', 'npk', 'کھاد', 'یوریا', 'ڈی اے پی']);
  const asksIrrigation = includesAny(message, ['irrigat', 'water', 'paani', 'pani', 'آبپاشی', 'پانی', 'سینچائی']);
  const asksSowing = includesAny(message, ['sow', 'sowing', 'plant', 'بوائی', 'بونا', 'کب لگائیں', 'کاشت کب']);
  const cropId = findCrop(message);

  if (isThanks) {
    return {
      intent: 'thanks',
      reply: both(
        'You are welcome. May your crop stay healthy and your harvest be strong. Ask me whenever you need help.',
        'کوئی بات نہیں۔ اللہ آپ کی فصل کو صحت مند اور پیداوار کو بہتر رکھے۔ جب بھی ضرورت ہو مجھ سے پوچھیں۔',
      ),
      suggestedAction: null,
    };
  }
  if (isGreeting && message.split(' ').length <= 4 && !asksMandi && !asksWeather && !asksDisease && !asksSpray) {
    return {
      intent: 'greeting',
      reply: both(
        'Assalam-o-Alaikum! I am Kisan Dost. Ask me about today\'s weather, mandi rates, the best spray window, or a crop problem.',
        'السلام علیکم! میں کسان دوست ہوں۔ آج کے موسم، منڈی کے ریٹ، اسپرے کے بہترین وقت یا فصل کے مسئلے کے بارے میں پوچھیں۔',
      ),
      suggestedAction: null,
    };
  }

  if (asksSpray) {
    const weather = await getWeather(city.id);
    const advice = weather.sprayAdvice;
    const caveatEn = weather.isFallback ? ' Weather is currently a sample forecast.' : '';
    const caveatUr = weather.isFallback ? ' موسم اس وقت نمونہ پیش گوئی ہے۔' : '';
    return {
      intent: 'spray',
      reply: both(`${advice.title.en}: ${advice.detail.en}${caveatEn}`, `${advice.title.ur}: ${advice.detail.ur}${caveatUr}`),
      suggestedAction: 'weather',
      meta: { cityId: city.id },
    };
  }

  if (asksMandi) {
    const mandiCropId = findMandiCrop(message);
    const result = mandiReply(city, mandiCropId);
    return {
      intent: 'mandi',
      reply: result.reply,
      suggestedAction: 'mandi',
      meta: { cityId: city.id, ...(result.cropId ? { cropId: result.cropId } : {}) },
    };
  }

  if (asksRain || asksWeather) {
    const weather = await getWeather(city.id);
    return {
      intent: 'weather',
      reply: weatherReply(city, weather, asksRain),
      suggestedAction: 'weather',
      meta: { cityId: city.id },
    };
  }

  if (asksFertiliser) return farmTipReply('fertiliser', cropId);
  if (asksIrrigation) return farmTipReply('irrigation', cropId);
  if (asksSowing) return farmTipReply('sowing', cropId);

  if (asksDisease) {
    const match = findDisease(message, cropId);
    if (match.disease) return directDiseaseReply(match.disease);
    if (match.ambiguous) return directDiseaseReply(match.ambiguous[0]!, match.ambiguous);
    return unknownCropProblemReply(cropId);
  }

  return {
    intent: 'fallback',
    reply: both(
      'I can help with weather, mandi prices, spray timing and crop problems. Try: “Will it rain in Multan today?” or “What is the cotton price in Multan?” For a leaf problem, open Crop Doctor and scan a clear photo.',
      'میں موسم، منڈی کے ریٹ، اسپرے کے وقت اور فصل کے مسائل میں مدد کر سکتا ہوں۔ کوشش کریں: ”کیا آج ملتان میں بارش ہوگی؟“ یا ”ملتان میں کپاس کا ریٹ کیا ہے؟“ پتے کے مسئلے کے لیے کراپ ڈاکٹر کھول کر صاف تصویر اسکین کریں۔',
    ),
    suggestedAction: null,
  };
}
