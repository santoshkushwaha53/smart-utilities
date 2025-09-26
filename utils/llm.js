// utils/llm.js
import OpenAI from 'openai';

export async function writePredictionFromRaw({
  period = 'daily', lang = 'en', tone = 'concise', rawJson, model = 'gpt-4o-mini'
}) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('OPENAI_API_KEY is not set on the server');
  const openai = new OpenAI({ apiKey });

  const system = `You are an expert astrologer. Convert raw data into a ${tone} ${period} message in ${lang}. Avoid jargon.`;
  const user   = `RAW_JSON:\n${JSON.stringify(rawJson)}`;

  const r = await openai.responses.create({
    model,
    input: [{ role:'system', content: system }, { role:'user', content: user }]
  });

  return { text: r.output_text, usage: r.usage || {}, model: r.model, provider: 'openai' };
}

export default { writePredictionFromRaw };
