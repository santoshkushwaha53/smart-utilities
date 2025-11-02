import OpenAI from 'openai';
import crypto from 'node:crypto';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const TONE_BY_EXPERT = { sohum: 'mystical', oracle: 'balanced', maya: 'practical' };
const SYSTEM_BY_TONE = {
  mystical: `You are "Sohum", a compassionate Vedic guide. Give 3–5 insights + a next-step ritual. Use simple language and clean HTML.`,
  balanced: `You are "Oracle", a calm Yin–Yang mentor. Give 3–5 insights + one affirmation. Clean HTML.`,
  practical:`You are "Maya", a pragmatic Western astrologer. Give 3–5 practical actions with timelines. Clean HTML.`
};

function buildProfile(u = {}) {
  const p = [];
  if (u.name) p.push(`Name: ${u.name}`);
  if (u.dob)  p.push(`DOB: ${u.dob}`);
  p.push(`Time of birth: ${u.tob || 'unknown'}`);
  if (u.location) p.push(`Birthplace: ${u.location}`);
  if (u.tz) p.push(`TZ: ${u.tz}`);
  if (Number.isFinite(u.lat) && Number.isFinite(u.lon)) p.push(`Coords: ${u.lat},${u.lon}`);
  return p.join(' • ');
}

function buildUserPrompt({ user, question }) {
  return [
    `User profile → ${buildProfile(user)}`,
    ``,
    `Question → ${question}`,
    ``,
    `Output rules:`,
    `- Short paragraphs + bullets.`,
    `- If birth time unknown, note timing may be approximate.`,
    `- Return clean HTML only (no inline styles).`,
    `- Sections: <div class="msg-meta">Reading your stars…</div> then bullet insights.`,
  ].join('\n');
}

/** ✅ Named export expected by your controller */
export async function doAstroChat({ expertId, question, user, tone }) {
  const resolvedTone = SYSTEM_BY_TONE[tone] ? tone : (TONE_BY_EXPERT[expertId] || 'balanced');

  const resp = await openai.chat.completions.create({
    model: process.env.ASTROCHAT_MODEL || 'gpt-4o-mini',
    temperature: 0.8,
    max_tokens: Number(process.env.ASTROCHAT_MAX_TOKENS || 900),
    messages: [
      { role: 'system', content: SYSTEM_BY_TONE[resolvedTone] },
      { role: 'user',   content: buildUserPrompt({ user, question }) }
    ]
  });

  const choice = resp.choices?.[0];
  const answerHtml = (choice?.message?.content || '').trim();

  return {
    messageId: crypto.randomUUID(),
    expertId,
    answerHtml,
    usage: {
      prompt: resp.usage?.prompt_tokens ?? 0,
      completion: resp.usage?.completion_tokens ?? 0,
      total: resp.usage?.total_tokens ?? 0
    },
    finishReason: choice?.finish_reason || 'stop'
  };
}
