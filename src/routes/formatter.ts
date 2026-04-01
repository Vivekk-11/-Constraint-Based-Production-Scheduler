import type { Assignment, Horizon, KPIs } from "../models/types.js";

export interface APIAssignment {
  product: string;
  step_index: number;
  capability: string;
  resource: string;
  start: string;
  end: string;
}

export interface APIResponse {
  assignments: APIAssignment[];
  kpis: {
    tardiness_minutes: number;
    changeover_count: number;
    changeover_minutes: number;
    makespan_minutes: number;
    utilization_pct: Record<string, number>;
  };
}

export interface APIErrorResponse {
  error: "infeasible";
  why: string[];
}

function minutesToISO(minutes: number, horizonStart: string): string {
  const base = new Date(`${horizonStart}Z`).getTime();
  const date = new Date(base + minutes * 60_000);
  return date.toISOString().replace("Z", "").replace(".000", "");
}

// Formatters

export function formatResponse(
  assignments: Assignment[],
  kpis: KPIs,
  horizon: Horizon,
): APIResponse {
  const apiAssignments: APIAssignment[] = assignments.map((a) => ({
    product: a.productId,
    step_index: a.stepIndex + 1, // 0-based internal and 1-based output
    capability: a.capability,
    resource: a.resourceId,
    start: minutesToISO(a.start, horizon.absoluteStart),
    end: minutesToISO(a.end, horizon.absoluteStart),
  }));

  apiAssignments.sort((a, b) => {
    if (a.product !== b.product) return a.product.localeCompare(b.product);
    return a.step_index - b.step_index;
  });

  return {
    assignments: apiAssignments,
    kpis: {
      tardiness_minutes: kpis.tardinessMinutes,
      changeover_count: kpis.changeoverCount,
      changeover_minutes: kpis.changeoverMinutes,
      makespan_minutes: kpis.makespanMinutes,
      utilization_pct: kpis.utilizationPct,
    },
  };
}

export function formatErrorResponse(reasons: string[]): APIErrorResponse {
  return {
    error: "infeasible",
    why: reasons,
  };
}
