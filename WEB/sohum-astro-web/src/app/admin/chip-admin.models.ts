// src/app/admin/chip-admin.models.ts
export interface Chip {
  chip_id?: number;
  chip_code: string;
  title: string;
  subtitle?: string;
  icon?: string;
  base_points_cost: number;
  is_premium_only: boolean;
  is_active: boolean;
  priority: number;
   modules?: string[];
}

export interface ChipQuestion {
  question_id?: number;
  chip_id?: number;
  question_text: string;
  points_cost?: number | null;
  ai_prompt_key?: string | null;
  sort_order?: number;
  is_default?: boolean;
  is_active?: boolean;
    module?: string;
}
