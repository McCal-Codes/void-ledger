import type { WorldStateResponse } from "@/lib/api/warframeWorldState";

export type ChecklistTimedDetail = {
  /** When this rotation started, if the feed says. */
  activation?: Date;
  expiry?: Date;
  lines: string[];
};

export type NightwaveChallenge = {
  id: string;
  title: string;
  description: string;
  kind: "daily" | "weekly" | "elite";
  reputation?: number;
  expiry?: Date;
};

export type ChecklistWorld = {
  sortie?: ChecklistTimedDetail;
  archon?: ChecklistTimedDetail;
  steelPath?: ChecklistTimedDetail;
  baro?: ChecklistTimedDetail;
  nightwave: NightwaveChallenge[];
};

type WorldRecord = Record<string, unknown>;

function asRecord(value: unknown): WorldRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as WorldRecord) : {};
}

function asList(value: unknown): WorldRecord[] {
  return Array.isArray(value) ? value.map(asRecord) : [];
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function date(value: unknown): Date | undefined {
  if (typeof value !== "string" || !value) return undefined;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) ? parsed : undefined;
}

function joinParts(...parts: string[]): string {
  return parts.filter(Boolean).join(" · ");
}

function timed(record: WorldRecord, lines: string[]): ChecklistTimedDetail | undefined {
  if (Object.keys(record).length === 0) return undefined;
  return { activation: date(record.activation), expiry: date(record.expiry), lines: lines.filter(Boolean) };
}

function readSortie(value: unknown): ChecklistTimedDetail | undefined {
  const sortie = asRecord(value);
  const missions = asList(sortie.variants).map((mission) =>
    joinParts(
      text(mission.missionType) && text(mission.node)
        ? `${text(mission.missionType)} on ${text(mission.node)}`
        : text(mission.missionType) || text(mission.node),
      text(mission.modifier)
    )
  );
  return timed(sortie, [joinParts(text(sortie.boss), text(sortie.faction)), ...missions]);
}

function readArchon(value: unknown): ChecklistTimedDetail | undefined {
  const hunt = asRecord(value);
  const missions = asList(hunt.missions)
    .map((mission) => {
      const type = text(mission.type);
      const node = text(mission.node);
      return type && node ? `${type} on ${node}` : type || node;
    })
    .filter(Boolean);
  return timed(hunt, [text(hunt.boss), missions.join(", ")]);
}

function readSteelPath(value: unknown): ChecklistTimedDetail | undefined {
  const steelPath = asRecord(value);
  const reward = asRecord(steelPath.currentReward);
  const name = text(reward.name);
  const cost = typeof reward.cost === "number" ? reward.cost : undefined;
  if (!name) return timed(steelPath, []);
  return timed(steelPath, [`This week: ${name}${cost === undefined ? "" : ` for ${cost} Steel Essence`}`]);
}

function readBaro(value: unknown): ChecklistTimedDetail | undefined {
  const trader = asRecord(value);
  return timed(trader, [text(trader.location)]);
}

function readNightwave(value: unknown): NightwaveChallenge[] {
  return asList(asRecord(value).activeChallenges)
    .map((challenge): NightwaveChallenge | null => {
      const id = text(challenge.id);
      const title = text(challenge.title);
      if (!id || !title) return null;
      return {
        id,
        title,
        description: text(challenge.desc),
        kind: challenge.isDaily === true ? "daily" : challenge.isElite === true ? "elite" : "weekly",
        reputation: typeof challenge.reputation === "number" ? challenge.reputation : undefined,
        expiry: date(challenge.expiry),
      };
    })
    .filter((challenge): challenge is NightwaveChallenge => challenge !== null);
}

/** The parts of the world state the checklist shows, from either world-state feed. */
export function readChecklistWorld(worldState: WorldStateResponse | null): ChecklistWorld {
  if (!worldState?.ok) return { nightwave: [] };
  return {
    sortie: readSortie(worldState.sortie),
    archon: readArchon(worldState.archonHunt),
    steelPath: readSteelPath(worldState.steelPath),
    baro: readBaro(worldState.voidTrader),
    nightwave: readNightwave(worldState.nightwave),
  };
}
