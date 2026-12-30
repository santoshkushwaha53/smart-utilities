/** Supertonic 3 by Supertone (OpenRAIL-M). Files are fetched once from Hugging Face, pinned to a revision. */
const HF = "https://huggingface.co";
const FULL = `${HF}/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323`;
/** community int8 build of the same model */
const INT8 = `${HF}/csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/resolve/cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4`;

export type ModelId = "light" | "best";
export type ModelFile = { url: string; bytes: number };
export type Model = { id: ModelId; name: string; about: string; files: Record<"duration" | "encoder" | "estimator" | "vocoder" | "config" | "indexer", ModelFile> };

const shared = {
  duration: { url: `${FULL}/onnx/duration_predictor.onnx`, bytes: 3700147 },
  config: { url: `${FULL}/onnx/tts.json`, bytes: 8253 },
  indexer: { url: `${FULL}/onnx/unicode_indexer.json`, bytes: 277676 },
};

export const MODELS: Model[] = [
  {
    id: "light", name: "Light", about: "Hindi, English + 30. Best for phones",
    files: { ...shared,
      encoder: { url: `${INT8}/text_encoder.int8.onnx`, bytes: 36416150 },
      estimator: { url: `${INT8}/vector_estimator.int8.onnx`, bytes: 78400833 },
      vocoder: { url: `${INT8}/vocoder.int8.onnx`, bytes: 25991073 } },
  },
  {
    id: "best", name: "Full", about: "Same languages, for computers",
    files: { ...shared,
      encoder: { url: `${FULL}/onnx/text_encoder.onnx`, bytes: 36416150 },
      estimator: { url: `${FULL}/onnx/vector_estimator.onnx`, bytes: 256534781 },
      vocoder: { url: `${FULL}/onnx/vocoder.onnx`, bytes: 101424195 } },
  },
];

export const megabytes = (m: Model) => Math.round(Object.values(m.files).reduce((n, f) => n + f.bytes, 0) / 1e6);
export const voiceUrl = (id: string) => `${FULL}/voice_styles/${id}.json`;
export const LICENSE_URL = "https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE";

/** The names are only labels: a voice sounds the same whichever name is shown. */
export const VOICES = [
  ["F1", "Ava", "Priya"], ["F2", "Bella", "Ananya"], ["F3", "Clara", "Kavya"], ["F4", "Diya", "Diya"], ["F5", "Emma", "Meera"],
  ["M1", "Adam", "Arjun"], ["M2", "Ben", "Rohan"], ["M3", "Carlos", "Vikram"], ["M4", "Dev", "Dev"], ["M5", "Ethan", "Karan"],
].map(([id, name, indian]) => ({ id, name, indian, group: id[0] === "F" ? "Female" : "Male" }));

/** languages that show the Indian names */
export const INDIAN_NAME_LANGS = ["hi", "mr", "ne", "en", "en-IN", "bn", "te", "ta", "gu", "kn", "ml", "pa", "or"];

export const PACES = [{ name: "Calm", speed: 0.9 }, { name: "Normal", speed: 1.05 }, { name: "Lively", speed: 1.25 }];

/** code, name, a short line used to try a voice */
/** listed first, under "Indian languages" */
export const INDIAN_LANGUAGES: [string, string, string][] = [
  ["hi", "Hindi · हिन्दी", "नमस्ते! मेरी आवाज़ ऐसी सुनाई देती है।"],
  ["bn", "Bengali · বাংলা (beta)", "নমস্কার! আমার কণ্ঠ এরকম শোনায়।"],
  ["mr", "Marathi · मराठी (beta)", "नमस्कार! माझा आवाज असा ऐकू येतो."],
  ["te", "Telugu · తెలుగు (beta)", "నమస్తే! నా గొంతు ఇలా వినిపిస్తుంది."],
  ["ta", "Tamil · தமிழ் (beta)", "வணக்கம்! என் குரல் இப்படி இருக்கும்."],
  ["gu", "Gujarati · ગુજરાતી (beta)", "નમસ્તે! મારો અવાજ આવો સંભળાય છે."],
  ["kn", "Kannada · ಕನ್ನಡ (beta)", "ನಮಸ್ಕಾರ! ನನ್ನ ಧ್ವನಿ ಹೀಗೆ ಕೇಳಿಸುತ್ತದೆ."],
  ["ml", "Malayalam · മലയാളം (beta)", "നമസ്കാരം! എന്റെ ശബ്ദം ഇങ്ങനെയാണ്."],
  ["pa", "Punjabi · ਪੰਜਾਬੀ (beta)", "ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ! ਮੇਰੀ ਆਵਾਜ਼ ਇਸ ਤਰ੍ਹਾਂ ਸੁਣਾਈ ਦਿੰਦੀ ਹੈ।"],
  ["or", "Odia · ଓଡ଼ିଆ (beta)", "ନମସ୍କାର! ମୋ ସ୍ୱର ଏପରି ଶୁଣାଯାଏ।"],
  ["ne", "Nepali · नेपाली (beta)", "नमस्ते! मेरो आवाज यस्तो सुनिन्छ।"],
  ["en-IN", "English (India) (beta)", "Hello! This is how my voice sounds."],
  ["en", "English", "Hello! This is how my voice sounds."],
];

/**
 * Languages served by Ninada (gnumanth/ninada, CC BY 4.0): one small model per language and voice.
 * [code the model knows, female bytes, male bytes]
 */
const NINADA = "https://huggingface.co/gnumanth/ninada/resolve/ea1b29d4520ca549df3f765ef9cb188046549a2d/onnx_mobile";
export const NINADA_VOICES: Record<string, [string, number, number]> = {
  bn: ["bn", 22735138, 22735138],
  te: ["te", 22737098, 22737098],
  ta: ["ta", 22727492, 22727492],
  gu: ["gu", 22739842, 22739842],
  kn: ["kn", 22732197, 22732196],
  ml: ["ml", 22735334, 22735334],
  pa: ["pa", 22732196, 22732196],
  or: ["or", 22733962, 22733962],
  "en-IN": ["en", 22735530, 22735530],
};

/** a "voice key" names what must be downloaded: "light", "best" or "n:ta:F" */
export function ninadaFile(key: string): ModelFile & { code: string } {
  const [, lang, gender] = key.split(":");
  const [code, female, male] = NINADA_VOICES[lang];
  return { code, url: `${NINADA}/${code}${gender === "F" ? "_female" : ""}.onnx`, bytes: gender === "F" ? female : male };
}

/** the script each Indian voice needs; other letters are read wrongly or skipped */
export const SCRIPTS: Record<string, RegExp> = {
  bn: /\p{Script=Bengali}/gu, te: /\p{Script=Telugu}/gu, ta: /\p{Script=Tamil}/gu, gu: /\p{Script=Gujarati}/gu,
  kn: /\p{Script=Kannada}/gu, ml: /\p{Script=Malayalam}/gu, pa: /\p{Script=Gurmukhi}/gu, or: /\p{Script=Oriya}/gu,
};

/** the model has no tag for these; they share the Devanagari script, so they are read with the Hindi one */
export const MODEL_TAG: Record<string, string> = { mr: "hi", ne: "hi" };

export const OTHER_LANGUAGES: [string, string, string][] = [
  ["id", "Indonesian · Bahasa Indonesia", "Halo! Beginilah suara saya."],
  ["es", "Spanish · Español", "¡Hola! Así suena mi voz."],
  ["ar", "Arabic · العربية", "مرحبا! هكذا يبدو صوتي."],
  ["fr", "French · Français", "Bonjour ! Voici ma voix."],
  ["de", "German · Deutsch", "Hallo! So klingt meine Stimme."],
  ["pt", "Portuguese · Português", "Olá! É assim que soa a minha voz."],
  ["ja", "Japanese · 日本語", "こんにちは。これが私の声です。"],
  ["ko", "Korean · 한국어", "안녕하세요. 제 목소리입니다."],
  ["vi", "Vietnamese · Tiếng Việt", "Xin chào! Đây là giọng của tôi."],
  ["it", "Italian · Italiano", "Ciao! Questa è la mia voce."],
  ["ru", "Russian · Русский", "Привет! Так звучит мой голос."],
  ["tr", "Turkish · Türkçe", "Merhaba! Sesim böyle."],
  ["nl", "Dutch · Nederlands", "Hallo! Zo klinkt mijn stem."],
  ["pl", "Polish · Polski", "Cześć! Tak brzmi mój głos."],
  ["uk", "Ukrainian · Українська", "Привіт! Так звучить мій голос."],
  ["sv", "Swedish · Svenska", "Hej! Så här låter min röst."],
  ["da", "Danish · Dansk", "Hej! Sådan lyder min stemme."],
  ["fi", "Finnish · Suomi", "Hei! Tältä ääneni kuulostaa."],
  ["el", "Greek · Ελληνικά", "Γεια σας! Έτσι ακούγεται η φωνή μου."],
  ["cs", "Czech · Čeština", "Ahoj! Takhle zní můj hlas."],
  ["ro", "Romanian · Română", "Salut! Așa sună vocea mea."],
  ["hu", "Hungarian · Magyar", "Szia! Így szól a hangom."],
  ["bg", "Bulgarian · Български", "Здравейте! Така звучи гласът ми."],
  ["hr", "Croatian · Hrvatski", "Bok! Ovako zvuči moj glas."],
  ["sk", "Slovak · Slovenčina", "Ahoj! Takto znie môj hlas."],
  ["sl", "Slovenian · Slovenščina", "Živjo! Tako zveni moj glas."],
  ["et", "Estonian · Eesti", "Tere! Nii kõlab minu hääl."],
  ["lv", "Latvian · Latviešu", "Sveiki! Tā skan mana balss."],
  ["lt", "Lithuanian · Lietuvių", "Sveiki! Taip skamba mano balsas."],
];

export const LANGUAGES = [...INDIAN_LANGUAGES, ...OTHER_LANGUAGES];

/** Which one to offer first. Browsers reveal little, so the rule is cautious. */
export function recommended(): ModelId {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const phone = /iPhone|iPad|iPod|Android|Mobile/i.test(nav.userAgent) || (nav.maxTouchPoints > 1 && /Mac/.test(nav.userAgent));
  const small = (nav.deviceMemory ?? 8) < 8 || (nav.hardwareConcurrency ?? 4) < 8;
  return phone || small || nav.connection?.saveData ? "light" : "best";
}
