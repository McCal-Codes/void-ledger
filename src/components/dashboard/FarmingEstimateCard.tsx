import { Clock, Target } from "lucide-react";
import { memo } from "react";
import { calculateTimeEstimate } from "@/lib/math/timeEstimator";

interface FarmingEstimateCardProps {
  ducatGap: number;
  /** Days until the plan's deadline, or null when no deadline is known. */
  daysRemaining: number | null;
  deadlineLabel: string;
  averageMinutesPerRun: number;
  expectedDucatsPerRun: number;
}

export const FarmingEstimateCard = memo(function FarmingEstimateCard({
  ducatGap,
  daysRemaining,
  deadlineLabel,
  averageMinutesPerRun,
  expectedDucatsPerRun,
}: FarmingEstimateCardProps) {
  const { runsNeeded, hoursNeeded, dailyDucatTarget } = calculateTimeEstimate(
    ducatGap,
    daysRemaining ?? 0,
    averageMinutesPerRun,
    expectedDucatsPerRun
  );

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-6" role="region" aria-label="Farming time estimates">
      <h2 className="text-lg font-semibold text-white mb-4">Farming Estimate</h2>
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-zinc-400" aria-hidden="true" />
          <span className="text-zinc-400 text-sm">Time Needed</span>
        </div>
        <div className="pl-6 space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-zinc-500">Runs Required</span>
            <span className="text-white font-mono">{Math.ceil(runsNeeded)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-zinc-500">Hours Required</span>
            <span className="text-white font-mono">{hoursNeeded.toFixed(1)}h</span>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-2">
          <Target className="w-4 h-4 text-zinc-400" aria-hidden="true" />
          <span className="text-zinc-400 text-sm">Daily Target</span>
        </div>
        <div className="pl-6">
          <div className="flex justify-between text-sm">
            <span className="text-zinc-500">Ducats/Day</span>
            <span className="text-yellow-400 font-mono font-bold">
              {Math.ceil(dailyDucatTarget).toLocaleString()}
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-zinc-500">{deadlineLabel}</span>
            <span className="text-white font-mono">{daysRemaining === null ? "-" : Math.ceil(daysRemaining)}</span>
          </div>
        </div>
      </div>
    </div>
  );
});
