// models/tarot.ts
export type TarotCard = {
  key: string;
  title: string;
  arcana: 'Major' | 'Minor';
  suit?: 'Wands'|'Cups'|'Swords'|'Pentacles';
  img: string;       // URL or filename (we’ll prefix base path)
  glyph?: string;
  upright: string;
  reversed: string;
};

export type ApiTarotCard = Omit<TarotCard, 'img'> & { img: string }; // filename or url
