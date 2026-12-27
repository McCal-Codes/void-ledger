"use client";

import { Clock, Database, FileText, Swords } from "lucide-react";
import type { ReactNode } from "react";
import { buildCrackNow, formatTimeLeft } from "@/lib/relics/crackNow";
import type { RelicValue, RewardValue } from "@/lib/relics/types";
import type { useRelicPlanner } from "@/lib/relics/useRelicPlanner";

type Planner = ReturnType<typeof useRelicPlanner>;

const NUM = "tabular-nums";
const BUTTON =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded border border-zinc-700 bg-zinc-800 px-4 py-2 text-sm text-zinc-100 transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-60";

export function formatAgeFrom(iso: string | null | undefined, now: number) {
  const ms = iso ? new Date(iso).getTime() : Number.NaN;
  if (!Number.isFinite(ms)) return "unknown";
  const seconds = Math.max(0, Math.round((now - ms) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h ago`;
  return `${Math.round(seconds / 86400)}d ago`;
}

export function formatPlat(value: number | null) {
  return value === null ? "No price" : `${value.toLocaleString(undefined, { maximumFractionDigits: 1 })}p`;
}

function formatDucats(value: number | null) {
  return value === null ? "None" : value.toLocaleString(undefined, { maximumFractionDigits: 1 });
}

function Panel({ icon, title, children, aside }: { icon: ReactNode; title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="mb-6 rounded-lg border border-zinc-800 bg-zinc-900 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {icon}
          <h3 className="text-lg font-semibold text-white">{title}</h3>
        </div>
        {aside}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function LowConfidence() {
  return <span className="ml-2 rounded border border-amber-500/40 px-1.5 py-0.5 text-xs text-amber-200">Low confidence</span>;
}

export function DataFreshnessPanel({ planner, snapshotReceivedAt }: { planner: Planner; snapshotReceivedAt?: string }) {
  const { prices, now, busy, load, pricesError } = planner;
  const refreshed = prices?.prices.refreshed;

  return (
    <Panel
      icon={<Database className="h-5 w-5 text-cyan-300" aria-hidden="true" />}
      title="Drop data and prices"
      aside={
        <div className="flex flex-wrap gap-3">
          <button type="button" className={BUTTON} disabled={busy !== null} onClick={() => void load("drops")}>
            Refresh drop data
          </button>
          <button type="button" className={BUTTON} disabled={busy !== null} onClick={() => void load("prices")}>
            {busy === "prices" ? "Fetching prices" : "Refresh prices"}
          </button>
        </div>
      }
    >
      {pricesError && (
        <p className="mb-3 rounded border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">{pricesError}</p>
      )}
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Fact label="Drop tables" value={prices ? formatAgeFrom(prices.drops.fetchedAt, now) : "Loading"} warn={prices?.drops.stale} />
        <Fact
          label="Prices (oldest)"
          value={prices?.prices.oldestFetchedAt ? formatAgeFrom(prices.prices.oldestFetchedAt, now) : "None yet"}
          warn={prices ? prices.prices.stale > 0 || prices.prices.missing > 0 : false}
        />
        <Fact
          label="Priced parts"
          value={prices ? `${prices.prices.priced} of ${prices.prices.requested}` : "Loading"}
          warn={prices ? prices.prices.missing > 0 : false}
        />
        <Fact label="Inventory snapshot" value={snapshotReceivedAt ? formatAgeFrom(snapshotReceivedAt, now) : "None"} warn={isOld(snapshotReceivedAt, now)} />
      </dl>
      {prices?.drops.refreshError && (
        <p className="mt-3 text-sm text-amber-200">
          Drop data refresh failed ({prices.drops.refreshError}). Showing the saved copy.
        </p>
      )}
      {refreshed && refreshed.attempted > 0 && (
        <p className="mt-3 text-sm text-zinc-400">
          Fetched {refreshed.fetched} prices{refreshed.failed > 0 ? `, ${refreshed.failed} failed` : ""}.
          {refreshed.remaining > 0 ? ` ${refreshed.remaining} more are waiting. Press Refresh prices again.` : ""}
        </p>
      )}
      {prices && prices.prices.missing > 0 && !refreshed && (
        <p className="mt-3 text-sm text-zinc-400">
          {prices.prices.missing} parts have no saved price yet. Their relics show as partial, never as 0.
        </p>
      )}
      <p className="mt-3 text-xs text-zinc-500">
        Drop tables: WFCD warframe-items and warframe.market. Price: median of the cheapest online sell orders on
        warframe.market. Void Ledger only reads public data and local files and never touches the game.
      </p>
    </Panel>
  );
}

function isOld(iso: string | undefined, now: number) {
  const ms = iso ? new Date(iso).getTime() : Number.NaN;
  return !Number.isFinite(ms) || now - ms > 2 * 3600 * 1000;
}

function Fact({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="rounded border border-zinc-800 bg-black/30 px-4 py-3">
      <dt className="text-sm text-zinc-500">{label}</dt>
      <dd className={`text-lg font-semibold ${NUM} ${warn ? "text-amber-200" : "text-white"}`}>{value}</dd>
    </div>
  );
}

export function CrackNowPanel({ planner, snapshotReceivedAt }: { planner: Planner; snapshotReceivedAt?: string }) {
  const { prices, fissures, fissuresError, now } = planner;
  const rows = prices ? buildCrackNow(prices.owned, fissures, now) : [];
  const old = isOld(snapshotReceivedAt, now);

  return (
    <Panel icon={<Swords className="h-5 w-5 text-yellow-300" aria-hidden="true" />} title="Crack now">
      <p className={`mb-3 text-sm ${old ? "text-amber-200" : "text-zinc-400"}`}>
        {snapshotReceivedAt
          ? `Relic counts come from an inventory snapshot taken ${formatAgeFrom(snapshotReceivedAt, now)}.${old ? " It may be out of date: import AlecaFrame again in Settings." : ""}`
          : "No inventory snapshot yet, so no owned relics are known."}
      </p>
      {fissuresError && <p className="mb-3 text-sm text-red-200">Fissures: {fissuresError}</p>}
      {rows.length === 0 ? (
        <p className="rounded border border-zinc-800 bg-black/30 px-4 py-3 text-sm text-zinc-400">
          {prices?.owned.length
            ? "None of your relics match an active fissure right now."
            : "Owned relics with a matching active fissure will be listed here."}
        </p>
      ) : (
        <div className="overflow-hidden rounded border border-zinc-800">
          <table className="w-full">
            <thead className="bg-zinc-800 text-left text-xs uppercase tracking-wider text-zinc-400">
              <tr>
                <th className="px-3 py-3 font-medium">Relic</th>
                <th className="px-3 py-3 text-right font-medium">Qty</th>
                <th className="px-3 py-3 text-right font-medium">Plat</th>
                <th className="px-3 py-3 text-right font-medium">Ducats</th>
                <th className="px-3 py-3 font-medium">Fissure</th>
                <th className="px-3 py-3 text-right font-medium">Left</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800 text-sm">
              {rows.slice(0, 30).map(({ relic, fissure, otherFissures }) => (
                <tr key={relic.uniqueName}>
                  <td className="px-3 py-3 font-medium text-white">
                    {relic.name}
                    {relic.lowConfidence && <LowConfidence />}
                  </td>
                  <td className={`px-3 py-3 text-right ${NUM}`}>{relic.quantity}</td>
                  <td className={`px-3 py-3 text-right text-yellow-200 ${NUM}`}>{formatPlat(relic.expectedPlatinum)}</td>
                  <td className={`px-3 py-3 text-right ${NUM}`}>{formatDucats(relic.expectedDucats)}</td>
                  <td className="px-3 py-3 text-zinc-300">
                    {fissure.missionType}, {fissure.node}
                    {fissure.isHard ? " (Steel Path)" : ""}
                    {otherFissures > 0 ? <span className="text-zinc-500"> +{otherFissures} more</span> : null}
                  </td>
                  <td className={`px-3 py-3 text-right ${NUM}`}>{formatTimeLeft(fissure.msLeft)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > 30 && <p className="px-3 py-2 text-xs text-zinc-500">Showing the best 30 of {rows.length}.</p>}
        </div>
      )}
    </Panel>
  );
}

function RewardRow({ reward }: { reward: RewardValue }) {
  const price =
    reward.priceState === "priced" ? (
      <>
        {formatPlat(reward.price)}
        {reward.lowConfidence && <LowConfidence />}
      </>
    ) : reward.priceState === "no-market" ? (
      <span className="text-zinc-500">Not tradable</span>
    ) : (
      <span className="text-amber-200">No price yet</span>
    );

  return (
    <tr>
      <td className="px-3 py-3 font-medium text-white">{reward.name}</td>
      <td className="px-3 py-3 text-zinc-300">{reward.rarity}</td>
      <td className={`px-3 py-3 text-right ${NUM}`}>{reward.chance}%</td>
      <td className={`px-3 py-3 text-right ${NUM}`}>{price}</td>
      <td className={`px-3 py-3 text-right ${NUM}`}>{reward.ducats ?? "None"}</td>
    </tr>
  );
}

export function RelicDetail({ relic, now }: { relic: RelicValue; now: number }) {
  return (
    <div>
      <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Fact label="Relic" value={relic.name} />
        <Fact label="Expected platinum" value={formatPlat(relic.expectedPlatinum)} warn={relic.lowConfidence} />
        <Fact label="Expected ducats" value={formatDucats(relic.expectedDucats)} />
        <Fact label="Prices" value={relic.oldestPriceAt ? formatAgeFrom(relic.oldestPriceAt, now) : "None yet"} />
      </div>
      <div className="overflow-hidden rounded border border-zinc-800">
        <table className="w-full">
          <thead className="bg-zinc-800 text-left text-xs uppercase tracking-wider text-zinc-400">
            <tr>
              <th className="px-3 py-3 font-medium">Drop</th>
              <th className="px-3 py-3 font-medium">Rarity</th>
              <th className="px-3 py-3 text-right font-medium">Chance</th>
              <th className="px-3 py-3 text-right font-medium">Price</th>
              <th className="px-3 py-3 text-right font-medium">Ducats</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800 text-sm">
            {relic.rewards.map((reward, index) => (
              <RewardRow key={`${reward.name}-${index}`} reward={reward} />
            ))}
          </tbody>
        </table>
      </div>
      {relic.unpricedChance > 0 && (
        <p className="mt-3 text-sm text-amber-200">
          {Math.round(relic.unpricedChance * 100)}% of the drop chance has no price yet, so the expected platinum is a
          lower bound.
        </p>
      )}
    </div>
  );
}

export function LastRelicPanel({ planner }: { planner: Planner }) {
  const { watch, picked, now } = planner;
  const running = watch?.found && watch.readable && watch.gameProbablyRunning;
  const timerOpen = running && watch?.relicTimer?.open;

  let status = "Checking the game log.";
  if (watch === null) status = "The game log could not be checked.";
  else if (!watch.found) status = "EE.log was not found. Set VOID_LEDGER_EE_LOG if Warframe writes it somewhere else.";
  else if (!watch.readable) status = watch.reason ?? "EE.log could not be read.";
  else if (!watch.gameProbablyRunning) status = `Warframe does not look like it is running (log last written ${formatAgeFrom(watch.lastModified, now)}).`;
  else status = timerOpen ? "Relic timer is open." : "Warframe is running. The relic timer is closed.";

  return (
    <Panel icon={<FileText className="h-5 w-5 text-cyan-300" aria-hidden="true" />} title="Last relic you looked at">
      <p className="mb-3 text-sm text-zinc-400">
        {status} The game log names the relic but not the reward you picked or received.
      </p>
      {watch?.lastRelic && !picked && (
        <p className="text-sm text-zinc-400">
          {watch.lastRelic.name ?? "A relic"} was picked, but no drop data is saved for it yet. Press Refresh drop data.
        </p>
      )}
      {picked ? (
        <RelicDetail relic={picked} now={now} />
      ) : (
        !watch?.lastRelic && (
          <p className="flex items-center gap-2 rounded border border-zinc-800 bg-black/30 px-4 py-3 text-sm text-zinc-400">
            <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
            Open a relic in Warframe and its drops and prices appear here.
          </p>
        )
      )}
    </Panel>
  );
}
