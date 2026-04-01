# Harmony Constraint-Based Production Scheduler

A small API service that returns a feasible production schedule under constraints and reports KPIs.

## How to run

```bash
pnpm install
pnpm dev
```

The server starts on port 3000. Send a POST request:

```bash
curl -X POST http://localhost:3000/schedule \
  -H "Content-Type: application/json" \
  -d @sample.json
```

## How to run tests

```bash
pnpm test
```

## Approach

Greedy heuristic (no solver dependency):

1. Sort products by priority based on the objective mode (e.g. earliest due date first for min_tardiness)
2. For each product, walk its route in order
3. For each operation, try every capable resource and pick the one offering the earliest feasible start
4. Commit the assignment, move to the next operation

Tradeoff: a solver like OR-Tools/CP-SAT would find globally optimal solutions, but the greedy approach is fast, deterministic, has zero external dependencies, and the code is easy to reason about and extend.

## Assumptions / Tradeoffs

- The greedy heuristic may not find the globally optimal schedule, but satisfies all hard constraints
- Deterministic output: same input always produces the same schedule (resources sorted by ID for tie-breaking)
- Three heuristic priority strategies for different optimization goals (not true optimal solvers).

### Limitations of the greedy approach

- No backtracking: once an operation is placed, it's never reconsidered
- Sensitive to product ordering: different priority orders can produce very different schedules
- Finds a local optimum, not necessarily the global optimum
- A CP-SAT solver would handle these but adds dependency complexity and debugging difficulty

## Design Note

### Request flow

```
POST /schedule
  → Client adapter (parse + validate raw JSON → canonical model)
  → Solver (greedy heuristic on canonical model → assignments)
  → KPI calculator (assignments → metrics)
  → Formatter (canonical assignments → API response JSON)
```

### Canonical internal model

The scheduler operates on `ScheduleInput`, all times as integers (minutes from horizon start), typed interfaces for Resource, Product, Operation. No ISO strings, no client-specific field names. Defined in `src/models/types.ts`.

### Adding a second client input format

Create a new file in `src/adapters/` that validates the new JSON shape and maps it to the same `ScheduleInput`. Register it in `server.ts` with a route param or header to select the adapter. The scheduler and KPI calculator are untouched.

### Adding a new objective

Write a sort function in `src/scheduler/objectives.ts` and add one line to the registry. The solver and everything downstream are untouched.

### Adding a new constraint (e.g. maintenance window)

Modify the resource calendar in the adapter (split windows around maintenance periods) or add a check in the solver's `findEarliestStart` function. Add a corresponding check in the validator.
