/** Plain words: "O'Connell" becomes "oconnell", "J.P. Morgan" becomes "jp
 *  morgan" and "&" becomes "and", so people don't have to type it exactly. */
const plain = (text: string) =>
  text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’.]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim()

/** The items whose text has every word typed, in any order. The start of a
 *  word is enough. If no word starts that way, any part of one counts. */
export function search<T>(items: T[], typed: string, textOf: (item: T) => string): T[] {
  const words = plain(typed).split(' ').filter(Boolean)
  if (!words.length) return items
  const texts = items.map(item => ` ${plain(textOf(item))}`)
  const matches = (before: string) => items.filter((_, i) => words.every(w => texts[i].includes(before + w)))
  const starts = matches(' ')
  return starts.length ? starts : matches('')
}
