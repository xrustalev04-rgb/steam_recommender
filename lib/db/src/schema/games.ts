import { pgTable, integer, text, real, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const gamesTable = pgTable("games", {
  appId: integer("app_id").primaryKey(),
  name: text("name").notNull(),
  headerImageUrl: text("header_image_url").notNull().default(""),
  shortDescription: text("short_description").notNull().default(""),
  genres: text("genres").array().notNull().default([]),
  tags: text("tags").array().notNull().default([]),
  embedding: real("embedding").array(),
  metacriticScore: integer("metacritic_score"),
  releaseDate: text("release_date"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertGameSchema = createInsertSchema(gamesTable).omit({ createdAt: true, updatedAt: true });
export type InsertGame = z.infer<typeof insertGameSchema>;
export type Game = typeof gamesTable.$inferSelect;
