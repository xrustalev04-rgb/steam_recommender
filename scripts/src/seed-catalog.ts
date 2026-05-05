/**
 * seed-catalog.ts
 * Использует SteamSpy appdetails вместо Steam Store API (нет rate-limit проблем).
 * Запускать повторно до достижения нужного кол-ва игр.
 *
 * Кеши (сохраняются между запусками):
 *   /tmp/seed_candidates.json — список кандидатов из SteamSpy
 *   /tmp/seed_failed.json     — appId, которые не возвращают данные
 */

import { db, gamesTable } from "@workspace/db";
import { readFileSync, writeFileSync, existsSync } from "fs";

const CACHE_FILE  = "/tmp/seed_candidates.json";
const FAILED_FILE = "/tmp/seed_failed.json";
const BATCH_PER_RUN = 200; // игр за один запуск

interface SteamSpyEntry { appid: number; name: string }

interface SteamSpyDetails {
  appid: number;
  name: string;
  developer?: string;
  tags?: Record<string, number>; // tag -> vote count
  positive?: number;
  negative?: number;
}

// NSFW-теги SteamSpy (пользовательские метки)
const NSFW_TAG_KEYWORDS = [
  "nudity", "sexual content", "adult", "hentai", "eroge", "erotic",
  "nsfw", "ecchi", "18+", "xxx", "mature", "explicit",
];

function isNsfwByTags(tags: Record<string, number>): boolean {
  const keys = Object.keys(tags).map(k => k.toLowerCase());
  return keys.some(k => NSFW_TAG_KEYWORDS.some(kw => k.includes(kw)));
}

const GENRE_INDEX: Record<string, number> = {
  "Action":0,"Adventure":1,"RPG":2,"Role-Playing Games (RPG)":2,"Strategy":3,
  "Simulation":4,"Puzzle":5,"Racing":6,"Sports":7,"Horror":8,"Shooter":9,
  "Platformer":10,"Casual":11,"Indie":12,"Multiplayer":13,"Co-op":14,
  "Cooperative":14,"Open World":15,"Survival":16,"Roguelike":17,"Roguelite":17,
  "Turn-Based":18,"Turn-Based Strategy":18,"Real-Time":19,"Real-Time Strategy":19,
  "Card Game":20,"Stealth":21,"Fighting":22,"MOBA":23,"Battle Royale":24,
  "Visual Novel":25,"Management":26,"City Builder":27,
};
const VECTOR_DIM = 28;

function buildEmbedding(tags: string[]): number[] {
  const vec = new Array<number>(VECTOR_DIM).fill(0);
  for (const term of tags) {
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

async function getSteamSpyDetails(appId: number): Promise<SteamSpyDetails | null> {
  try {
    const url = `https://steamspy.com/api.php?request=appdetails&appid=${appId}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const data = await res.json() as SteamSpyDetails;
    if (!data?.appid || !data?.name) return null;
    return data;
  } catch { return null; }
}

async function fetchSpyList(request: string): Promise<SteamSpyEntry[]> {
  try {
    const res = await fetch(`https://steamspy.com/api.php?request=${request}`, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return [];
    const data = await res.json() as Record<string, SteamSpyEntry>;
    return Object.values(data).map(g => ({ appid: Number(g.appid), name: g.name }));
  } catch { return []; }
}

async function fetchSpyTag(tag: string): Promise<SteamSpyEntry[]> {
  try {
    const res = await fetch(`https://steamspy.com/api.php?request=tag&tag=${encodeURIComponent(tag)}`, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return [];
    const data = await res.json() as Record<string, SteamSpyEntry>;
    return Object.values(data).slice(0, 80).map(g => ({ appid: Number(g.appid), name: g.name }));
  } catch { return []; }
}

function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)); }

const TAGS = [
  "Action","Adventure","RPG","Strategy","Simulation","Puzzle","Racing","Sports",
  "Horror","Shooter","Platformer","Casual","Fighting","MOBA","Roguelike",
  "Metroidvania","Sandbox","Tower Defense","Hack and Slash","Psychological Horror",
  "Exploration","Crafting","City Builder","Management","Turn-Based Strategy",
  "Card Game","Battle Royale","Stealth","Survival","Open World","Sci-fi",
  "Fantasy","Historical","Anime","Pixel Graphics","Retro","3D Platformer",
  "Isometric","Top-Down","Cyberpunk","Post-apocalyptic","Medieval","Space",
  "Souls-like","Narrative","Rhythm","Music","Economy","Building",
  "Farming Sim","Life Sim","Walking Simulator","Interactive Fiction",
  "Bullet Hell","Clicker","Local Multiplayer",
];

async function collectCandidates(): Promise<SteamSpyEntry[]> {
  console.log("  Fetching top lists in parallel...");
  const [forever, inWeeks, owned] = await Promise.all([
    fetchSpyList("top100forever"),
    fetchSpyList("top100in2weeks"),
    fetchSpyList("top100owned"),
  ]);
  const seenIds = new Set<number>();
  const candidates: SteamSpyEntry[] = [];
  const add = (games: SteamSpyEntry[]) => {
    for (const g of games)
      if (!seenIds.has(g.appid)) { seenIds.add(g.appid); candidates.push(g); }
  };
  add([...forever, ...inWeeks, ...owned]);

  const GROUP = 6;
  for (let i = 0; i < TAGS.length; i += GROUP) {
    const results = await Promise.all(TAGS.slice(i, i + GROUP).map(t => fetchSpyTag(t)));
    results.forEach(r => add(r));
    process.stdout.write(`\r  Tags ${Math.min(i + GROUP, TAGS.length)}/${TAGS.length} — ${candidates.length} unique`);
    await sleep(400);
  }
  console.log();
  return candidates;
}

async function main() {
  console.log("=== SteamRecs Catalog Seeder (SteamSpy mode) ===\n");

  // Load or build candidate list
  let allCandidates: SteamSpyEntry[];
  if (existsSync(CACHE_FILE)) {
    allCandidates = JSON.parse(readFileSync(CACHE_FILE, "utf8"));
    console.log(`Loaded ${allCandidates.length} candidates from cache.`);
  } else {
    console.log("Collecting from SteamSpy...");
    allCandidates = await collectCandidates();
    writeFileSync(CACHE_FILE, JSON.stringify(allCandidates));
    console.log(`Cached ${allCandidates.length} candidates.`);
  }

  // Load known-failed IDs
  const failedIds: Set<number> = existsSync(FAILED_FILE)
    ? new Set(JSON.parse(readFileSync(FAILED_FILE, "utf8")) as number[])
    : new Set();

  // Filter candidates
  const existing = await db.select({ appId: gamesTable.appId }).from(gamesTable);
  const existingIds = new Set(existing.map(r => r.appId));
  const todo = allCandidates.filter(g => !existingIds.has(g.appid) && !failedIds.has(g.appid));

  console.log(`In DB: ${existingIds.size} | Known-failed: ${failedIds.size} | Actionable: ${todo.length}\n`);

  if (todo.length === 0) {
    console.log("All candidates processed or failed. Nothing to do.");
    process.exit(0);
  }

  const batch = todo.slice(0, BATCH_PER_RUN);
  console.log(`Processing ${batch.length} this run...\n`);

  let inserted = 0, skippedNsfw = 0;
  const newFailed: number[] = [];

  // Process sequentially with delay to respect SteamSpy 4 req/s limit
  // Sequential + 250ms ≈ 4 req/s
  for (let i = 0; i < batch.length; i++) {
    const game = batch[i];
    const details = await getSteamSpyDetails(game.appid);

    if (!details || !details.name) {
      newFailed.push(game.appid);
    } else {
      const tags = Object.keys(details.tags ?? {});

      if (isNsfwByTags(details.tags ?? {})) {
        skippedNsfw++;
      } else {
        const headerImageUrl = `https://cdn.akamai.steamstatic.com/steam/apps/${game.appid}/header.jpg`;
        try {
          await db.insert(gamesTable).values({
            appId: game.appid,
            name: details.name,
            headerImageUrl,
            shortDescription: "",
            genres: [],      // Steam genres n/a via SteamSpy — tags serve as proxy
            tags,
            embedding: buildEmbedding(tags),
            metacriticScore: null,
            releaseDate: null,
          }).onConflictDoNothing();
          inserted++;
        } catch { newFailed.push(game.appid); }
      }
    }

    if ((i + 1) % 10 === 0 || i === batch.length - 1) {
      process.stdout.write(
        `\r  ${inserted} inserted | NSFW: ${skippedNsfw} | Failed: ${newFailed.length} | ${i + 1}/${batch.length}`
      );
    }
    await sleep(260); // ~3.8 req/s — within SteamSpy limit
  }

  // Save failed IDs
  const allFailed = [...failedIds, ...newFailed];
  writeFileSync(FAILED_FILE, JSON.stringify(allFailed));

  const total = existingIds.size + inserted;
  console.log(`\n\n=== Run complete ===`);
  console.log(`  Inserted:        ${inserted}`);
  console.log(`  NSFW filtered:   ${skippedNsfw}`);
  console.log(`  Failed (saved):  ${newFailed.length}  (total: ${allFailed.length})`);
  console.log(`  Catalog total:   ~${total} games`);
  console.log(`  Remaining:       ${todo.length - batch.length}`);
  if (todo.length - batch.length > 0) console.log(`\n  Run again to continue.`);
  process.exit(0);
}

main().catch(err => { console.error(err); process.exit(1); });
