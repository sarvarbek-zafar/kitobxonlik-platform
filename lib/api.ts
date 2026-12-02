export type Option = { book_id: number; title: string };
export type Item = { position: number; excerpt: string; options: Option[] };
export type Round = {
  round_id: string;
  player_id: string;
  mode: "practice" | "timed";
  time_limit_ms: number | null;
  items: Item[];
};
export type AnswerResult = {
  is_correct: boolean;
  late: boolean;
  correct_book_id: number;
  correct_title: string;
};
export type LeaderRow = { display_name: string; best_score: number; rounds_played: number };

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/py${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.detail ?? `Xatolik (${res.status})`);
  return data as T;
}

export const api = {
  createRound: (body: { display_name: string; player_id?: string | null; mode: Round["mode"] }) =>
    call<Round>("/rounds", { method: "POST", body: JSON.stringify(body) }),
  answer: (roundId: string, body: { position: number; book_id: number; time_ms: number }) =>
    call<AnswerResult>(`/rounds/${roundId}/answer`, { method: "POST", body: JSON.stringify(body) }),
  finish: (roundId: string) =>
    call<{ score: number; total: number; mode: string }>(`/rounds/${roundId}/finish`, { method: "POST" }),
  leaderboard: (mode: Round["mode"]) => call<{ rows: LeaderRow[] }>(`/leaderboard?mode=${mode}`),
};

// Brauzerda saqlanadigan o'yinchi ma'lumotlari (login qo'shilguncha)
const KEY = "kitobxon.player";
export function loadPlayer(): { id: string | null; name: string } {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return { id: v.id ?? null, name: v.name ?? "" };
  } catch {
    return { id: null, name: "" };
  }
}
export function savePlayer(id: string | null, name: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ id, name }));
  } catch {}
}
