export interface TimeWindow {
  start: number;
  end: number;
}

export interface Horizon {
  absoluteStart: string;
  lengthMinutes: number;
}

export interface Resource {
  id: string;
  capabilities: string[];
  calendar: TimeWindow[];
}

export interface Operation {
  stepIndex: number;
  capability: string;
  durationMinutes: number;
}

export interface Product {
  id: string;
  family: string;
  dueMinute: number;
  route: Operation[];
}

export type ChangeoverFn = (fromFamily: string, toFamily: string) => number;

export type ObjectiveMode =
  | "min_tardiness"
  | "min_makespan"
  | "max_utilization";

export interface SchedulerSettings {
  timeLimitSeconds: number;
  objectiveMode: ObjectiveMode;
}

export interface ScheduleInput {
  horizon: Horizon;
  resources: Resource[];
  products: Product[];
  changeover: ChangeoverFn;
  settings: SchedulerSettings;
}

export interface Assignment {
  productId: string;
  stepIndex: number;
  capability: string;
  resourceId: string;
  start: number;
  end: number;
}

export interface ScheduleResult {
  feasible: true;
  assignments: Assignment[];
}

export interface InfeasibleResult {
  feasible: false;
  reasons: string[];
}

export type SchedulerOutput = ScheduleResult | InfeasibleResult;

export interface KPIs {
  tardinessMinutes: number;
  changeoverCount: number;
  changeoverMinutes: number;
  makespanMinutes: number;
  utilizationPct: Record<string, number>;
}
