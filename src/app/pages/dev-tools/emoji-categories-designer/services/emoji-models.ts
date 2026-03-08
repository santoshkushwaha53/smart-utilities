export type EmojiCategoryKey =
  | "smileys"
  | "people-body"
  | "animals-nature"
  | "food-drink"
  | "travel-places"
  | "objects-office"
  | "symbols-ui"
  | "flags-countries"
  | "festivals"
  | "wishes"
  | "emotions"
  | "vehicles"
  | "body-parts"
  | "sports"
  | "cinema-actors"
  | "extras-1"
  | "extras-2";

export type EmojiItem = {
  id: string;
  emoji: string;
  name: string;
  category: EmojiCategoryKey;
  keywords: string[];
  group?: string;
  subgroup?: string;
  aliases?: string[];
  unicode?: string;
  version?: string;
};

export type EmojiPackItem = {
  emoji: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl" | "xxl";
  label?: string;
};

export type EmojiPack = {
  id: string;
  title: string;
  category: EmojiCategoryKey;
  subcategory?: string;
  description: string;
  keywords: string[];
  tags?: string[];
  tone?: "fun" | "festive" | "professional" | "cute" | "sporty" | "cinema" | "emotional";
  emojis: EmojiPackItem[];
  output: string;
};

export type SelectedEmoji = {
  id: string;
  emoji: string;
  size: "xs" | "sm" | "md" | "lg" | "xl" | "xxl";
  label?: string;
};

export type EmojiManifestItem = {
  key: EmojiCategoryKey;
  label: string;
  type: "emoji" | "pack";
  file: string;
  count: number;
};

export type EmojiSearchRecord = {
  id: string;
  type: "emoji" | "pack";
  emoji?: string;
  title: string;
  category: EmojiCategoryKey;
  variantType?: string;
  searchableText: string;
  output: string;
};