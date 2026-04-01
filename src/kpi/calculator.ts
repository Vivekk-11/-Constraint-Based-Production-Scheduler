import type {
  Assignment,
  ChangeoverFn,
  KPIs,
  Product,
  Resource,
} from "../models/types.js";

export function computeKPIs(
  assignments: Assignment[],
  products: Product[],
  resources: Resource[],
  changeover: ChangeoverFn,
): KPIs {
  // Tardiness
  const productCompletion = new Map<string, number>();
  for (const a of assignments) {
    const current = productCompletion.get(a.productId) ?? 0;
    if (a.end > current) {
      productCompletion.set(a.productId, a.end);
    }
  }

  let tardinessMinutes = 0;
  for (const p of products) {
    const completion = productCompletion.get(p.id);
    if (completion !== undefined && completion > p.dueMinute) {
      tardinessMinutes += completion - p.dueMinute;
    }
  }

  // Changeovers
  const byResource = new Map<string, Assignment[]>();
  for (const a of assignments) {
    if (!byResource.has(a.resourceId)) {
      byResource.set(a.resourceId, []);
    }
    byResource.get(a.resourceId)?.push(a);
  }

  const familyOf = new Map<string, string>();
  for (const p of products) {
    familyOf.set(p.id, p.family);
  }

  let changeoverCount = 0;
  let changeoverMinutes = 0;

  for (const [, resAssignments] of byResource) {
    const sorted = [...resAssignments].sort((a, b) => a.start - b.start);
    for (let i = 1; i < sorted.length; i++) {
      const prevFamily = familyOf.get(sorted[i - 1].productId) ?? "";
      const currFamily = familyOf.get(sorted[i].productId) ?? "";
      const co = changeover(prevFamily, currFamily);
      if (co > 0) {
        changeoverCount++;
        changeoverMinutes += co;
      }
    }
  }

  // Makespan
  let minStart = Infinity;
  let maxEnd = -Infinity;
  for (const a of assignments) {
    if (a.start < minStart) minStart = a.start;
    if (a.end > maxEnd) maxEnd = a.end;
  }
  const makespanMinutes = assignments.length > 0 ? maxEnd - minStart : 0;

  // Utilization
  const utilizationPct: Record<string, number> = {};

  for (const r of resources) {
    const totalCalendar = r.calendar.reduce(
      (sum, w) => sum + (w.end - w.start),
      0,
    );

    const resAssignments = byResource.get(r.id) ?? [];
    const totalProcessing = resAssignments.reduce(
      (sum, a) => sum + (a.end - a.start),
      0,
    );

    utilizationPct[r.id] =
      totalCalendar > 0
        ? Math.round((totalProcessing / totalCalendar) * 100)
        : 0;
  }

  return {
    tardinessMinutes,
    changeoverCount,
    changeoverMinutes,
    makespanMinutes,
    utilizationPct,
  };
}
