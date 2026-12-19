export const TAG_COLOR_PRESETS = [
  "#DBEAFE",
  "#D1FAE5",
  "#FEF3C7",
  "#FFE4E6",
  "#EDE9FE",
  "#FFEDD5",
  "#CFFAFE",
  "#FCE7F3",
  "#E0E7FF",
  "#CCFBF1",
  "#ECFCCB",
  "#F1F5F9",
] as const
const hexColor = /^#[0-9a-f]{6}$/i

/** Stable across sessions and languages; invalid historical colors use the fallback. */
export function getTagColor(name: string, explicitColor?: string | null) {
  let hash = 0
  for (const char of name.normalize("NFC").trim().toLowerCase()) {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 4_294_967_296
  }
  const backgroundColor =
    explicitColor && hexColor.test(explicitColor)
      ? explicitColor
      : TAG_COLOR_PRESETS[hash % TAG_COLOR_PRESETS.length]
  const rgb = [1, 3, 5].map((offset) => {
    const value =
      Number.parseInt(backgroundColor.slice(offset, offset + 2), 16) / 255
    return value <= 0.040_45 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  const luminance = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
  return { backgroundColor, color: luminance > 0.179 ? "#000000" : "#FFFFFF" }
}
