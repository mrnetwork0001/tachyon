// Reference fix (verification only — never shown to lanes).
export interface Task {
  id: string;
  deps: string[];
  priority: number;
  run: () => Promise<void> | void;
}

export type TaskStatus = "ok" | "failed" | "cancelled";

export class CycleError extends Error {
  readonly cycle: string[];
  constructor(cycle: string[]) {
    super("dependency cycle detected: " + cycle.join(" -> "));
    this.name = "CycleError";
    this.cycle = cycle;
  }
}

function byPriority(a: Task, b: Task): number {
  return b.priority - a.priority || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function topoOrder(tasks: Task[]): string[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const children = new Map<string, string[]>();
  const indegree = new Map<string, number>();
  for (const task of tasks) {
    indegree.set(task.id, task.deps.length);
    for (const dep of task.deps) {
      if (!byId.has(dep)) throw new Error("unknown dependency " + dep + " of " + task.id);
      children.set(dep, [...(children.get(dep) ?? []), task.id]);
    }
  }

  const ready = tasks.filter((t) => t.deps.length === 0);
  const order: string[] = [];
  while (ready.length > 0) {
    ready.sort(byPriority);
    const task = ready.shift()!;
    order.push(task.id);
    for (const childId of children.get(task.id) ?? []) {
      const remaining = indegree.get(childId)! - 1;
      indegree.set(childId, remaining);
      if (remaining === 0) ready.push(byId.get(childId)!);
    }
  }
  if (order.length !== tasks.length) {
    const scheduled = new Set(order);
    throw new CycleError(tasks.filter((t) => !scheduled.has(t.id)).map((t) => t.id));
  }
  return order;
}

export async function runAll(tasks: Task[]): Promise<Record<string, TaskStatus>> {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const status: Record<string, TaskStatus> = {};
  for (const id of topoOrder(tasks)) {
    const task = byId.get(id)!;
    if (task.deps.some((dep) => status[dep] !== "ok")) {
      status[id] = "cancelled";
      continue;
    }
    try {
      await task.run();
      status[id] = "ok";
    } catch {
      status[id] = "failed";
    }
  }
  return status;
}
