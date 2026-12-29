"use client";

import Link from "next/link";
import { ListChecks } from "lucide-react";
import { countRows, toggleTick } from "@/lib/checklist/checklist";
import { useChecklist } from "@/lib/checklist/useChecklist";

const QUICK_ROWS = 4;

export function ChecklistCard() {
  const { sections, updateChecklist } = useChecklist();
  const daily = sections?.find((section) => section.id === "daily");
  const nextUp = daily?.rows.filter((row) => !row.hidden && !row.done).slice(0, QUICK_ROWS) ?? [];

  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-6" role="region" aria-label="Checklist">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ListChecks className="h-5 w-5 text-blue-400" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-white">Checklist</h2>
        </div>
        <Link href="/checklist" className="inline-flex min-h-10 items-center text-sm text-blue-300 hover:text-blue-200">
          Open
        </Link>
      </div>

      {!sections ? (
        <p className="text-sm text-zinc-500">Loading checklist</p>
      ) : (
        <>
          <dl className="grid grid-cols-3 gap-3">
            {sections
              .filter((section) => section.id !== "baro")
              .map((section) => {
                const { done, total } = countRows(section.rows);
                return (
                  <div key={section.id} className="rounded border border-zinc-800 bg-black/30 px-3 py-2">
                    <dt className="text-xs text-zinc-500">{section.title}</dt>
                    <dd className="font-mono text-lg font-bold tabular-nums text-white">
                      {done}/{total}
                    </dd>
                  </div>
                );
              })}
          </dl>
          {nextUp.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-400">Every daily task is done.</p>
          ) : (
            <ul className="mt-4 space-y-1">
              {nextUp.map((row) => (
                <li key={row.key}>
                  <label className="flex min-h-9 cursor-pointer items-center gap-3 text-sm text-zinc-200">
                    <input
                      type="checkbox"
                      checked={row.done}
                      onChange={() => updateChecklist((checklist) => toggleTick(checklist, row, new Date()))}
                      className="h-4 w-4 shrink-0 accent-blue-500"
                    />
                    <span className="truncate">{row.label}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
