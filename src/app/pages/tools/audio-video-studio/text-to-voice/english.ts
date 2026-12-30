/** English words inside Indian text. The small Indian voices cannot read them, so an English voice does. */
const ENGLISH = /([A-Za-z]+(?:[\s'’&.\-]+[A-Za-z]+)*)/;

export const hasEnglish = (text: string) => ENGLISH.test(text);

/** the text cut where the language changes, in the order written */
export function byLanguage(text: string): { text: string; english: boolean }[] {
  return text.split(ENGLISH)
    .map((t, i) => ({ text: t.trim(), english: i % 2 === 1 }))
    .filter((run) => /[\p{L}\p{N}]/u.test(run.text));
}

/** cut the silence at both ends, so joined words do not sound apart */
export function trimQuiet(samples: Float32Array, sampleRate: number): Float32Array {
  const loud = (x: number) => Math.abs(x) > 0.01;
  const first = samples.findIndex(loud);
  if (first < 0) return samples;
  let last = samples.length - 1;
  while (!loud(samples[last])) last--;
  const margin = Math.floor(sampleRate * 0.02);
  return samples.subarray(Math.max(0, first - margin), Math.min(samples.length, last + margin));
}
