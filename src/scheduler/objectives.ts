import type { Product } from "../models/types.js";

// Min Tardiness
// Schedule earliest due date first. If you do the most urgent
// jobs first, you minimize how late things get overall.

function minTardiness(products: Product[]): Product[] {
  return [...products].sort((a, b) => a.dueMinute - b.dueMinute);
}

// Min Makespan
// Schedule longest total processing time first. Big jobs first
// tends to balance load across resources and reduce overall span.

function minMakespan(products: Product[]): Product[] {
  return [...products].sort((a, b) => {
    const totalA = a.route.reduce((s, op) => s + op.durationMinutes, 0);
    const totalB = b.route.reduce((s, op) => s + op.durationMinutes, 0);
    return totalB - totalA;
  });
}

// Max Utilization
// Jobs with the tightest window get scheduled first,
// packing resources more tightly and reducing idle gaps.

function maxUtilization(products: Product[]): Product[] {
  return [...products].sort((a, b) => {
    const totalA = a.route.reduce((s, op) => s + op.durationMinutes, 0);
    const totalB = b.route.reduce((s, op) => s + op.durationMinutes, 0);
    return a.dueMinute - totalA - (b.dueMinute - totalB);
  });
}

const registry: Record<string, (products: Product[]) => Product[]> = {
  min_tardiness: minTardiness,
  min_makespan: minMakespan,
  max_utilization: maxUtilization,
};

export function prioritize(mode: string, products: Product[]): Product[] {
  const fn = registry[mode];
  if (!fn) {
    throw new Error(
      `Unknown objective mode: "${mode}". Available: ${Object.keys(registry).join(", ")}`,
    );
  }
  return fn(products);
}
