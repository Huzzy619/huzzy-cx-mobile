/**
 * The box a user draws round part of a screen (AK19, ASK-VOICE-65, -66). Rows and cards register themselves
 * as records or chart panels (`@/ui/koraMarks`); everything the box touches goes to the server as ids and
 * keys, and the server re-checks access and looks up the real data.
 */
import type { MeasuredMark } from '@/ui/koraMarks';

import type { Box } from './frameMath';

export const MAX_RECORDS = 8;
export const MAX_PANELS = 5;

export type AreaRecord = { type: string; id: string };
export type AreaPanel = { key: string; series?: string; bucket?: string };
export type Area = { records: AreaRecord[]; panels: AreaPanel[] };

/** "interaction:3f2a…" → `{ type, id }`; anything else is not a record. */
export function parseRecord(value: string | null | undefined): AreaRecord | null {
  if (!value) return null;
  const at = value.indexOf(':');
  if (at <= 0 || at === value.length - 1) return null;
  const type = value.slice(0, at).trim();
  const id = value.slice(at + 1).trim();
  return /^[a-z_]{1,40}$/.test(type) && id.length <= 64 ? { type, id } : null;
}

function touches(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** What the box covers, top to bottom, each record or panel once. */
export function selectInBox(marked: MeasuredMark[], box: Box): Area {
  const hits = marked.filter((item) => touches(item.box, box)).sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
  const records: AreaRecord[] = [];
  const panels: AreaPanel[] = [];
  for (const hit of hits) {
    const record = parseRecord(hit.record);
    if (record && !records.some((r) => r.type === record.type && r.id === record.id)) records.push(record);
    if (hit.panel && !panels.some((p) => p.key === hit.panel)) {
      panels.push({
        key: hit.panel,
        ...(hit.series ? { series: hit.series } : {}),
        ...(hit.bucket ? { bucket: hit.bucket } : {}),
      });
    }
  }
  return { records: records.slice(0, MAX_RECORDS), panels: panels.slice(0, MAX_PANELS) };
}

export function isEmptyArea(area: Area | null | undefined): boolean {
  return !area || (area.records.length === 0 && area.panels.length === 0);
}

/** The chip's words: what the box holds. */
export function areaLabel(area: Area, hasPicture: boolean): string {
  const parts: string[] = [];
  if (area.records.length) parts.push(`${area.records.length} ${area.records.length === 1 ? 'record' : 'records'}`);
  if (area.panels.length) parts.push(`${area.panels.length} ${area.panels.length === 1 ? 'chart' : 'charts'}`);
  if (hasPicture) parts.push('picture');
  return `Selected area · ${parts.join(', ') || 'nothing marked'}`;
}
