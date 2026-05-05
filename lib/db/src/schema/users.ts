import { pgTable, text, timestamp, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const usersTable = pgTable("users", {
  steamId: text("steam_id").primaryKey(),
  personaName: text("persona_name").notNull(),
  avatarUrl: text("avatar_url").notNull().default(""),
  profileUrl: text("profile_url").notNull().default(""),
  realName: text("real_name"),
  countryCode: text("country_code"),
  preferenceVector: real("preference_vector").array(),
  vectorUpdatedAt: timestamp("vector_updated_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertUserSchema = createInsertSchema(usersTable).omit({ createdAt: true, updatedAt: true });
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof usersTable.$inferSelect;
