import { getDb } from "../api/queries/connection";
import { scores } from "./schema";
import { EXAMPLE_SCORES } from "../src/lib/examples";

async function seed() {
  const db = getDb();
  const existing = await db.select({ id: scores.id }).from(scores).limit(1);
  if (existing.length === 0) await db.insert(scores).values(EXAMPLE_SCORES);
  console.log(`Seed complete. ${EXAMPLE_SCORES.length} public catalogue records are available on a fresh database.`);
  process.exit(0);
}

seed().catch((error) => {
  console.error(error);
  process.exit(1);
});
