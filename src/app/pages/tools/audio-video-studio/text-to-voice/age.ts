/**
 * Age is an effect on the finished voice, not a different model.
 * "rate" moves pitch and tone together; "pace" keeps the talking speed natural for that age.
 */
export const AGES = [
  { id: "child", name: "Child", rate: 1.25, pace: 1, shake: 0 },
  { id: "young", name: "Young", rate: 1.1, pace: 1.05, shake: 0 },
  { id: "adult", name: "Adult", rate: 1, pace: 1, shake: 0 },
  { id: "senior", name: "50+", rate: 0.93, pace: 0.95, shake: 0 },
  { id: "old", name: "Very old", rate: 0.9, pace: 0.82, shake: 0.035 },
];

export const ageOf = (id: string) => AGES.find((a) => a.id === id) ?? AGES[2];

/** speed to ask the model for, so that the result still talks at the chosen pace */
export const modelSpeed = (speed: number, id: string) => (speed * ageOf(id).pace) / ageOf(id).rate;

export function applyAge(samples: Float32Array, sampleRate: number, id: string): Float32Array {
  const { rate, shake } = ageOf(id);
  if (rate === 1 && !shake) return samples;
  const read = (at: number) => {
    const i = Math.min(samples.length - 1, Math.max(0, at));
    const a = Math.floor(i);
    return samples[a] + ((samples[a + 1] ?? samples[a]) - samples[a]) * (i - a);
  };
  const wobble = (2 * Math.PI * 5.5) / sampleRate; // a slight tremble, 5.5 times a second
  return Float32Array.from({ length: Math.floor(samples.length / rate) }, (_, n) =>
    read((n + (shake / wobble) * Math.sin(wobble * n)) * rate));
}
