import { z } from "zod";

import type {
  ChangeoverFn,
  Horizon,
  ObjectiveMode,
  Operation,
  Product,
  Resource,
  ScheduleInput,
  TimeWindow,
} from "../models/types.js";

const isoDatetime = z
  .string()
  .refine((s) => !Number.isNaN(new Date(s).getTime()), {
    message: "Invalid ISO datetime",
  });

const clientASchema = z.object({
  horizon: z.object({
    start: isoDatetime,
    end: isoDatetime,
  }),

  resources: z.array(
    z.object({
      id: z.string(),
      capabilities: z.array(z.string()),
      calendar: z.array(z.tuple([isoDatetime, isoDatetime])),
    }),
  ),

  changeover_matrix_minutes: z.object({
    values: z.record(z.string(), z.number().nonnegative()),
  }),

  products: z.array(
    z.object({
      id: z.string(),
      family: z.string(),
      due: isoDatetime,
      route: z.array(
        z.object({
          capability: z.string(),
          duration_minutes: z.number().positive(),
        }),
      ),
    }),
  ),

  settings: z.object({
    time_limit_seconds: z.number().positive(),
    objective_mode: z.enum([
      "min_tardiness",
      "min_makespan",
      "max_utilization",
    ]),
  }),
});

function isoToMinutes(iso: string, horizonStart: Date): number {
  const raw = iso + "Z";
  console.log("Parsing:", raw);
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid ISO string: "${iso}"`);
  }
  return Math.round((d.getTime() - horizonStart.getTime()) / 60_000);
}

export function parseClientA(body: unknown): ScheduleInput {
  const raw = clientASchema.parse(body);
  const hStart = new Date(`${raw.horizon.start}Z`);

  const horizon: Horizon = {
    absoluteStart: raw.horizon.start,
    lengthMinutes: isoToMinutes(raw.horizon.end, hStart),
  };

  const resources: Resource[] = raw.resources.map((r) => ({
    id: r.id,
    capabilities: r.capabilities,
    calendar: r.calendar.map(
      ([s, e]): TimeWindow => ({
        start: isoToMinutes(s, hStart),
        end: isoToMinutes(e, hStart),
      }),
    ),
  }));

  const products: Product[] = raw.products.map((p) => ({
    id: p.id,
    family: p.family,
    dueMinute: isoToMinutes(p.due, hStart),
    route: p.route.map(
      (op, i): Operation => ({
        stepIndex: i,
        capability: op.capability,
        durationMinutes: op.duration_minutes,
      }),
    ),
  }));

  const changeover = buildChangeoverFn(raw.changeover_matrix_minutes.values);

  return {
    horizon,
    resources,
    products,
    changeover,
    settings: {
      timeLimitSeconds: raw.settings.time_limit_seconds,
      objectiveMode: raw.settings.objective_mode as ObjectiveMode,
    },
  };
}

function buildChangeoverFn(matrix: Record<string, number>): ChangeoverFn {
  return (from: string, to: string): number => {
    const key = `${from}->${to}`;
    return matrix[key] ?? 0;
  };
}
