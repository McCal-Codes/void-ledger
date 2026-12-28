import { memo } from "react";
import { Clock } from "lucide-react";
import { formatCountdown, nextDailyReset, nextWeeklyReset, type BaroWindow } from "@/lib/time/resets";

interface ResetTimersCardProps {
  /** Null until the page runs in the browser. */
  now: Date | null;
  baro: BaroWindow;
  baroLocation?: string;
}

function TimerRow({ label, detail, target, now, tone }: {
  label: string;
  detail?: string;
  target: Date;
  now: Date;
  tone: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm text-zinc-300">{label}</p>
        {detail && <p className="truncate text-xs text-zinc-500">{detail}</p>}
      </div>
      <time
        className={`shrink-0 font-mono text-lg font-bold tabular-nums ${tone}`}
        dateTime={target.toISOString()}
        title={target.toLocaleString()}
      >
        {formatCountdown(target, now)}
      </time>
    </div>
  );
}

function Timers({ now, baro, baroLocation }: ResetTimersCardProps & { now: Date }) {
  return (
    <div className="space-y-3">
      <TimerRow label="Daily reset" detail="00:00 UTC" target={nextDailyReset(now)} now={now} tone="text-blue-400" />
      <TimerRow
        label="Weekly reset"
        detail="Monday 00:00 UTC"
        target={nextWeeklyReset(now)}
        now={now}
        tone="text-purple-400"
      />
      {baro.state === "away" && (
        <TimerRow label="Baro arrives" detail={baroLocation} target={baro.arrives} now={now} tone="text-yellow-400" />
      )}
      {baro.state === "here" && (
        <TimerRow label="Baro leaves" detail={baroLocation} target={baro.leaves} now={now} tone="text-yellow-400" />
      )}
      {baro.state === "unknown" && <p className="text-sm text-zinc-500">Baro&apos;s next visit is not known yet.</p>}
    </div>
  );
}

export const ResetTimersCard = memo(function ResetTimersCard({ now, baro, baroLocation }: ResetTimersCardProps) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-6" role="region" aria-label="Next resets">
      <div className="mb-4 flex items-center gap-3">
        <Clock className="h-5 w-5 text-blue-400" aria-hidden="true" />
        <h2 className="text-lg font-semibold text-white">Next Resets</h2>
      </div>
      {now === null ? (
        <p className="text-sm text-zinc-500">Loading timers</p>
      ) : (
        <Timers now={now} baro={baro} baroLocation={baroLocation} />
      )}
    </div>
  );
});
