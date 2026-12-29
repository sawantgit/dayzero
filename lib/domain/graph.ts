export type Edge = { task_id: string; depends_on_id: string };
export type TaskState = "blocked" | "ready" | "in_progress" | "completed";
export type StoredStatus = "todo" | "in_progress" | "completed";

export function dependencyMap(edges: Edge[]) {
  const m = new Map<string, string[]>();
  for (const e of edges) m.set(e.task_id, [...(m.get(e.task_id) ?? []), e.depends_on_id]);
  return m;
}

/** Returns the loop that adding `next` as taskId's prerequisites would create, or null. */
export function findCycle(edges: Edge[], taskId: string, next: string[]): string[] | null {
  const deps = dependencyMap(edges.filter((e) => e.task_id !== taskId));
  deps.set(taskId, next);
  const seen = new Set<string>();
  const stack: { id: string; path: string[] }[] = next.map((id) => ({ id, path: [taskId, id] }));
  while (stack.length) {
    const { id, path } = stack.pop()!;
    if (id === taskId) return path;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const d of deps.get(id) ?? []) stack.push({ id: d, path: [...path, d] });
  }
  return null;
}

export function taskState(status: StoredStatus, dependencyStatuses: StoredStatus[]): TaskState {
  if (status !== "todo") return status;
  return dependencyStatuses.every((s) => s === "completed") ? "ready" : "blocked";
}

/** Longest-path column for each task: prerequisites always sit to the left. */
export function layers(ids: string[], edges: Edge[]) {
  const deps = dependencyMap(edges);
  const depth = new Map<string, number>();
  const visit = (id: string): number => {
    const known = depth.get(id);
    if (known !== undefined) return known;
    depth.set(id, 0);
    const d = Math.max(-1, ...(deps.get(id) ?? []).map(visit)) + 1;
    depth.set(id, d);
    return d;
  };
  ids.forEach(visit);
  return depth;
}
