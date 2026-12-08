/** Strip leading decorative symbols (legacy emoji/glyph icons) from a navigation label. */
export function navigationLabel(label: string) {
  return label.replace(/^[^\p{L}\p{N}]+/u, '')
}
