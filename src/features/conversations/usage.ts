/**
 * "Models used": the `session_usage` a call recorded, as readable rows instead of raw JSON.
 * Same meaning as web's huzzy-cx/src/components/interactions/usage-summary.tsx.
 */

export type ModelRole = 'llm' | 'tts' | 'stt' | 'other';

export type ModelUsageRow = {
  role: ModelRole;
  model: string;
  provider: string;
  /** Token and audio counts in words, or '' when the provider reported none. */
  detail: string;
};

export const MODEL_ROLE_LABEL: Record<ModelRole, string> = {
  llm: 'Language model',
  tts: 'Voice',
  stt: 'Transcription',
  other: 'Model',
};

type RawUsage = Record<string, unknown>;

const PROVIDER_NAME: Record<string, string> = {
  'api.openai.com': 'OpenAI',
  'api.anthropic.com': 'Anthropic',
  'generativelanguage.googleapis.com': 'Google',
};

// Used when a row has no `type`: speech providers are known by name.
const LISTENS = new Set(['deepgram', 'assemblyai', 'speechmatics', 'gladia']);
const SPEAKS = new Set(['cartesia', 'elevenlabs', 'rime', 'playht', 'inworld', 'hume']);

const TYPE_PREFIX_ROLE: [string, ModelRole][] = [
  ['llm', 'llm'],
  ['tts', 'tts'],
  ['stt', 'stt'],
];

function roleOf(row: RawUsage): ModelRole {
  const type = String(row.type ?? '');
  const byType = TYPE_PREFIX_ROLE.find(([prefix]) => type.startsWith(prefix));
  if (byType) return byType[1];
  const provider = String(row.provider ?? '').toLowerCase();
  if (LISTENS.has(provider)) return 'stt';
  if (SPEAKS.has(provider)) return 'tts';
  return provider ? 'llm' : 'other';
}

function count(row: RawUsage, key: string): number {
  const value = row[key];
  return typeof value === 'number' ? value : 0;
}

function countsInWords(row: RawUsage): string {
  const parts: string[] = [];
  const input = count(row, 'input_tokens');
  const output = count(row, 'output_tokens');
  if (input || output) parts.push(`${input.toLocaleString()} in · ${output.toLocaleString()} out tokens`);
  const characters = count(row, 'characters_count');
  if (characters) parts.push(`${characters.toLocaleString()} characters`);
  const audio = count(row, 'audio_duration');
  if (audio) parts.push(`${Math.round(audio)}s audio`);
  return parts.join(' · ');
}

function providerName(raw: unknown): string {
  const provider = String(raw ?? '');
  return PROVIDER_NAME[provider] ?? provider;
}

/** One row per model, in the order the call reported them; [] when it recorded no usage. */
export function modelUsageRows(usage: Record<string, unknown> | null | undefined): ModelUsageRow[] {
  const rows = Array.isArray(usage?.model_usage) ? (usage.model_usage as RawUsage[]) : [];
  return rows.map((row) => ({
    role: roleOf(row),
    model: String(row.model ?? 'unknown'),
    provider: providerName(row.provider),
    detail: countsInWords(row),
  }));
}
