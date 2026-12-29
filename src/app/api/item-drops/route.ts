import { NextResponse, type NextRequest } from "next/server";
import { loadItemDrops } from "@/lib/drops/itemDropStore";
import { searchItemNames, type ItemDropSource } from "@/lib/drops/itemDrops";

export const dynamic = "force-dynamic";

const MAX_ITEMS = 40;
// Many nodes share one reward table, so an item can have well over a hundred rows.
const MAX_SOURCES = 200;

/**
 * GET ?q=serr          item names matching the search
 * GET ?item=A&item=B   drop sources for those items
 */
export async function GET(request: NextRequest) {
  const { data, names, error } = await loadItemDrops();
  if (!data) {
    return NextResponse.json({ ok: false, error: error ?? "Drop tables are not available." }, { status: 503 });
  }

  const query = request.nextUrl.searchParams.get("q");
  if (query !== null) {
    return NextResponse.json({ ok: true, names: searchItemNames(names, query.slice(0, 60)) });
  }

  const wanted = request.nextUrl.searchParams.getAll("item").slice(0, MAX_ITEMS);
  const items: Record<string, ItemDropSource[]> = {};
  const missing: string[] = [];
  for (const name of wanted) {
    const sources = data.items[name];
    if (sources) items[name] = sources.slice(0, MAX_SOURCES);
    else missing.push(name);
  }

  return NextResponse.json({ ok: true, fetchedAt: data.fetchedAt, source: data.source, items, missing, error });
}
