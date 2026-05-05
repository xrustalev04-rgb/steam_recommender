import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { favoritesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import {
  GetFavoritesQueryParams,
  AddFavoriteParams,
  AddFavoriteBody,
  RemoveFavoriteParams,
  RemoveFavoriteBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/favorites", async (req, res): Promise<void> => {
  const query = GetFavoritesQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const favorites = await db.select().from(favoritesTable)
    .where(eq(favoritesTable.steamId, query.data.steamId))
    .orderBy(favoritesTable.addedAt);

  res.json(favorites.map(f => ({
    id: f.id,
    steamId: f.steamId,
    gameId: f.gameId,
    gameName: f.gameName,
    headerImageUrl: f.headerImageUrl,
    genres: f.genres ?? [],
    addedAt: f.addedAt.toISOString(),
  })));
});

router.post("/favorites/:gameId", async (req, res): Promise<void> => {
  const params = AddFavoriteParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const body = AddFavoriteBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const existing = await db.select({ id: favoritesTable.id })
    .from(favoritesTable)
    .where(and(
      eq(favoritesTable.steamId, body.data.steamId),
      eq(favoritesTable.gameId, params.data.gameId),
    ));

  if (existing.length > 0) {
    res.status(409).json({ error: "Game already in favorites" });
    return;
  }

  const [inserted] = await db.insert(favoritesTable).values({
    steamId: body.data.steamId,
    gameId: params.data.gameId,
    gameName: body.data.gameName,
    headerImageUrl: body.data.headerImageUrl,
    genres: body.data.genres,
  }).returning();

  res.status(201).json({
    id: inserted.id,
    steamId: inserted.steamId,
    gameId: inserted.gameId,
    gameName: inserted.gameName,
    headerImageUrl: inserted.headerImageUrl,
    genres: inserted.genres ?? [],
    addedAt: inserted.addedAt.toISOString(),
  });
});

router.delete("/favorites/:gameId", async (req, res): Promise<void> => {
  const params = RemoveFavoriteParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const body = RemoveFavoriteBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const deleted = await db.delete(favoritesTable)
    .where(and(
      eq(favoritesTable.steamId, body.data.steamId),
      eq(favoritesTable.gameId, params.data.gameId),
    ))
    .returning();

  if (deleted.length === 0) {
    res.status(404).json({ error: "Favorite not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
