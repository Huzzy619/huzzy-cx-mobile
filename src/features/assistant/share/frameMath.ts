/**
 * The sums behind a shared picture (AK19, ASK-VOICE-62, -67). Same rules as the web app: at most 1024 pixels
 * on the long side, 500 KB, two to a message.
 */

export const MAX_SIDE = 1024;
export const MAX_BYTES = 500 * 1024;
/** JPEG qualities to try, best first, until the picture fits. */
export const QUALITY_STEPS = [0.8, 0.65, 0.5, 0.35, 0.25] as const;

export type Size = { width: number; height: number };
export type Point = { x: number; y: number };
export type Box = { x: number; y: number; width: number; height: number };

/** The width to resize to, or null when the picture is already small enough. */
export function resizeTo(size: Size, max = MAX_SIDE): { width?: number; height?: number } | null {
  const long = Math.max(size.width, size.height);
  if (long <= max) return null;
  return size.width >= size.height ? { width: max } : { height: max };
}

/** The box a drag made, whichever way it went, kept inside the window. */
export function boxFromDrag(from: Point, to: Point, window: Size): Box {
  const clamp = (value: number, limit: number) => Math.min(Math.max(value, 0), limit);
  const left = clamp(Math.min(from.x, to.x), window.width);
  const top = clamp(Math.min(from.y, to.y), window.height);
  const right = clamp(Math.max(from.x, to.x), window.width);
  const bottom = clamp(Math.max(from.y, to.y), window.height);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** A drag too small to mean anything is a tap, not a box. */
export const MIN_BOX = 16;
export function isUsableBox(box: Box): boolean {
  return box.width >= MIN_BOX && box.height >= MIN_BOX;
}

export function base64Bytes(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

export function fitsLimit(base64: string): boolean {
  return base64Bytes(base64) <= MAX_BYTES;
}

/** A shared picture as the message carries it. */
export type Frame = { mimeType: string; value: string };

/** What an image becomes once it has been seen: the same marker the server keeps. */
export const IMAGE_MARKER = '[image shared]';

/** The content of a message that carries pictures, in the AG-UI shape. */
export function messageContent(text: string, frames: Frame[]) {
  if (frames.length === 0) return text;
  return [
    { type: 'text' as const, text },
    ...frames.map((frame) => ({
      type: 'image' as const,
      source: { type: 'data' as const, value: frame.value, mimeType: frame.mimeType },
    })),
  ];
}

type Part = { type: string; text?: string };

/**
 * The conversation without any picture in it. A picture is seen once, on the turn it was shared, so earlier
 * messages go back as the marker and a long conversation doesn't resend them (ASK-VOICE-61).
 */
export function withoutPictures<M extends { role: string; content?: unknown }>(messages: M[]): M[] {
  return messages.map((message) => {
    if (message.role !== 'user' || !Array.isArray(message.content)) return message;
    const text = (message.content as Part[])
      .map((part) => (part.type === 'text' ? (part.text ?? '') : IMAGE_MARKER))
      .filter(Boolean)
      .join('\n');
    return { ...message, content: text };
  });
}
