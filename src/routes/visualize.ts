import type { APIResponse } from "./formatter.js";

export function generateTextGantt(schedule: APIResponse): string {
  const { assignments } = schedule;

  // Group assignments by resource, sorted by start time
  const byResource = new Map<string, typeof assignments>();
  for (const a of assignments) {
    if (!byResource.has(a.resource)) byResource.set(a.resource, []);
    byResource.get(a.resource)?.push(a);
  }

  // Find longest resource name for padding
  const maxNameLen = Math.max(...[...byResource.keys()].map((r) => r.length));

  const lines: string[] = ["=== Schedule Visualization (text) ==="];

  for (const [resource, resAssignments] of byResource) {
    const sorted = [...resAssignments].sort(
      (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime(),
    );

    const blocks = sorted.map((a) => {
      const start = a.start.split("T")[1].slice(0, 5);
      const end = a.end.split("T")[1].slice(0, 5);
      return `[${start}-${end}] ${a.product}#${a.step_index}/${a.capability}`;
    });

    const padded = resource.padEnd(maxNameLen);
    lines.push(`${padded} | ${blocks.join("  ->  ")}`);
  }

  return lines.join("\n");
}
