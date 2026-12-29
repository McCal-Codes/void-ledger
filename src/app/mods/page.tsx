import ModsClientPage from "@/app/mods/ModsClientPage";
import { getOverwolfInventoryStatus } from "@/lib/account/overwolfSnapshotStatus";
import { ownedModCounts } from "@/lib/drops/itemDrops";

export const dynamic = "force-dynamic";

export default async function ModsPage() {
  const status = await getOverwolfInventoryStatus({ limit: 5000 });
  // Only the counts go to the browser, not the whole inventory.
  const ownedCounts = status.hasSnapshot ? ownedModCounts(status.items ?? []) : null;
  return <ModsClientPage ownedCounts={ownedCounts} snapshotAgeSeconds={status.ageSeconds ?? null} />;
}
