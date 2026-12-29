import type { Instrumentation } from "next";
/** Page failures. API and Claude failures are recorded where they are caught. */
export const onRequestError: Instrumentation.onRequestError = async (_error, _request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { recordProblem } = await import("./lib/problems");
  await recordProblem(`Page ${context.routePath}`);
};
