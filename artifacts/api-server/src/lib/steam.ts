import { logger } from "./logger";

const STEAM_API_KEY = process.env.STEAM_API_KEY;
const STEAM_API_BASE = "https://api.steampowered.com";
const STORE_API_BASE = "https://store.steampowered.com/api";

export interface SteamPlayerSummary {
  steamid: string;
  personaname: string;
  profileurl: string;
  avatar: string;
  avatarmedium: string;
  avatarfull: string;
  realname?: string;
  loccountrycode?: string;
  lastlogoff?: number;
}

export interface SteamOwnedGame {
  appid: number;
  name: string;
  playtime_forever: number;
  playtime_2weeks?: number;
  img_icon_url: string;
}

export interface SteamAppDetails {
  name: string;
  short_description: string;
  header_image: string;
  genres?: Array<{ id: string; description: string }>;
  categories?: Array<{ id: number; description: string }>;
  metacritic?: { score: number };
  release_date?: { date: string };
}

/**
 * Resolves any Steam identifier to a 64-bit SteamID.
 * Accepts:
 *   - 64-bit numeric ID       (76561198xxxxxxxxx)
 *   - Vanity URL name         (username)
 *   - Full profile URL        (https://steamcommunity.com/id/username/)
 *   - Full profiles URL       (https://steamcommunity.com/profiles/76561198.../)
 */
export async function resolveToSteamId(identifier: string): Promise<string | null> {
  if (!STEAM_API_KEY) throw new Error("STEAM_API_KEY not configured");

  const trimmed = identifier.trim().replace(/\/+$/, ""); // strip trailing slashes

  // Full URL: steamcommunity.com/profiles/76561198...
  const profilesMatch = trimmed.match(/steamcommunity\.com\/profiles\/(\d{17})/);
  if (profilesMatch) return profilesMatch[1];

  // Full URL: steamcommunity.com/id/vanityname
  const idUrlMatch = trimmed.match(/steamcommunity\.com\/id\/([^/?#]+)/);
  if (idUrlMatch) return resolveVanityUrl(idUrlMatch[1]);

  // Already a 64-bit SteamID (17 digits)
  if (/^\d{17}$/.test(trimmed)) return trimmed;

  // Treat everything else as a vanity URL name
  return resolveVanityUrl(trimmed);
}

async function resolveVanityUrl(vanity: string): Promise<string | null> {
  if (!STEAM_API_KEY) return null;
  try {
    const url = `${STEAM_API_BASE}/ISteamUser/ResolveVanityURL/v0001/?key=${STEAM_API_KEY}&vanityurl=${encodeURIComponent(vanity)}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json() as { response: { steamid?: string; success: number } };
    if (data.response.success === 1 && data.response.steamid) {
      return data.response.steamid;
    }
    return null;
  } catch (err) {
    logger.warn({ vanity, err }, "Failed to resolve vanity URL");
    return null;
  }
}

export async function getSteamProfile(steamId: string): Promise<SteamPlayerSummary | null> {
  if (!STEAM_API_KEY) throw new Error("STEAM_API_KEY not configured");

  const url = `${STEAM_API_BASE}/ISteamUser/GetPlayerSummaries/v0002/?key=${STEAM_API_KEY}&steamids=${steamId}`;
  const res = await fetch(url);
  if (!res.ok) {
    logger.error({ status: res.status }, "Steam API error fetching profile");
    return null;
  }

  const data = await res.json() as { response: { players: SteamPlayerSummary[] } };
  const players = data?.response?.players;
  if (!players || players.length === 0) return null;
  return players[0];
}

export async function getOwnedGames(steamId: string): Promise<SteamOwnedGame[]> {
  if (!STEAM_API_KEY) throw new Error("STEAM_API_KEY not configured");

  const url = `${STEAM_API_BASE}/IPlayerService/GetOwnedGames/v0001/?key=${STEAM_API_KEY}&steamid=${steamId}&include_appinfo=true&include_played_free_games=true&format=json`;
  const res = await fetch(url);
  if (!res.ok) {
    logger.error({ status: res.status }, "Steam API error fetching owned games");
    return [];
  }

  const data = await res.json() as { response: { games?: SteamOwnedGame[] } };
  return data?.response?.games ?? [];
}

export async function getAppDetails(appId: number): Promise<SteamAppDetails | null> {
  try {
    const url = `${STORE_API_BASE}/appdetails?appids=${appId}&filters=basic,genres,categories,metacritic,release_date`;
    const res = await fetch(url);
    if (!res.ok) return null;

    const data = await res.json() as Record<string, { success: boolean; data: SteamAppDetails }>;
    const appData = data[String(appId)];
    if (!appData?.success) return null;
    return appData.data;
  } catch (err) {
    logger.warn({ appId, err }, "Failed to fetch app details");
    return null;
  }
}

export async function getAppDetailsForMany(appIds: number[], batchSize = 5): Promise<Map<number, SteamAppDetails>> {
  const result = new Map<number, SteamAppDetails>();

  for (let i = 0; i < appIds.length; i += batchSize) {
    const batch = appIds.slice(i, i + batchSize);
    const results = await Promise.allSettled(batch.map(id => getAppDetails(id)));

    results.forEach((r, idx) => {
      if (r.status === "fulfilled" && r.value) {
        result.set(batch[idx], r.value);
      }
    });

    if (i + batchSize < appIds.length) {
      await new Promise(resolve => setTimeout(resolve, 200));
    }
  }

  return result;
}

export const GENRE_TAGS = [
  "Action", "Adventure", "RPG", "Strategy", "Simulation", "Puzzle",
  "Racing", "Sports", "Horror", "Shooter", "Platformer", "Casual",
  "Indie", "Multiplayer", "Co-op", "Open World", "Survival", "Roguelike",
  "Turn-Based", "Real-Time", "Card Game", "Stealth", "Fighting", "MOBA",
  "Battle Royale", "Visual Novel", "Management", "City Builder",
];

export interface SteamSpyGame {
  appid: number;
  name: string;
}

export async function getTopGamesByTag(tag: string, limit = 30): Promise<SteamSpyGame[]> {
  try {
    const url = `https://steamspy.com/api.php?request=tag&tag=${encodeURIComponent(tag)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const data = await res.json() as Record<string, { appid: number; name: string }>;
    return Object.values(data)
      .slice(0, limit)
      .map(g => ({ appid: Number(g.appid), name: g.name }));
  } catch {
    return [];
  }
}
