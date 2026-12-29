"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { WorkspaceIndex } from "@/lib/services/journeys";
import { api } from "./feedback";

/** Actions the open page adds to the command palette, and the name it adds to the breadcrumb. */
export type PageCommand = { id: string; label: string; run: () => void };
type Shell = { setPage: (p: { crumb?: string; commands?: PageCommand[] } | null) => void };
export const ShellContext = createContext<Shell>({ setPage: () => {} });
export function usePageInShell(crumb: string, commands: PageCommand[]) {
  const { setPage } = useContext(ShellContext);
  const key = commands.map((c) => c.label).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setPage({ crumb, commands }); return () => setPage(null); }, [crumb, key, setPage]);
}
export function useWorkspaceIndex() {
  const [index, setIndex] = useState<WorkspaceIndex | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => api<WorkspaceIndex>("GET", "workspace").then((i) => { setIndex(i); setFailed(false); }).catch(() => setFailed(true)), []);
  useEffect(() => { void load(); }, [load]);
  return { index, failed, load };
}
