"use client";

import { useState, type FormEvent } from "react";
import { Eye, EyeOff, ListChecks, Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import {
  addCustomTask,
  countRows,
  removeCustomTask,
  toggleHidden,
  toggleTick,
  type ChecklistRow,
  type ChecklistSection,
} from "@/lib/checklist/checklist";
import { useChecklist } from "@/lib/checklist/useChecklist";
import { formatCountdown } from "@/lib/time/resets";

type RowActions = {
  onToggle: (row: ChecklistRow) => void;
  onHide: (row: ChecklistRow) => void;
  onRemove: (row: ChecklistRow) => void;
};

function RowItem({ row, now, sectionId, sectionResetsAt, actions }: {
  row: ChecklistRow;
  now: Date;
  sectionId: ChecklistSection["id"];
  sectionResetsAt?: Date;
  actions: RowActions;
}) {
  const inputId = `check-${row.key}`;
  // Rows that clear at another time than their section (the sortie, Nightwave acts) show their own countdown.
  const ownCountdown = row.resetsAt && row.resetsAt.getTime() !== sectionResetsAt?.getTime();

  return (
    <li className={`flex items-start gap-3 py-3 ${row.hidden ? "opacity-50" : ""}`}>
      <input
        id={inputId}
        type="checkbox"
        checked={row.done}
        onChange={() => actions.onToggle(row)}
        className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-blue-500"
      />
      <div className="min-w-0 flex-1">
        <label htmlFor={inputId} className="flex min-h-7 cursor-pointer flex-wrap items-baseline gap-x-2">
          <span className={row.done ? "text-zinc-500 line-through" : "text-zinc-100"}>{row.label}</span>
          {row.badge && <span className="text-xs text-purple-300">{row.badge}</span>}
        </label>
        {row.note && <p className="text-xs text-zinc-500">{row.note}</p>}
        {row.details.map((line) => (
          <p key={line} className="text-xs text-zinc-400">
            {line}
          </p>
        ))}
      </div>
      {ownCountdown && row.resetsAt && (
        <time
          className="shrink-0 pt-0.5 font-mono text-xs tabular-nums text-zinc-500"
          dateTime={row.resetsAt.toISOString()}
          title={row.resetsAt.toLocaleString()}
        >
          {formatCountdown(row.resetsAt, now)}
        </time>
      )}
      {row.custom ? (
        <button
          type="button"
          onClick={() => actions.onRemove(row)}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded text-zinc-500 hover:bg-zinc-800 hover:text-red-300"
          aria-label={`Remove ${row.label}`}
          title="Remove"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : sectionId !== "nightwave" ? (
        <button
          type="button"
          onClick={() => actions.onHide(row)}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
          aria-label={row.hidden ? `Show ${row.label}` : `Hide ${row.label}`}
          title={row.hidden ? "Show" : "Hide"}
        >
          {row.hidden ? <Eye className="h-4 w-4" aria-hidden="true" /> : <EyeOff className="h-4 w-4" aria-hidden="true" />}
        </button>
      ) : null}
    </li>
  );
}

function SectionCard({ section, now, showHidden, actions }: {
  section: ChecklistSection;
  now: Date;
  showHidden: boolean;
  actions: RowActions;
}) {
  const { done, total } = countRows(section.rows);
  const rows = showHidden ? section.rows : section.rows.filter((row) => !row.hidden);

  return (
    <section className="rounded-lg border border-zinc-800 bg-zinc-900 p-6" aria-labelledby={`section-${section.id}`}>
      <div className="flex items-baseline justify-between gap-4">
        <h3 id={`section-${section.id}`} className="text-lg font-semibold text-white">
          {section.title}
          <span className="ml-2 text-sm font-normal tabular-nums text-zinc-400">
            {done} of {total}
          </span>
        </h3>
        {section.resetsAt && (
          <p className="shrink-0 text-sm text-zinc-500">
            {section.id === "baro" ? "Leaves in " : "Resets in "}
            <time
              className="font-mono tabular-nums text-zinc-300"
              dateTime={section.resetsAt.toISOString()}
              title={section.resetsAt.toLocaleString()}
            >
              {formatCountdown(section.resetsAt, now)}
            </time>
          </p>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-zinc-500">Every task here is hidden.</p>
      ) : (
        <ul className="mt-2 divide-y divide-zinc-800">
          {rows.map((row) => (
            <RowItem
              key={row.key}
              row={row}
              now={now}
              sectionId={section.id}
              sectionResetsAt={section.resetsAt}
              actions={actions}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function AddTaskForm({ onAdd }: { onAdd: (label: string, cadence: "daily" | "weekly") => void }) {
  const [label, setLabel] = useState("");
  const [cadence, setCadence] = useState<"daily" | "weekly">("daily");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!label.trim()) return;
    onAdd(label, cadence);
    setLabel("");
  };

  return (
    <form onSubmit={submit} className="rounded-lg border border-zinc-800 bg-zinc-900 p-6">
      <h3 className="text-lg font-semibold text-white">Add your own task</h3>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <label className="sr-only" htmlFor="custom-task-label">Task</label>
        <input
          id="custom-task-label"
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          maxLength={80}
          placeholder="Such as Arbitration or a riven roll"
          className="min-h-10 flex-1 rounded border border-zinc-700 bg-black/40 px-3 text-zinc-100 placeholder:text-zinc-600"
        />
        <label className="sr-only" htmlFor="custom-task-cadence">Resets</label>
        <select
          id="custom-task-cadence"
          value={cadence}
          onChange={(event) => setCadence(event.target.value === "weekly" ? "weekly" : "daily")}
          className="min-h-10 rounded border border-zinc-700 bg-black/40 px-3 text-zinc-100"
        >
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
        </select>
        <button
          type="submit"
          disabled={!label.trim()}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded border border-zinc-700 bg-zinc-800 px-4 text-sm text-zinc-100 hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add
        </button>
      </div>
    </form>
  );
}

export default function ChecklistClientPage() {
  const { now, sections, hasWorldState, updateChecklist } = useChecklist();
  const [showHidden, setShowHidden] = useState(false);
  const hiddenCount = sections?.reduce((sum, section) => sum + section.rows.filter((row) => row.hidden).length, 0) ?? 0;

  const actions: RowActions = {
    onToggle: (row) => updateChecklist((checklist) => toggleTick(checklist, row, new Date())),
    onHide: (row) => updateChecklist((checklist) => toggleHidden(checklist, row.key)),
    onRemove: (row) => updateChecklist((checklist) => removeCustomTask(checklist, row.key)),
  };

  return (
    <AppShell activeHref="/checklist">
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="mb-2 flex items-center gap-3 text-3xl font-bold text-white">
            <ListChecks className="h-7 w-7 text-blue-400" aria-hidden="true" />
            Checklist
          </h2>
          <p className="text-zinc-400">Daily and weekly tasks. Ticks clear on their own at each reset.</p>
          {!hasWorldState && now && (
            <p className="mt-1 text-sm text-zinc-500">Loading the live sortie, Archon Hunt and Nightwave acts.</p>
          )}
        </div>
        {hiddenCount > 0 && (
          <button
            type="button"
            onClick={() => setShowHidden((value) => !value)}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded border border-zinc-700 bg-zinc-800 px-4 text-sm text-zinc-100 hover:bg-zinc-700"
            aria-pressed={showHidden}
          >
            {showHidden ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
            {showHidden ? "Hide hidden tasks" : `Show hidden tasks (${hiddenCount})`}
          </button>
        )}
      </div>

      {!now || !sections ? (
        <p className="text-sm text-zinc-500">Loading checklist</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {sections.map((section) => (
            <SectionCard key={section.id} section={section} now={now} showHidden={showHidden} actions={actions} />
          ))}
          <AddTaskForm
            onAdd={(label, cadence) =>
              // Not crypto.randomUUID: the Deck opens the app over plain http on the LAN, where it is missing.
              updateChecklist((checklist) =>
                addCustomTask(checklist, label, cadence, `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`)
              )
            }
          />
        </div>
      )}
    </AppShell>
  );
}
