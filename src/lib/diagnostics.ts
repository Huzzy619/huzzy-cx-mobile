import { scrubText } from '@/lib/telemetry/scrub';

/**
 * Settings → About → "Export diagnostics" (MOB-QA-43). Support gets what they need to help,
 * and nothing about customers: lines are scrubbed on the way in and the user's email is never added.
 */

const MAX_LINES = 200;
const lines: string[] = [];

/** Remember one short event for diagnostics ("realtime: live"). Keeps the last 200. */
export function noteDiagnostic(line: string, now: Date = new Date()) {
  lines.push(`${now.toISOString()} ${scrubText(line)}`);
  if (lines.length > MAX_LINES) lines.splice(0, lines.length - MAX_LINES);
}

export function recentDiagnostics(): string[] {
  return [...lines];
}

export function clearDiagnostics() {
  lines.length = 0;
}

export type DiagnosticsInfo = {
  appVersion: string;
  build: string;
  environment: string;
  runtime: string;
  os: string;
  device: string;
  apiHost: string;
  connection: string;
  permissions: Record<string, string>;
};

/** One plain-text report for the share sheet. */
export function diagnosticsReport(info: DiagnosticsInfo, log: string[], now: Date = new Date()): string {
  const permissions = Object.entries(info.permissions)
    .map(([name, state]) => `  ${name}: ${state}`)
    .join('\n');
  return [
    'Kora diagnostics',
    `Created: ${now.toISOString()}`,
    `App: ${info.appVersion} (${info.build}) · ${info.environment}`,
    `Runtime: ${info.runtime}`,
    `Device: ${info.device} · ${info.os}`,
    `API: ${info.apiHost}`,
    `Live connection: ${info.connection}`,
    'Permissions:',
    permissions || '  (none checked)',
    `Recent events (${log.length}):`,
    ...log.map((line) => `  ${line}`),
  ].join('\n');
}
