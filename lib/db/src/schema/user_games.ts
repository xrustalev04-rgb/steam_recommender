import { pgTable, integer, text, timestamp, primaryKey } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const userGamesTable = pgTable("user_games", {
  steamId: text("steam_id").notNull(),
  appId: integer("app_id").notNull(),
  name: text("name").notNull(),
  playtimeForever: integer("playtime_forever").notNull().default(0),
  playtime2Weeks: integer("playtime_2weeks"),
  imgIconUrl: text("img_icon_url").notNull().default(""),
  headerImageUrl: text("header_image_url").notNull().default(""),
  genres: text("genres").array().notNull().default([]),
  tags: text("tags").array().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [
  primaryKey({ columns: [t.steamId, t.appId] }),
]);

export const insertUserGameSchema = createInsertSchema(userGamesTable).omit({ createdAt: true, updatedAt: true });
export type InsertUserGame = z.infer<typeof insertUserGameSchema>;
export type UserGame = typeof userGamesTable.$inferSelect;
