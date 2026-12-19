// Emoji shown next to a dish, grouped by its catalog category.
const EMOJI: Record<string, string> = {
  Cơm: '🍚',
  Bún: '🍜',
  Mì: '🍝',
  Phở: '🍲',
  'Bánh mì': '🥖',
  'Đồ uống': '🧋',
}

export const dishEmoji = (category: string) => EMOJI[category] ?? '🍽️'
