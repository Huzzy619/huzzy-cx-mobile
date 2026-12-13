/** A code name in plain words: "getTransaction" / "customer_asks_for_human" -> "Get transaction" / "Customer asks for human". */
export function plainWords(name: string): string {
  const spaced = name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
