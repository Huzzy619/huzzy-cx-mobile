/**
 * Kora's written answer as plain speech (ASK-VOICE-33): no markdown marks,
 * links, citation numbers or table rows, which a voice would read out loud.
 */
export function speechText(text: string): string {
  return (
    text
      // Fenced code is never worth reading out.
      .replace(/```[\s\S]*?```/g, ' ')
      // Table rows and rules.
      .replace(/^\s*\|.*\|\s*$/gm, ' ')
      .replace(/^\s*[-*_]{3,}\s*$/gm, ' ')
      // Links keep their words; bare addresses go.
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/https?:\/\/\S+/g, ' ')
      // Citation marks: [1], [2, 3], 【4】.
      .replace(/\s*\[\d+(?:\s*,\s*\d+)*\]/g, '')
      .replace(/\s*【[^】]*】/g, '')
      // Headings, quotes and list markers.
      .replace(/^\s{0,3}#{1,6}\s+/gm, '')
      .replace(/^\s*>\s?/gm, '')
      .replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, '')
      // Emphasis and inline code marks.
      .replace(/(\*\*|__)(.*?)\1/g, '$2')
      .replace(/(\*|_)(\S(?:.*?\S)?)\1/g, '$2')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/\s*\n\s*/g, '. ')
      .replace(/\.\s*\./g, '.')
      .replace(/\s{2,}/g, ' ')
      .trim()
  );
}
