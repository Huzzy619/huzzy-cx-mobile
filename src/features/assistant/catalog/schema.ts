// Generated from huzzy-cx/src/features/assistant/catalog/schema.ts by
// huzzy-cx/scripts/export-assistant-catalog.mts. Do not edit.
// source-sha256: 285d58b0e6e0b21aef669cd1340408b9eb54a56a233ea89ad2a0326790a47dea
/**
 * The Ask Kora component catalog: names, descriptions and prop schemas.
 *
 * This file is the single source of truth (ASK-DEC-28). It imports nothing but
 * zod, so three consumers can read it:
 * - the web catalog (`web-catalog.tsx`) adds the React components;
 * - `scripts/export-assistant-catalog.mts` writes the A2UI 1.0 catalog JSON
 *   that the API validates server-built surfaces against, and copies this file
 *   into the mobile app, which adds its native components;
 * - the gallery fixtures are checked against these schemas.
 *
 * Keep it zod 3: the React Native SDK needs zod 3 schemas.
 */
import { z } from "zod";

export const KORA_CATALOG_ID = "https://kora.cx/a2ui/assistant/v1";

const trend = z.enum(["up", "down", "flat"]);

const metricCardProps = z.object({
  label: z.string().describe("What is measured, e.g. 'Answered calls'."),
  value: z.string().describe("The formatted value, e.g. '1,284' or '92%'."),
  delta: z
    .string()
    .optional()
    .describe("Change against the comparison period, e.g. '+4.1%'."),
  trend: trend.optional().describe("Direction of the change."),
  caption: z
    .string()
    .optional()
    .describe("The period and comparison, e.g. 'Today vs yesterday'."),
});

const chartPoint = z.object({
  x: z.string().describe("The label on the x axis, e.g. an ISO date or '09:00'."),
  y: z.number(),
});

const chartProps = z.object({
  title: z.string(),
  kind: z.enum(["line", "bar"]).describe("Line for a time series, bar for categories."),
  unit: z.string().optional().describe("Unit of the y values, e.g. 'calls' or '%'."),
  series: z
    .array(z.object({ name: z.string(), points: z.array(chartPoint) }))
    .min(1),
});

const tableColumn = z.object({
  key: z.string().describe("The key of the value in each row."),
  label: z.string(),
  align: z.enum(["start", "end"]).optional().describe("End for numbers."),
});

const dataTableProps = z.object({
  title: z.string().optional(),
  columns: z.array(tableColumn).min(1),
  rows: z
    .array(z.record(z.union([z.string(), z.number()])))
    .describe("One object per row, keyed by column key."),
});

const stackProps = z.object({
  gap: z.enum(["sm", "md", "lg"]).optional(),
});

/** Component definitions without the rendered component. */
export const koraComponentSchemas = {
  Stack: {
    description:
      "A vertical stack of other components. Put their ids in children.",
    props: stackProps,
    slots: { children: "multiple" },
  },
  MetricCard: {
    description:
      "One headline number with its label, its change and the period it covers.",
    props: metricCardProps,
  },
  Chart: {
    description:
      "A line chart of a time series or a bar chart of categories. Every chart also has a table view for screen readers.",
    props: chartProps,
  },
  DataTable: {
    description: "A table of rows with labelled columns.",
    props: dataTableProps,
  },
} as const;

export type KoraComponentName = keyof typeof koraComponentSchemas;
export type MetricCardProps = z.infer<typeof metricCardProps>;
export type ChartProps = z.infer<typeof chartProps>;
export type DataTableProps = z.infer<typeof dataTableProps>;
export type StackProps = z.infer<typeof stackProps>;
