import type { TransactionSql } from "postgres";

type PilotKit = { publicCode: string; claimHash: string };
const foundingBatch = "ac085a98-72c9-4c58-b78b-e3de34585ced";

function parseManifest(input: string) {
  try {
    const entries: unknown = JSON.parse(input);
    if (!Array.isArray(entries) || entries.length !== 2) return null;
    const kits: PilotKit[] = [];
    for (const item of entries) {
      if (typeof item?.publicCode !== "string" || !/^[A-Za-z0-9_-]{24}$/.test(item.publicCode)
        || typeof item?.claimHash !== "string" || !/^[a-f\d]{64}$/.test(item.claimHash)
        || kits.some(kit => kit.publicCode===item.publicCode || kit.claimHash===item.claimHash)) return null;
      kits.push({publicCode:item.publicCode,claimHash:item.claimHash});
    }
    return kits;
  } catch { return null; }
}

// Only the two physical founding kits are pre-issued. The app receives no
// recoverable secrets for them. All subsequent batches use moderator issuance.
export async function provisionDeskTentPilot(tx: TransactionSql) {
  const manifest = process.env.DESK_TENT_PILOT_MANIFEST;
  if (process.env.VERCEL_ENV!=="production" || !manifest) return;
  const [existing] = await tx`SELECT 1 FROM mcp_desk_batches WHERE id=${foundingBatch}`;
  if (existing) return;
  const kits = parseManifest(manifest);
  if (!kits) { console.error("Desk tent pilot manifest is invalid."); return; }
  const [collision] = await tx`SELECT 1 FROM mcp_desk_tents WHERE public_code IN ${tx(kits.map(kit=>kit.publicCode))}`;
  if (collision) { console.error("A founding desk tent identifier is already in use."); return; }
  await tx`INSERT INTO mcp_desk_batches (id,label,kit_count,private_reprint)
    VALUES (${foundingBatch},'Founding desk kits',2,false)`;
  for (const [index,kit] of kits.entries()) {
    await tx`INSERT INTO mcp_desk_tents (public_code,batch_id,position,status,claim_hash,shipped_at,expires_at)
      VALUES (${kit.publicCode},${foundingBatch},${index+1},'shipped',${kit.claimHash},now(),now()+interval '365 days')`;
  }
}
