import type { SteamOwnedGame, SteamAppDetails } from "./steam";

const GENRE_INDEX: Record<string, number> = {
  "Action": 0,
  "Adventure": 1,
  "RPG": 2,
  "Role-Playing Games (RPG)": 2,
  "Strategy": 3,
  "Simulation": 4,
  "Puzzle": 5,
  "Racing": 6,
  "Sports": 7,
  "Horror": 8,
  "Shooter": 9,
  "Platformer": 10,
  "Casual": 11,
  "Indie": 12,
  "Multiplayer": 13,
  "Co-op": 14,
  "Cooperative": 14,
  "Open World": 15,
  "Survival": 16,
  "Roguelike": 17,
  "Roguelite": 17,
  "Turn-Based": 18,
  "Turn-Based Strategy": 18,
  "Real-Time": 19,
  "Real-Time Strategy": 19,
  "Card Game": 20,
  "Stealth": 21,
  "Fighting": 22,
  "MOBA": 23,
  "Battle Royale": 24,
  "Visual Novel": 25,
  "Management": 26,
  "City Builder": 27,
};

const VECTOR_DIM = 28;

export function buildGameEmbedding(genres: string[], tags: string[]): number[] {
  const vec = new Array<number>(VECTOR_DIM).fill(0);

  const allTerms = [...genres, ...tags];
  for (const term of allTerms) {
    const normalised = term.trim();
    if (normalised in GENRE_INDEX) {
      vec[GENRE_INDEX[normalised]] += 1;
    }
    for (const [key, idx] of Object.entries(GENRE_INDEX)) {
      if (normalised.toLowerCase().includes(key.toLowerCase()) || key.toLowerCase().includes(normalised.toLowerCase())) {
        vec[idx] = Math.max(vec[idx], 0.5);
      }
    }
  }

  return normalise(vec);
}

export interface GameWithPlaytime {
  game: SteamOwnedGame;
  details: SteamAppDetails | null;
  genres: string[];
  tags: string[];
}

export function buildPreferenceVector(games: GameWithPlaytime[]): number[] {
  if (games.length === 0) return new Array<number>(VECTOR_DIM).fill(0);

  const totalPlaytime = games.reduce((sum, g) => sum + g.game.playtime_forever, 0);
  const accum = new Array<number>(VECTOR_DIM).fill(0);

  for (const { game, genres, tags } of games) {
    const embedding = buildGameEmbedding(genres, tags);
    const weight = totalPlaytime > 0
      ? (game.playtime_forever / totalPlaytime) * 0.7 + (1 / games.length) * 0.3
      : 1 / games.length;

    for (let i = 0; i < VECTOR_DIM; i++) {
      accum[i] += embedding[i] * weight;
    }
  }

  return normalise(accum);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;

  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }

  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  if (denom === 0) return 0;
  return dot / denom;
}

function normalise(vec: number[]): number[] {
  const mag = Math.sqrt(vec.reduce((s, v) => s + v * v, 0));
  if (mag === 0) return vec;
  return vec.map(v => v / mag);
}

export function extractGenresFromDetails(details: SteamAppDetails | null): string[] {
  if (!details?.genres) return [];
  return details.genres.map(g => g.description);
}

export function extractTagsFromDetails(details: SteamAppDetails | null): string[] {
  if (!details?.categories) return [];
  return details.categories.map(c => c.description);
}
