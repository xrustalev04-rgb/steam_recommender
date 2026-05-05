import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { usersTable, gamesTable, userGamesTable, favoritesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  GetRecommendationsParams,
  GetRecommendationsQueryParams,
  GetAvailableGenresResponse,
} from "@workspace/api-zod";
import { cosineSimilarity } from "../lib/vector-engine";

const router: IRouter = Router();

router.get("/recommendations/:steamId", async (req, res): Promise<void> => {
  const params = GetRecommendationsParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const query = GetRecommendationsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const { steamId } = params.data;
  const { limit, genres: genreFilter, tags: tagFilter, minScore } = query.data;

  const [user] = await db.select().from(usersTable).where(eq(usersTable.steamId, steamId));
  if (!user) {
    res.status(404).json({ error: "User not found. Please import your Steam library first." });
    return;
  }

  if (!user.preferenceVector || user.preferenceVector.length === 0) {
    res.status(404).json({ error: "No preference vector found. Please import your library first." });
    return;
  }

  const userGamesList = await db.select({ appId: userGamesTable.appId })
    .from(userGamesTable)
    .where(eq(userGamesTable.steamId, steamId));
  const ownedAppIds = new Set(userGamesList.map(g => g.appId));

  const userFavorites = await db.select({ gameId: favoritesTable.gameId })
    .from(favoritesTable)
    .where(eq(favoritesTable.steamId, steamId));
  const favoriteIds = new Set(userFavorites.map(f => f.gameId));

  const allGames = await db.select().from(gamesTable);

  const filterGenres = genreFilter ? genreFilter.split(",").map(s => s.trim().toLowerCase()) : [];
  const filterTags = tagFilter ? tagFilter.split(",").map(s => s.trim().toLowerCase()) : [];

  const prefVec = user.preferenceVector as number[];

  const scored = allGames
    .filter(game => !ownedAppIds.has(game.appId))
    .filter(game => {
      if (filterGenres.length === 0) return true;
      return (game.genres ?? []).some(g => filterGenres.includes(g.toLowerCase()));
    })
    .filter(game => {
      if (filterTags.length === 0) return true;
      return (game.tags ?? []).some(t => filterTags.includes(t.toLowerCase()));
    })
    .map(game => {
      const embedding = game.embedding as number[] | null;
      const score = embedding && embedding.length > 0
        ? cosineSimilarity(prefVec, embedding)
        : 0;
      return { game, score };
    })
    .filter(({ score }) => minScore == null || score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  const recommendations = scored.map(({ game, score }) => ({
    appId: game.appId,
    name: game.name,
    headerImageUrl: game.headerImageUrl || `https://cdn.akamai.steamstatic.com/steam/apps/${game.appId}/header.jpg`,
    shortDescription: game.shortDescription || "",
    genres: game.genres ?? [],
    tags: game.tags ?? [],
    matchScore: Math.round(score * 100) / 100,
    isFavorite: favoriteIds.has(game.appId),
    metacriticScore: game.metacriticScore ?? null,
    releaseDate: game.releaseDate ?? null,
  }));

  res.json({
    steamId,
    recommendations,
    totalFound: recommendations.length,
    vectorAge: user.vectorUpdatedAt?.toISOString() ?? null,
  });
});

router.get("/games/genres", async (_req, res): Promise<void> => {
  const games = await db.select({ genres: gamesTable.genres, tags: gamesTable.tags }).from(gamesTable);

  const genreSet = new Set<string>();
  const tagSet = new Set<string>();

  for (const game of games) {
    for (const g of (game.genres ?? [])) genreSet.add(g);
    for (const t of (game.tags ?? [])) tagSet.add(t);
  }

  const result = GetAvailableGenresResponse.parse({
    genres: Array.from(genreSet).sort(),
    tags: Array.from(tagSet).sort(),
  });

  res.json(result);
});

export default router;
