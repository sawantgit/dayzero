"use client";
import type { Task } from "@/lib/services/journeys";
import { ApiError, api, useAction, useFeedback } from "../feedback";

/** Changes a task's status, and asks first when the task still waits on unfinished work. */
export function useTaskStatus() {
  const { run, busy } = useAction();
  const { confirm } = useFeedback();
  const setStatus = (t: Pick<Task, "id" | "title">, status: Task["status"], extra: object = {}) =>
    run(async () => {
      const body = { ...extra, status };
      try { await api("PATCH", `tasks/${t.id}`, body); } catch (e) {
        if (!(e instanceof ApiError) || e.code !== "dependencies_incomplete") throw e;
        const open = (e.details as { incomplete_dependencies: { title: string }[] }).incomplete_dependencies.map((d) => `“${d.title}”`).join(", ");
        if (await confirm({ title: "Complete this out of order?", body: `“${t.title}” depends on ${open}, which ${open.includes("”, “") ? "are" : "is"} not finished.`, action: "Complete anyway" })) await api("PATCH", `tasks/${t.id}?confirm=1`, body);
        else throw new ApiError("cancelled", "Task left as it was.");
      }
    });
  return { setStatus, run, busy };
}
