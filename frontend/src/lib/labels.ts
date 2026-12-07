import type { Category, Pattern } from '@stylesage/shared';

export const CATEGORY_LABEL: Record<Category, string> = {
  top: 'Top',
  bottom: 'Bottom',
  dress: 'Dress / one-piece',
  outerwear: 'Outerwear',
  shoes: 'Shoes',
  accessory: 'Accessory',
};

export const PATTERN_LABEL: Record<Pattern, string> = {
  solid: 'Solid',
  striped: 'Striped',
  checked: 'Checked',
  printed: 'Printed',
  floral: 'Floral',
  graphic: 'Graphic',
  embroidered: 'Embroidered',
  other: 'Other',
};

export const WARMTH_LABEL = ['', 'Very light', 'Light', 'All-season', 'Warm', 'Heavy'] as const;

export function formatMoney(amount: number, currency: string): string {
  return `${currency}${amount.toLocaleString(undefined, { maximumFractionDigits: amount < 100 ? 2 : 0 })}`;
}
