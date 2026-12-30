/** "[pause 1]" or "pause 1" inside the text means one second of silence. */
const PAUSE = /[[(]\s*pause\s*:?\s*(\d+(?:\.\d+)?)\s*(?:s|secs?|seconds?)?\s*[\])]|(?<![\p{L}\p{N}])pause\s*:?\s*(\d+(?:\.\d+)?)(?![\p{L}\p{N}])/giu;
const LONGEST = 10;

export type Part = { text: string } | { seconds: number };

/** the words without the pause marks */
export const spokenText = (text: string) => text.replace(PAUSE, " ").trim();

/** words and silences in the order they were written */
export function parts(text: string): Part[] {
  const out: Part[] = [];
  let from = 0;
  const words = (to: number) => {
    const t = text.slice(from, to).trim();
    // a comma or full stop left behind by a pause mark is not worth speaking
    if (/[\p{L}\p{N}]/u.test(t)) out.push({ text: t.replace(/^[.,;:!?।\s]+/u, "") });
  };
  for (const m of text.matchAll(PAUSE)) {
    words(m.index!);
    out.push({ seconds: Math.min(LONGEST, Number(m[1] ?? m[2])) });
    from = m.index! + m[0].length;
  }
  words(text.length);
  return out;
}
