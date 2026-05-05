import { db, gamesTable } from "@workspace/db";

const STORE_API_BASE = "https://store.steampowered.com/api";

interface SteamSpyEntry {
  appid: number;
  name: string;
}

interface SteamAppDetails {
  name: string;
  short_description: string;
  header_image: string;
  genres?: Array<{ id: string; description: string }>;
  categories?: Array<{ id: number; description: string }>;
  metacritic?: { score: number };
  release_date?: { date: string };
}

const GENRE_INDEX: Record<string, number> = {
  "Action": 0, "Adventure": 1, "RPG": 2, "Role-Playing Games (RPG)": 2,
  "Strategy": 3, "Simulation": 4, "Puzzle": 5, "Racing": 6, "Sports": 7,
  "Horror": 8, "Shooter": 9, "Platformer": 10, "Casual": 11, "Indie": 12,
  "Multiplayer": 13, "Co-op": 14, "Cooperative": 14, "Open World": 15,
  "Survival": 16, "Roguelike": 17, "Roguelite": 17, "Turn-Based": 18,
  "Turn-Based Strategy": 18, "Real-Time": 19, "Real-Time Strategy": 19,
  "Card Game": 20, "Stealth": 21, "Fighting": 22, "MOBA": 23,
  "Battle Royale": 24, "Visual Novel": 25, "Management": 26, "City Builder": 27,
};
const VECTOR_DIM = 28;

function buildEmbedding(genres: string[], tags: string[]): number[] {
  const vec = new Array<number>(VECTOR_DIM).fill(0);
  for (const term of [...genres, ...tags]) {
    const n = term.trim();
    if (n in GENRE_INDEX) vec[GENRE_INDEX[n]] += 1;
    for (const [key, idx] of Object.entries(GENRE_INDEX)) {
      if (n.toLowerCase().includes(key.toLowerCase()) || key.toLowerCase().includes(n.toLowerCase()))
        vec[idx] = Math.max(vec[idx], 0.5);
    }
  }
  const mag = Math.sqrt(vec.reduce((s, v) => s + v * v, 0));
  return mag === 0 ? vec : vec.map(v => v / mag);
}

async function getAppDetails(appId: number): Promise<SteamAppDetails | null> {
  try {
    const url = `${STORE_API_BASE}/appdetails?appids=${appId}&filters=basic,genres,categories,metacritic,release_date`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const data = await res.json() as Record<string, { success: boolean; data: SteamAppDetails }>;
    return data[String(appId)]?.success ? data[String(appId)].data : null;
  } catch {
    return null;
  }
}

async function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function main() {
  console.log("Fetching top 100 games from SteamSpy (top100forever)...");
  const spyRes = await fetch("https://steamspy.com/api.php?request=top100forever", {
    signal: AbortSignal.timeout(12000),
  });
  if (!spyRes.ok) throw new Error(`SteamSpy returned ${spyRes.status}`);
  const spyData = await spyRes.json() as Record<string, SteamSpyEntry>;
  const topGames = Object.values(spyData).map(g => ({ appid: Number(g.appid), name: g.name }));
  console.log(`Got ${topGames.length} entries from SteamSpy.`);

  const existing = await db.select({ appId: gamesTable.appId }).from(gamesTable);
  const existingIds = new Set(existing.map(r => r.appId));
  const newGames = topGames.filter(g => !existingIds.has(g.appid));
  console.log(`Already in DB: ${existingIds.size}. New to fetch: ${newGames.length}`);

  let inserted = 0;
  let skipped = 0;
  const BATCH = 5;

  for (let i = 0; i < newGames.length; i += BATCH) {
    const batch = newGames.slice(i, i + BATCH);
    const results = await Promise.allSettled(batch.map(g => getAppDetails(g.appid)));

    for (let j = 0; j < batch.length; j++) {
      const game = batch[j];
      const result = results[j];
      if (result.status !== "fulfilled" || !result.value) { skipped++; continue; }
      const details = result.value;
      const genres = (details.genres ?? []).map(g => g.description);
      const tags = (details.categories ?? []).map(c => c.description);
      const embedding = buildEmbedding(genres, tags);

      try {
        await db.insert(gamesTable).values({
          appId: game.appid,
          name: details.name || game.name,
          headerImageUrl: details.header_image ?? `https://cdn.akamai.steamstatic.com/steam/apps/${game.appid}/header.jpg`,
          shortDescription: details.short_description ?? "",
          genres,
          tags,
          embedding,
          metacriticScore: details.metacritic?.score ?? null,
          releaseDate: details.release_date?.date ?? null,
        }).onConflictDoNothing();
        inserted++;
        process.stdout.write(`\r  Progress: ${inserted} inserted, ${skipped} skipped (${i + j + 1}/${newGames.length})`);
      } catch {
        skipped++;
      }
    }

    if (i + BATCH < newGames.length) await sleep(250);
  }

  console.log(`\nDone! Inserted: ${inserted}, Skipped/failed: ${skipped}`);
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
