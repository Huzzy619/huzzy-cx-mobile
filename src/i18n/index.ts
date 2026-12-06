import { en, type MessageKey } from '@/i18n/en';

const dictionary: Record<MessageKey, string> = en;

/** `t('common.updated', { ago: '2m ago' })`. Missing variables render as empty strings. */
export function t(key: MessageKey, vars: Record<string, string | number> = {}): string {
  const template = dictionary[key] ?? key;
  return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(vars[name] ?? ''));
}

export type { MessageKey };
