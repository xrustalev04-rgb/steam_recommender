import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { usersTable, userGamesTable, gamesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import {
  GetSteamProfileParams,
  ImportLibraryParams,
  GetLibraryParams,
  GetLibraryStatsParams,
} from "@workspace/api-zod";
import {
  getSteamProfile,
  getOwnedGames,
  getAppDetailsForMany,
  getTopGamesByTag,
  resolveToSteamId,
} from "../lib/steam";
import {
  buildPreferenceVector,
  buildGameEmbedding,
  extractGenresFromDetails,
  extractTagsFromDetails,
  type GameWithPlaytime,
} from "../lib/vector-engine";

const router: IRouter = Router();

router.get("/steam/profile/:steamId", async (req, res): Promise<void> => {
  const params = GetSteamProfileParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  // Resolve vanity URL / custom name → 64-bit SteamID if needed
  const resolvedId = await resolveToSteamId(params.data.steamId);
  if (!resolvedId) {
    res.status(404).json({ error: "Steam profile not found or vanity URL could not be resolved" });
    return;
  }

  const profile = await getSteamProfile(resolvedId);
  if (!profile) {
    res.status(404).json({ error: "Steam profile not found" });
    return;
  }

  res.json({
    steamId: profile.steamid,
    personaName: profile.personaname,
    avatarUrl: profile.avatarfull,
    profileUrl: profile.profileurl,
    realName: profile.realname ?? null,
    countryCode: profile.loccountrycode ?? null,
    lastOnline: profile.lastlogoff ?? null,
  });
});

router.post("/steam/import/:steamId", async (req, res): Promise<void> => {
  const params = ImportLibraryParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const { steamId } = params.data;

  const profile = await getSteamProfile(steamId);
  if (!profile) {
    res.status(404).json({ error: "Steam profile not found. Make sure the profile is public." });
    return;
  }

  const ownedGames = await getOwnedGames(steamId);
  if (ownedGames.length === 0) {
    res.status(400).json({ error: "No games found. Make sure the game library is public." });
    return;
  }

  req.log.info({ steamId, gameCount: ownedGames.length }, "Importing library");

  const TOP_GAMES = ownedGames
    .sort((a, b) => b.playtime_forever - a.playtime_forever)
    .slice(0, 50);

  const appIds = TOP_GAMES.map(g => g.appid);
  const detailsMap = await getAppDetailsForMany(appIds, 5);

  const gamesWithPlaytime: GameWithPlaytime[] = TOP_GAMES.map(game => {
    const details = detailsMap.get(game.appid) ?? null;
    return {
      game,
      details,
      genres: extractGenresFromDetails(details),
      tags: extractTagsFromDetails(details),
    };
  });

  await db.insert(usersTable).values({
    steamId,
    personaName: profile.personaname,
    avatarUrl: profile.avatarfull,
    profileUrl: profile.profileurl,
    realName: profile.realname ?? null,
    countryCode: profile.loccountrycode ?? null,
  }).onConflictDoUpdate({
    target: usersTable.steamId,
    set: {
      personaName: profile.personaname,
      avatarUrl: profile.avatarfull,
      updatedAt: new Date(),
    },
  });

  for (const { game, details, genres, tags } of gamesWithPlaytime) {
    const headerImageUrl = details?.header_image ?? `https://cdn.akamai.steamstatic.com/steam/apps/${game.appid}/header.jpg`;
    const shortDescription = details?.short_description ?? "";
    const metacriticScore = details?.metacritic?.score ?? null;
    const releaseDate = details?.release_date?.date ?? null;
    const embedding = buildGameEmbedding(genres, tags);

    await db.insert(gamesTable).values({
      appId: game.appid,
      name: game.name,
      headerImageUrl,
      shortDescription,
      genres,
      tags,
      embedding,
      metacriticScore,
      releaseDate,
    }).onConflictDoUpdate({
      target: gamesTable.appId,
      set: { genres, tags, embedding, updatedAt: new Date() },
    });

    await db.insert(userGamesTable).values({
      steamId,
      appId: game.appid,
      name: game.name,
      playtimeForever: game.playtime_forever,
      playtime2Weeks: game.playtime_2weeks ?? null,
      imgIconUrl: game.img_icon_url
        ? `https://media.steampowered.com/steamcommunity/public/images/apps/${game.appid}/${game.img_icon_url}.jpg`
        : "",
      headerImageUrl,
      genres,
      tags,
    }).onConflictDoUpdate({
      target: [userGamesTable.steamId, userGamesTable.appId],
      set: {
        playtimeForever: game.playtime_forever,
        playtime2Weeks: game.playtime_2weeks ?? null,
        genres,
        tags,
        updatedAt: new Date(),
      },
    });
  }

  const preferenceVector = buildPreferenceVector(gamesWithPlaytime);

  await db.update(usersTable)
    .set({ preferenceVector, vectorUpdatedAt: new Date(), updatedAt: new Date() })
    .where(eq(usersTable.steamId, steamId));

  // Seed catalog: fetch popular games in user's top genres from SteamSpy
  // so there are non-owned games to recommend
  const genreCounts: Record<string, number> = {};
  for (const { genres } of gamesWithPlaytime) {
    for (const g of genres) genreCounts[g] = (genreCounts[g] ?? 0) + 1;
  }
  const topGenres = Object.entries(genreCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([g]) => g);

  const ownedSet = new Set(TOP_GAMES.map(g => g.appid));

  const catalogIds = new Set<number>();
  for (const genre of topGenres) {
    const spyGames = await getTopGamesByTag(genre, 40);
    for (const sg of spyGames) {
      if (!ownedSet.has(sg.appid)) catalogIds.add(sg.appid);
    }
  }

  const existingRows = await db.select({ appId: gamesTable.appId }).from(gamesTable);
  const existingIds = new Set(existingRows.map(r => r.appId));
  const newIds = [...catalogIds].filter(id => !existingIds.has(id)).slice(0, 60);

  if (newIds.length > 0) {
    req.log.info({ count: newIds.length }, "Seeding catalog with non-owned popular games");
    const catalogDetails = await getAppDetailsForMany(newIds, 5);
    for (const [appId, details] of catalogDetails.entries()) {
      const cGenres = extractGenresFromDetails(details);
      const cTags = extractTagsFromDetails(details);
      const embedding = buildGameEmbedding(cGenres, cTags);
      await db.insert(gamesTable).values({
        appId,
        name: details.name,
        headerImageUrl: details.header_image ?? `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/header.jpg`,
        shortDescription: details.short_description ?? "",
        genres: cGenres,
        tags: cTags,
        embedding,
        metacriticScore: details.metacritic?.score ?? null,
        releaseDate: details.release_date?.date ?? null,
      }).onConflictDoNothing();
    }
  }

  res.json({
    steamId,
    gamesImported: gamesWithPlaytime.length,
    vectorCalculated: true,
    message: `Successfully imported ${gamesWithPlaytime.length} games and calculated preference vector.`,
  });
});

router.get("/steam/library/:steamId", async (req, res): Promise<void> => {
  const params = GetLibraryParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const games = await db.select().from(userGamesTable)
    .where(eq(userGamesTable.steamId, params.data.steamId))
    .orderBy(userGamesTable.playtimeForever);

  if (games.length === 0) {
    res.status(404).json({ error: "Library not found. Please import your library first." });
    return;
  }

  res.json(games.map(g => ({
    appId: g.appId,
    name: g.name,
    playtimeForever: g.playtimeForever,
    playtime2Weeks: g.playtime2Weeks ?? null,
    imgIconUrl: g.imgIconUrl,
    headerImageUrl: g.headerImageUrl,
    genres: g.genres ?? [],
    tags: g.tags ?? [],
  })));
});

router.get("/games/stats/:steamId", async (req, res): Promise<void> => {
  const params = GetLibraryStatsParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const games = await db.select().from(userGamesTable)
    .where(eq(userGamesTable.steamId, params.data.steamId));

  if (games.length === 0) {
    res.json({
      totalGames: 0,
      totalPlaytimeHours: 0,
      topGenres: [],
      topTags: [],
      mostPlayedGames: [],
      averagePlaytimeHours: 0,
    });
    return;
  }

  const totalMinutes = games.reduce((s, g) => s + g.playtimeForever, 0);
  const totalHours = Math.round(totalMinutes / 60 * 10) / 10;
  const avgHours = Math.round(totalMinutes / games.length / 60 * 10) / 10;

  const genreCounts: Record<string, number> = {};
  const tagCounts: Record<string, number> = {};

  for (const g of games) {
    for (const genre of (g.genres ?? [])) {
      genreCounts[genre] = (genreCounts[genre] ?? 0) + 1;
    }
    for (const tag of (g.tags ?? [])) {
      tagCounts[tag] = (tagCounts[tag] ?? 0) + 1;
    }
  }

  const topGenres = Object.entries(genreCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name, count]) => ({ name, count }));

  const topTags = Object.entries(tagCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name, count]) => ({ name, count }));

  const mostPlayedGames = [...games]
    .sort((a, b) => b.playtimeForever - a.playtimeForever)
    .slice(0, 6)
    .map(g => ({
      appId: g.appId,
      name: g.name,
      playtimeForever: g.playtimeForever,
      playtime2Weeks: g.playtime2Weeks ?? null,
      imgIconUrl: g.imgIconUrl,
      headerImageUrl: g.headerImageUrl,
      genres: g.genres ?? [],
      tags: g.tags ?? [],
    }));

  res.json({ totalGames: games.length, totalPlaytimeHours: totalHours, topGenres, topTags, mostPlayedGames, averagePlaytimeHours: avgHours });
});

export default router;
