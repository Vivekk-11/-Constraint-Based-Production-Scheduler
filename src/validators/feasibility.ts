import type {
  Assignment,
  ChangeoverFn,
  Horizon,
  Product,
  Resource,
} from "../models/types.js";

export interface ValidationError {
  constraint: string;
  detail: string;
}

export function validateSchedule(
  assignments: Assignment[],
  products: Product[],
  resources: Resource[],
  changeover: ChangeoverFn,
  horizon: Horizon,
): ValidationError[] {
  const errors: ValidationError[] = [];

  const resourceMap = new Map(resources.map((r) => [r.id, r]));
  const familyOf = new Map(products.map((p) => [p.id, p.family]));

  // Eligibility
  for (const a of assignments) {
    const resource = resourceMap.get(a.resourceId);
    if (!resource) {
      errors.push({
        constraint: "eligibility",
        detail: `Unknown resource "${a.resourceId}"`,
      });
      continue;
    }
    if (!resource.capabilities.includes(a.capability)) {
      errors.push({
        constraint: "eligibility",
        detail: `"${a.resourceId}" lacks capability "${a.capability}" (${a.productId} step ${a.stepIndex})`,
      });
    }
  }

  // No overlap
  const byResource = new Map<string, Assignment[]>();
  for (const a of assignments) {
    if (!byResource.has(a.resourceId)) byResource.set(a.resourceId, []);
    byResource.get(a.resourceId)?.push(a);
  }

  for (const [resId, resAssignments] of byResource) {
    const sorted = [...resAssignments].sort((a, b) => a.start - b.start);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].start < sorted[i - 1].end) {
        errors.push({
          constraint: "no_overlap",
          detail: `"${resId}": ${sorted[i - 1].productId} [${sorted[i - 1].start},${sorted[i - 1].end}) overlaps ${sorted[i].productId} [${sorted[i].start},${sorted[i].end})`,
        });
      }
    }
  }

  // Precedence
  const byProduct = new Map<string, Assignment[]>();
  for (const a of assignments) {
    if (!byProduct.has(a.productId)) byProduct.set(a.productId, []);
    byProduct.get(a.productId)?.push(a);
  }

  for (const [prodId, prodAssignments] of byProduct) {
    const sorted = [...prodAssignments].sort(
      (a, b) => a.stepIndex - b.stepIndex,
    );
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].start < sorted[i - 1].end) {
        errors.push({
          constraint: "precedence",
          detail: `"${prodId}": step ${sorted[i].stepIndex} starts at ${sorted[i].start} before step ${sorted[i - 1].stepIndex} ends at ${sorted[i - 1].end}`,
        });
      }
    }
  }

  // Calendar
  for (const a of assignments) {
    const resource = resourceMap.get(a.resourceId);
    if (!resource) continue;

    const fits = resource.calendar.some(
      (w) => a.start >= w.start && a.end <= w.end,
    );
    if (!fits) {
      errors.push({
        constraint: "calendar",
        detail: `${a.productId} step ${a.stepIndex} on "${a.resourceId}" [${a.start},${a.end}) doesn't fit any calendar window`,
      });
    }
  }

  // Horizon
  for (const a of assignments) {
    if (a.start < 0 || a.end > horizon.lengthMinutes) {
      errors.push({
        constraint: "horizon",
        detail: `${a.productId} step ${a.stepIndex} [${a.start},${a.end}) outside horizon [0,${horizon.lengthMinutes})`,
      });
    }
  }

  // Changeovers
  for (const [resId, resAssignments] of byResource) {
    const sorted = [...resAssignments].sort((a, b) => a.start - b.start);
    for (let i = 1; i < sorted.length; i++) {
      const prevFamily = familyOf.get(sorted[i - 1].productId) ?? "";
      const currFamily = familyOf.get(sorted[i].productId) ?? "";
      const required = changeover(prevFamily, currFamily);
      const gap = sorted[i].start - sorted[i - 1].end;
      if (gap < required) {
        errors.push({
          constraint: "changeover",
          detail: `"${resId}": need ${required}min changeover between ${sorted[i - 1].productId} (${prevFamily}) and ${sorted[i].productId} (${currFamily}), got ${gap}min`,
        });
      }
    }
  }

  return errors;
}
