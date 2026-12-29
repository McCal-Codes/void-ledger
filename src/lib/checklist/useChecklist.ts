"use client";

import { useMemo } from "react";
import { useStore } from "@/lib/store/useStore";
import { useMinuteClock } from "@/lib/time/useMinuteClock";
import { useWorldState } from "@/lib/worldState/useWorldState";
import { buildChecklist, type ChecklistSection } from "./checklist";
import { BUILT_IN_TASKS } from "./tasks";
import { readChecklistWorld } from "./worldDetails";

/**
 * The checklist for this minute. `sections` is null until the page runs in the browser,
 * so the server render and the first browser render match.
 */
export function useChecklist() {
  const now = useMinuteClock();
  const worldState = useWorldState();
  const checklist = useStore((state) => state.checklist);
  const updateChecklist = useStore((state) => state.updateChecklist);
  const world = useMemo(() => readChecklistWorld(worldState), [worldState]);

  const sections: ChecklistSection[] | null = useMemo(
    () => (now ? buildChecklist(BUILT_IN_TASKS, checklist, world, now) : null),
    [now, checklist, world]
  );

  return { now, sections, hasWorldState: worldState !== null, updateChecklist };
}
