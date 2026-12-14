// Generated from huzzy-cx/src/features/assistant/catalog/schema.ts by
// huzzy-cx/scripts/export-assistant-catalog.mts. Do not edit.
// source-sha256: 7f8f57c3a91555b06aab83c69f9371516ca17d27d2c2cc67a439cd6921e71a06
/**
 * The Ask Kora component catalog: names, descriptions and prop schemas.
 *
 * This file is the single source of truth (ASK-DEC-27). It imports nothing but
 * zod, so three consumers can read it:
 * - the web catalog (`web-catalog.tsx`) adds the React components;
 * - `scripts/export-assistant-catalog.mts` writes the A2UI 1.0 catalog JSON
 *   that the API validates server-built surfaces against, and copies this file
 *   into the mobile app, which adds its native components;
 * - the gallery fixtures are checked against these schemas.
 *
 * Changes inside v1 are additive only: new components and new optional props
 * (ASK-UI-40). Keep it zod 3: the React Native SDK needs zod 3 schemas.
 */
import { z } from "zod";

export const KORA_CATALOG_ID = "https://kora.cx/a2ui/assistant/v1";

const trend = z.enum(["up", "down", "flat"]);

/** The tool call a figure came from; opens "How I got this" (ASK-UI-05). */
const source = z.string().optional().describe("Tool call id of the data.");

/** Records a row or card can open, the same set as the open_record tool. */
export const recordTypes = [
  "interaction",
  "customer",
  "agent",
  "queue",
  "campaign",
  "voice_agent",
] as const;
const recordType = z.enum(recordTypes);

const metricCardProps = z.object({
  label: z.string().describe("What is measured, e.g. 'Answered calls'."),
  value: z.string().describe("The formatted value, e.g. '1,284' or '92%'."),
  delta: z
    .string()
    .optional()
    .describe("Change against the comparison period, e.g. '+4.1%'."),
  trend: trend.optional().describe("Direction of the change."),
  good: z
    .boolean()
    .optional()
    .describe("Whether the change is good news; colours the change."),
  caption: z
    .string()
    .optional()
    .describe("The period and comparison, e.g. 'Today vs yesterday'."),
  source,
});

const statRowProps = z.object({
  items: z.array(metricCardProps.omit({ source: true })).min(1).max(4),
  source,
});

const chartPoint = z.object({
  x: z.string().describe("The label on the x axis, e.g. an ISO date or '09:00'."),
  y: z.number().nullable().describe("Null when there is no value."),
});

const chartProps = z.object({
  title: z.string(),
  kind: z
    .enum(["line", "bar", "stacked"])
    .describe("Line for a time series, bar for categories, stacked for parts of a whole."),
  unit: z.string().optional().describe("Unit of the y values, e.g. 'calls' or '%'."),
  series: z
    .array(z.object({ name: z.string(), points: z.array(chartPoint) }))
    .min(1),
  source,
});

const tableColumn = z.object({
  key: z.string().describe("The key of the value in each row."),
  label: z.string(),
  align: z.enum(["start", "end"]).optional().describe("End for numbers."),
});

const rowLink = z.object({
  type: recordType,
  key: z.string().describe("The row key that holds the record id."),
});

const dataTableProps = z.object({
  title: z.string().optional(),
  columns: z.array(tableColumn).min(1),
  rows: z
    .array(z.record(z.union([z.string(), z.number(), z.null()])))
    .max(50)
    .describe("One object per row, keyed by column key."),
  rowLink: rowLink.optional(),
  totalCount: z.number().optional().describe("All matching rows, when more than shown."),
  source,
});

const stackProps = z.object({
  gap: z.enum(["sm", "md", "lg"]).optional(),
});

const markdownProps = z.object({
  text: z.string().describe("Paragraphs, **bold** and '- ' bullets; no HTML."),
});

const calloutProps = z.object({
  tone: z.enum(["info", "warning", "limit"]),
  text: z.string(),
});

const interactionCardProps = z.object({
  interactionId: z.string(),
  customer: z.string().nullable().optional(),
  channel: z.string(),
  direction: z.string().optional(),
  status: z.string(),
  queue: z.string().nullable().optional(),
  startedAt: z.string().describe("ISO date and time."),
  disposition: z.string().nullable().optional(),
  summary: z.string().optional(),
});

const interactionListProps = z.object({
  title: z.string().optional(),
  items: z.array(interactionCardProps).max(5),
  totalCount: z.number().optional(),
  view: z
    .enum(["all", "escalated"])
    .optional()
    .describe("The Conversations view that shows them all."),
  source,
});

const liveSignal = z.object({
  key: z.string().describe("e.g. asks_for_person, sentiment, long_wait."),
  reason: z.string().describe("Why it needs attention, e.g. 'Customer asked for a person'."),
});

/** A conversation going on now; the card follows it while it is shown (ASK-UI-30). */
const liveCallCardProps = z.object({
  interactionId: z.string(),
  customer: z.string().nullable().optional(),
  channel: z.string(),
  queue: z.string().nullable().optional(),
  status: z.string(),
  handledBy: z.enum(["ai", "person", "waiting"]),
  agentName: z.string().nullable().optional(),
  startedAt: z.string().nullable().optional().describe("ISO date and time."),
  lines: z
    .array(z.object({ speaker: z.string().optional(), text: z.string() }))
    .max(4)
    .optional()
    .describe("The latest lines, newest last."),
  summary: z.array(z.string()).max(3).optional().describe("The rolling summary."),
  sentiment: z.enum(["positive", "neutral", "negative"]).optional(),
  trend: z.enum(["improving", "steady", "worsening"]).optional(),
  signals: z.array(liveSignal).max(5).optional(),
  asOf: z.string().optional().describe("When the data was read, ISO."),
  source,
});

const transcriptExcerptProps = z.object({
  interactionId: z.string(),
  customer: z.string().nullable().optional(),
  channel: z.string(),
  startedAt: z.string().optional().describe("ISO date and time."),
  lines: z
    .array(z.object({ speaker: z.string().optional(), text: z.string() }))
    .min(1)
    .max(8),
  highlight: z.number().int().optional().describe("Index of the line that matched."),
  startSeconds: z
    .number()
    .nullable()
    .optional()
    .describe("Seconds into the call where the excerpt starts, for play from here."),
  citation: z.number().int().optional().describe("The [n] the answer cites it as."),
  source,
});

const agentCardProps = z.object({
  agentId: z.string(),
  name: z.string(),
  team: z.string().nullable().optional(),
  status: z.string().optional(),
  languages: z.array(z.string()).optional(),
  source,
});

const queueStatusProps = z.object({
  queueId: z.string(),
  name: z.string(),
  contactCentre: z.string().nullable().optional(),
  routing: z.string().optional(),
  maxWaitSeconds: z.number().nullable().optional(),
  overflow: z.string().nullable().optional(),
  active: z.boolean().optional(),
  waiting: z.number().optional(),
  longestWaitSeconds: z.number().optional(),
  slaPct: z.number().optional(),
  agentsAvailable: z.number().optional(),
  abandonedToday: z.number().optional(),
  live: z
    .boolean()
    .optional()
    .describe("Live figures: the card keeps them current while it is shown."),
  source,
});

const billingSummaryProps = z.object({
  balance: z.string(),
  burnPerDay: z.string().optional(),
  runOutDate: z.string().optional().describe("ISO date."),
  topUsers: z.array(z.object({ label: z.string(), value: z.string() })).max(5).optional(),
  source,
});

const choiceChipsProps = z.object({
  question: z.string().optional(),
  options: z
    .array(z.object({ label: z.string(), value: z.string() }))
    .min(2)
    .max(6),
  multi: z.boolean().optional(),
});

const confirmCardProps = z.object({
  question: z.string(),
  confirmLabel: z.string().optional(),
  danger: z.boolean().optional(),
});

/** Component definitions without the rendered component. Descriptions are
 * read by the model, so all of them together stay under 400 tokens. */
export const koraComponentSchemas = {
  Stack: {
    description: "A vertical stack of other components. Put their ids in children.",
    props: stackProps,
    slots: { children: "multiple" },
  },
  MetricCard: {
    description: "One headline number with its change and period.",
    props: metricCardProps,
  },
  StatRow: {
    description: "Two to four headline numbers side by side.",
    props: statRowProps,
  },
  Chart: {
    description: "Line chart over time, or bar chart of categories; always has a table view.",
    props: chartProps,
  },
  DataTable: {
    description: "Up to 50 rows with labelled columns; rows can open records.",
    props: dataTableProps,
  },
  Markdown: {
    description: "Formatted text inside a surface.",
    props: markdownProps,
  },
  Callout: {
    description: "A short note: information, a warning or a limit of what Kora can see.",
    props: calloutProps,
  },
  InteractionCard: {
    description: "One conversation that opens in replay.",
    props: interactionCardProps,
  },
  InteractionList: {
    description: "Up to five conversations, with a link to all of them.",
    props: interactionListProps,
  },
  TranscriptExcerpt: {
    description: "A few lines of what was said, cited as [n]; plays from that moment.",
    props: transcriptExcerptProps,
  },
  AgentCard: {
    description: "One person with team and status.",
    props: agentCardProps,
  },
  LiveCallCard: {
    description: "A conversation going on now, kept current while shown.",
    props: liveCallCardProps,
  },
  QueueStatus: {
    description: "One queue's set-up and health.",
    props: queueStatusProps,
  },
  BillingSummary: {
    description: "Wallet balance and spend.",
    props: billingSummaryProps,
  },
  ChoiceChips: {
    description: "Options for the user to pick from (through the choose tool).",
    props: choiceChipsProps,
  },
  ConfirmCard: {
    description: "A yes or no question (through the confirm tool).",
    props: confirmCardProps,
  },
} as const;

export type KoraComponentName = keyof typeof koraComponentSchemas;
export type RecordType = z.infer<typeof recordType>;
export type MetricCardProps = z.infer<typeof metricCardProps>;
export type StatRowProps = z.infer<typeof statRowProps>;
export type ChartProps = z.infer<typeof chartProps>;
export type DataTableProps = z.infer<typeof dataTableProps>;
export type StackProps = z.infer<typeof stackProps>;
export type MarkdownProps = z.infer<typeof markdownProps>;
export type CalloutProps = z.infer<typeof calloutProps>;
export type InteractionCardProps = z.infer<typeof interactionCardProps>;
export type InteractionListProps = z.infer<typeof interactionListProps>;
export type TranscriptExcerptProps = z.infer<typeof transcriptExcerptProps>;
export type AgentCardProps = z.infer<typeof agentCardProps>;
export type LiveCallCardProps = z.infer<typeof liveCallCardProps>;
export type QueueStatusProps = z.infer<typeof queueStatusProps>;
export type BillingSummaryProps = z.infer<typeof billingSummaryProps>;
export type ChoiceChipsProps = z.infer<typeof choiceChipsProps>;
export type ConfirmCardProps = z.infer<typeof confirmCardProps>;
