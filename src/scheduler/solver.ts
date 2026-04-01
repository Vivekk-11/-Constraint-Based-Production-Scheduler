import type {
  Assignment,
  ChangeoverFn,
  Resource,
  ScheduleInput,
  SchedulerOutput,
  TimeWindow,
} from "../models/types.js";
import { prioritize } from "./objectives.js";

interface ResourceState {
  resource: Resource;
  committed: TimeWindow[];
  lastFamily: string | null;
}

function findEarliestStart(
  state: ResourceState,
  duration: number,
  family: string,
  earliestStart: number,
  changeover: ChangeoverFn,
  horizonLength: number,
): number | null {
  const changeoverTime =
    state.lastFamily !== null ? changeover(state.lastFamily, family) : 0;

  const latestCommittedEnd =
    state.committed.length > 0
      ? state.committed[state.committed.length - 1].end
      : 0;

  for (const window of state.resource.calendar) {
    const candidateStart = Math.max(
      window.start,
      earliestStart,
      latestCommittedEnd + changeoverTime,
    );

    if (candidateStart + duration > window.end) {
      continue;
    }

    if (candidateStart + duration > horizonLength) {
      continue;
    }

    return candidateStart;
  }

  return null;
}

export function solve(input: ScheduleInput): SchedulerOutput {
  const { horizon, resources, products, changeover, settings } = input;

  const prioritized = prioritize(settings.objectiveMode, products);

  const resourceStates = new Map<string, ResourceState>();
  for (const r of resources) {
    resourceStates.set(r.id, {
      resource: r,
      committed: [],
      lastFamily: null,
    });
  }

  const capabilityToResources = new Map<string, Resource[]>();
  for (const r of resources) {
    for (const cap of r.capabilities) {
      if (!capabilityToResources.has(cap)) {
        capabilityToResources.set(cap, []);
      }
      capabilityToResources.get(cap)?.push(r);
    }
  }

  const reasons: string[] = [];
  const requiredCaps = new Set<string>();
  for (const p of products) {
    for (const op of p.route) {
      requiredCaps.add(op.capability);
    }
  }
  for (const cap of requiredCaps) {
    if (!capabilityToResources.has(cap)) {
      reasons.push(`No resource with capability "${cap}" exists`);
    }
  }
  if (reasons.length > 0) {
    return { feasible: false, reasons };
  }

  const assignments: Assignment[] = [];

  for (const product of prioritized) {
    let precedenceEnd = 0;

    for (const op of product.route) {
      const capable = capabilityToResources.get(op.capability);
      if (!capable || capable.length === 0) {
        reasons.push(
          `Product ${product.id} step ${op.stepIndex}: no resource with capability "${op.capability}"`,
        );
        break;
      }

      const sorted = [...capable].sort((a, b) => a.id.localeCompare(b.id));

      let bestStart: number | null = null;
      let bestResourceId: string | null = null;

      for (const r of sorted) {
        const state = resourceStates.get(r.id);
        if (!state) continue;

        const start = findEarliestStart(
          state,
          op.durationMinutes,
          product.family,
          precedenceEnd,
          changeover,
          horizon.lengthMinutes,
        );

        if (start !== null && (bestStart === null || start < bestStart)) {
          bestStart = start;
          bestResourceId = r.id;
        }
      }

      if (bestStart === null || bestResourceId === null) {
        reasons.push(
          `Product ${product.id} step ${op.stepIndex} ("${op.capability}"): ` +
            `cannot fit ${op.durationMinutes}min operation in any available window ` +
            `(earliest precedence: minute ${precedenceEnd})`,
        );
        break;
      }

      const end = bestStart + op.durationMinutes;
      const state = resourceStates.get(bestResourceId);
      if (!state) continue;

      state.committed.push({ start: bestStart, end });
      state.lastFamily = product.family;

      assignments.push({
        productId: product.id,
        stepIndex: op.stepIndex,
        capability: op.capability,
        resourceId: bestResourceId,
        start: bestStart,
        end,
      });

      precedenceEnd = end;
    }
  }

  if (reasons.length > 0) {
    return { feasible: false, reasons };
  }

  return { feasible: true, assignments };
}
