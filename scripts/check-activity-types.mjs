#!/usr/bin/env node
/**
 * The Live Activity types must be identical in the app module and the widget extension (M12):
 * ActivityKit matches them by name, so a field changed on one side only breaks Live Activities.
 * They must also carry the field names the API sends (apps/notifications/services/live_activity.py).
 */
import { readFileSync } from 'node:fs';

const APP = 'modules/kora-widgets/ios/KoraActivityAttributes.swift';
const WIDGET = 'targets/widgets/KoraActivityAttributes.swift';
const SERVER_FIELDS = [
  'waiting',
  'oldestWaitSeconds',
  'targetWaitSeconds',
  'serviceLevel',
  'breaching',
  'activityId',
  'queueName',
];

const app = readFileSync(APP, 'utf8');
const widget = readFileSync(WIDGET, 'utf8');
const problems = [];
if (app !== widget) problems.push(`${APP} and ${WIDGET} differ: copy one over the other.`);
for (const field of SERVER_FIELDS) {
  if (!widget.includes(`var ${field}:`)) problems.push(`${WIDGET} lacks "${field}", which the server sends.`);
}
if (problems.length) {
  console.error(`check-activity-types:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log('check-activity-types: ok');
