# Steam Game Recommendation System

## Overview

A full-stack Steam game recommendation system that analyzes your playtime history and surfaces games you'll love using cosine similarity on preference vectors.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Frontend**: React + Vite, TailwindCSS v4, shadcn/ui
- **Routing**: wouter
- **State**: Context API (SteamContext)
- **Charts**: Recharts

## Architecture

### Backend (Express + TypeScript)
- **Steam Web API integration**: GetPlayerSummaries, GetOwnedGames, Store API for game details
- **VectorEngine** (`artifacts/api-server/src/lib/vector-engine.ts`): 28-dimension genre/tag vectors, cosine similarity, preference vector calculation weighted by playtime
- **Routes**: `/api/steam/profile/:steamId`, `/api/steam/import/:steamId`, `/api/steam/library/:steamId`, `/api/recommendations/:steamId`, `/api/favorites`, `/api/games/stats/:steamId`, `/api/games/genres`

### Frontend (React + Vite)
- **Entry page**: Steam ID input at `/`
- **Dashboard** (`/dashboard/:steamId`): Library stats, genre chart, most played games, "Sync Library" button
- **Recommendations** (`/recommendations/:steamId`): GameCard grid with match scores, genre filters
- **Favorites** (`/favorites/:steamId`): Saved games grid

### Database Schema
- `users`: Steam profiles + preference vectors (float[])
- `games`: Game embeddings (float[]), genres, tags, metadata
- `user_games`: User's library with playtime
- `favorites`: Saved games per user

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)

## Important Notes

- After running codegen, manually fix `lib/api-zod/src/index.ts` to only export `./generated/api` (codegen regenerates it with stale references)
- Steam API key stored as `STEAM_API_KEY` secret
- Import process fetches top 50 games by playtime, enriches with Store API details (genres, tags), builds preference vector
- Vector dimension = 28 (genre/tag categories)

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.
