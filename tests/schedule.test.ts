import { describe, expect, it } from "vitest";

import { computeKPIs } from "../src/kpi/calculator.js";
import type { ScheduleInput } from "../src/models/types.js";
import { solve } from "../src/scheduler/solver.js";
import { validateSchedule } from "../src/validators/feasibility.js";

// Shared fixture: sample input from problem statement, it's just that it's already normalize, not a json!!!

const sampleInput: ScheduleInput = {
  horizon: {
    absoluteStart: "2025-11-03T08:00:00",
    lengthMinutes: 480,
  },
  resources: [
    {
      id: "Fill-1",
      capabilities: ["fill"],
      calendar: [
        { start: 0, end: 240 },
        { start: 270, end: 480 },
      ],
    },
    {
      id: "Fill-2",
      capabilities: ["fill"],
      calendar: [{ start: 0, end: 480 }],
    },
    {
      id: "Label-1",
      capabilities: ["label"],
      calendar: [{ start: 0, end: 480 }],
    },
    {
      id: "Pack-1",
      capabilities: ["pack"],
      calendar: [{ start: 0, end: 480 }],
    },
  ],
  products: [
    {
      id: "P-100",
      family: "standard",
      dueMinute: 270,
      route: [
        { stepIndex: 0, capability: "fill", durationMinutes: 30 },
        { stepIndex: 1, capability: "label", durationMinutes: 20 },
        { stepIndex: 2, capability: "pack", durationMinutes: 15 },
      ],
    },
    {
      id: "P-101",
      family: "premium",
      dueMinute: 420,
      route: [
        { stepIndex: 0, capability: "fill", durationMinutes: 35 },
        { stepIndex: 1, capability: "label", durationMinutes: 25 },
        { stepIndex: 2, capability: "pack", durationMinutes: 15 },
      ],
    },
    {
      id: "P-102",
      family: "standard",
      dueMinute: 330,
      route: [
        { stepIndex: 0, capability: "fill", durationMinutes: 25 },
        { stepIndex: 1, capability: "label", durationMinutes: 20 },
      ],
    },
    {
      id: "P-103",
      family: "premium",
      dueMinute: 360,
      route: [
        { stepIndex: 0, capability: "fill", durationMinutes: 30 },
        { stepIndex: 1, capability: "label", durationMinutes: 20 },
        { stepIndex: 2, capability: "pack", durationMinutes: 15 },
      ],
    },
  ],
  changeover: (from, to) => (from !== to ? 20 : 0),
  settings: {
    timeLimitSeconds: 30,
    objectiveMode: "min_tardiness",
  },
};

describe("schedule invariants", () => {
  it("should produce a schedule with no constraint violations", () => {
    const result = solve(sampleInput);

    expect(result.feasible).toBe(true);
    if (!result.feasible) return;

    const errors = validateSchedule(
      result.assignments,
      sampleInput.products,
      sampleInput.resources,
      sampleInput.changeover,
      sampleInput.horizon,
    );

    expect(errors).toEqual([]);
  });
});

describe("KPI calculation", () => {
  it("should compute correct KPIs for sample input", () => {
    const result = solve(sampleInput);

    expect(result.feasible).toBe(true);
    if (!result.feasible) {
      expect.fail("Expected feasible schedule but got infeasible");
    }

    const kpis = computeKPIs(
      result.assignments,
      sampleInput.products,
      sampleInput.resources,
      sampleInput.changeover,
    );

    // All products finish before their due dates
    expect(kpis.tardinessMinutes).toBe(0);

    // 4 family switches across all resources
    expect(kpis.changeoverCount).toBe(4);
    expect(kpis.changeoverMinutes).toBe(80);

    // Makespan: 8:00 to 10:30 = 150 minutes
    expect(kpis.makespanMinutes).toBe(150);

    // Every resource should have a utilization value
    expect(kpis.utilizationPct).toHaveProperty("Fill-1");
    expect(kpis.utilizationPct).toHaveProperty("Fill-2");
    expect(kpis.utilizationPct).toHaveProperty("Label-1");
    expect(kpis.utilizationPct).toHaveProperty("Pack-1");

    // All utilization values should be between 0 and 100
    for (const pct of Object.values(kpis.utilizationPct)) {
      expect(pct).toBeGreaterThanOrEqual(0);
      expect(pct).toBeLessThanOrEqual(100);
    }
  });
});

// This one detects infeasibility, one product needs fill then label, but the only resource is a Fill machine. No label machine exists. 
describe("infeasible detection", () => {
  it("should return infeasible when a required capability has no resource", () => {
    const infeasibleInput: ScheduleInput = {
      horizon: {
        absoluteStart: "2025-11-03T08:00:00",
        lengthMinutes: 480,
      },
      resources: [
        {
          id: "Fill-1",
          capabilities: ["fill"],
          calendar: [{ start: 0, end: 480 }],
        },
      ],
      products: [
        {
          id: "P-200",
          family: "standard",
          dueMinute: 300,
          route: [
            { stepIndex: 0, capability: "fill", durationMinutes: 30 },
            { stepIndex: 1, capability: "label", durationMinutes: 20 },
          ],
        },
      ],
      changeover: () => 0,
      settings: {
        timeLimitSeconds: 30,
        objectiveMode: "min_tardiness",
      },
    };

    const result = solve(infeasibleInput);

    expect(result.feasible).toBe(false);
    if (result.feasible) {
      expect.fail("Expected infeasible but got a schedule");
    }

    expect(result.reasons.length).toBeGreaterThan(0);
    expect(result.reasons.some((r) => r.includes("label"))).toBe(true);
  });
});
