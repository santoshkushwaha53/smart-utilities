export type ZodiacKey =
  | 'aries' | 'taurus' | 'gemini' | 'cancer' | 'leo' | 'virgo'
  | 'libra' | 'scorpio' | 'sagittarius' | 'capricorn' | 'aquarius' | 'pisces';

export interface ZodiacSign {
  key: ZodiacKey;
  name: string;
  emoji: string;               // quick fallback, use your PNG/SVG if available
  start: { month: number; day: number };
  end:   { month: number; day: number };
  rangeText: string;           // for display
  iconPath?: string;           // assets/icons/zodiac/<key>.png (optional)
}

export const ZODIAC: ZodiacSign[] = [
  { key: 'aries', name: 'Aries', emoji: '♈', start:{month:3, day:21}, end:{month:4, day:19}, rangeText: 'Mar 21 – Apr 19' },
  { key: 'taurus', name: 'Taurus', emoji: '♉', start:{month:4, day:20}, end:{month:5, day:20}, rangeText: 'Apr 20 – May 20' },
  { key: 'gemini', name: 'Gemini', emoji: '♊', start:{month:5, day:21}, end:{month:6, day:20}, rangeText: 'May 21 – Jun 20' },
  { key: 'cancer', name: 'Cancer', emoji: '♋', start:{month:6, day:21}, end:{month:7, day:22}, rangeText: 'Jun 21 – Jul 22' },
  { key: 'leo', name: 'Leo', emoji: '♌', start:{month:7, day:23}, end:{month:8, day:22}, rangeText: 'Jul 23 – Aug 22' },
  { key: 'virgo', name: 'Virgo', emoji: '♍', start:{month:8, day:23}, end:{month:9, day:22}, rangeText: 'Aug 23 – Sep 22' },
  { key: 'libra', name: 'Libra', emoji: '♎', start:{month:9, day:23}, end:{month:10, day:22}, rangeText: 'Sep 23 – Oct 22' },
  { key: 'scorpio', name: 'Scorpio', emoji: '♏', start:{month:10, day:23}, end:{month:11, day:21}, rangeText: 'Oct 23 – Nov 21' },
  { key: 'sagittarius', name: 'Sagittarius', emoji: '♐', start:{month:11, day:22}, end:{month:12, day:21}, rangeText: 'Nov 22 – Dec 21' },
  { key: 'capricorn', name: 'Capricorn', emoji: '♑', start:{month:12, day:22}, end:{month:1, day:19}, rangeText: 'Dec 22 – Jan 19' },
  { key: 'aquarius', name: 'Aquarius', emoji: '♒', start:{month:1, day:20}, end:{month:2, day:18}, rangeText: 'Jan 20 – Feb 18' },
  { key: 'pisces', name: 'Pisces', emoji: '♓', start:{month:2, day:19}, end:{month:3, day:20}, rangeText: 'Feb 19 – Mar 20' },
];
