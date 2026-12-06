/**
 * Ported from huzzy-cx/src/lib/pii.ts @ 8429c77 (research/mobile/00-decisions.md §5).
 * Mobile owns this copy; diff against web during the quarterly SDK chore.
 */
export function maskCard(digits: string): string {
  const clean = digits.replace(/\D/g, '');
  return clean.length <= 4 ? clean : `•••• •••• •••• ${clean.slice(-4)}`;
}

export function maskPII(text: string): string {
  return text
    .replace(/\b(?:\d[ -]?){12,18}\d\b/g, (match) => maskCard(match))
    .replace(/\b\d{11}\b/g, (match) => `•••••••${match.slice(-4)}`)
    .replace(/\b(?:otp|passcode|pin|code)\b[\s:#]*(\d{4,6})\b/gi, (match, digits: string) =>
      match.replace(digits, '•'.repeat(digits.length)),
    )
    .replace(/\b(\d{4,6})\b[\s:]*\b(?:otp|passcode|pin|code)\b/gi, (match, digits: string) =>
      match.replace(digits, '•'.repeat(digits.length)),
    );
}
