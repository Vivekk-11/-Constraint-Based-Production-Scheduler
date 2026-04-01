import Fastify from "fastify";
import { ZodError } from "zod";

import { parseClientA } from "./adapters/parser.js";
import { computeKPIs } from "./kpi/calculator.js";
import { formatErrorResponse, formatResponse } from "./routes/formatter.js";
import { generateTextGantt } from "./routes/visualize.js";
import { solve } from "./scheduler/solver.js";

const app = Fastify({ logger: true });

app.get("/health", async () => {
  return { status: "ok" };
});

app.post("/schedule", async (request, reply) => {
  try {
    // 1. Parse + validate raw JSON to canonical model
    const input = parseClientA(request.body);

    // 2. Run the scheduler
    const result = solve(input);

    // 3. If infeasible, return error
    if (!result.feasible) {
      return reply.status(422).send(formatErrorResponse(result.reasons));
    }

    // 4. Compute KPIs from assignments
    const kpis = computeKPIs(
      result.assignments,
      input.products,
      input.resources,
      input.changeover,
    );

    // 5. Format and return
    const formatted = formatResponse(result.assignments, kpis, input.horizon);
    console.log("\n" + generateTextGantt(formatted) + "\n");

    return formatted;
  } catch (err) {
    if (err instanceof ZodError) {
      return reply.status(400).send({
        error: "validation_error",
        details: err.issues.map((e) => ({
          path: e.path.join("."),
          message: e.message,
        })),
      });
    }

    const message =
      err instanceof Error ? err.message : "Internal server error";
    return reply.status(500).send({ error: message });
  }
});

const start = async () => {
  const port = parseInt(process.env.PORT ?? "3000", 10);
  await app.listen({ port, host: "0.0.0.0" });
};

start();

export default app;
