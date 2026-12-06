// node --test scripts/check-enums.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { findRawEnums } from './check-enums.mjs';

const flagged = [
  ['bare child', `<Badge>{row.status}</Badge>`],
  ['followed by text', `<span>{transcript.status} · {size}</span>`],
  ['preceded by text', `<p>while this campaign is {campaign.status}.</p>`],
  ['nullish fallback', `<td>{row.status ?? "—"}</td>`],
  ['ternary', `<td>{ok ? row.status : ""}</td>`],
  ['template string', '<td>{`${row.status} now`}</td>'],
  ['trailing space expr', `<td>{row.status}{" "}</td>`],
  ['optional chain', `<td>{account?.pending_change.status}</td>`],
  ['multi-line jsx', `<Badge variant="outline">\n  {member.status}\n</Badge>`],
  ['channel', `<option>{channel.channel}</option>`],
];

const allowed = [
  ['humanize', `<td>{humanize(row.status)}</td>`],
  ['enumLabel', `<td>{enumLabel("delivery", row.preferred_delivery)}</td>`],
  ['label map', `<td>{CHANNEL_LABEL[row.channel] ?? humanize(row.channel)}</td>`],
  ['StatusBadge', `<StatusBadge status={row.status} />`],
  ['attribute', `<Badge data-state={row.status}>Active</Badge>`],
  ['comparison', `{row.status === "active" ? <A /> : null}`],
  ['allow comment', `<h3>{item.role /* check-enums: allow */}</h3>`],
  ['key prop', `<li key={row.status}>x</li>`],
  ['ternary condition', `<td>{row.code ? humanize(row.code) : humanize(row.status)}</td>`],
  ['generic return type body', `function f(form: F): Record<string, unknown> {\n  return { mode: form.mode };\n}`],
  ['arrow body', `const f = () => {\n  return row.status;\n};`],
];

for (const [name, source] of flagged) {
  test(`flags: ${name}`, () => assert.equal(findRawEnums(source).length, 1, source));
}
for (const [name, source] of allowed) {
  test(`allows: ${name}`, () => assert.equal(findRawEnums(source).length, 0, source));
}
