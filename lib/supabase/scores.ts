import { createClient } from "./client";

export interface GameRow {
  id: string;
  title: string;
  category: string;
}

export interface LeaderboardRow {
  rank: number;
  name: string;
  score: number;
  achievedAt: string; // ISO
}

export interface PlayerBest {
  rank: number;
  score: number;
  achievedAt: string; // ISO
}

export async function fetchGames(): Promise<GameRow[]> {
  const { data, error } = await createClient()
    .from("games")
    .select("id, title, category")
    .order("sort_order", { ascending: true });
  if (error) throw error;
  return data;
}

export async function fetchLeaderboard(
  gameId: string,
  limit = 12,
): Promise<LeaderboardRow[]> {
  const { data, error } = await createClient().rpc("leaderboard", {
    p_game: gameId,
    p_limit: limit,
  });
  if (error) throw error;
  return data.map((row) => ({
    rank: row.rank,
    name: row.name,
    score: row.score,
    achievedAt: row.achieved_at,
  }));
}

export async function fetchPlayerBest(
  gameId: string,
  name: string,
): Promise<PlayerBest | null> {
  const { data, error } = await createClient().rpc("player_best", {
    p_game: gameId,
    p_name: name,
  });
  if (error) throw error;
  const row = data[0];
  if (!row) return null;
  return {
    rank: row.rank,
    score: row.score,
    achievedAt: row.achieved_at,
  };
}

export async function insertScore(entry: {
  gameId: string;
  name: string;
  score: number;
}): Promise<boolean> {
  try {
    const { error } = await createClient().from("scores").insert({
      game_id: entry.gameId,
      name: entry.name,
      score: entry.score,
    });
    return !error;
  } catch {
    return false;
  }
}
