export type Option = { book_id: number; title: string };
export type Item = { position: number; excerpt: string; options: Option[] };
export type Mode = "practice" | "timed";
export type Round = {
  round_id: string;
  mode: Mode;
  time_limit_ms: number | null;
  items: Item[];
};
export type MatchKind = "exact" | "typo" | "partial" | "ambiguous" | "wrong" | "empty";
export type AnswerResult = {
  is_correct: boolean;
  late: boolean;
  match: MatchKind | null;
  correct_book_id: number;
  correct_title: string;
};
export type LeaderRow = { display_name: string; best_score: number; rounds_played: number };
export type Role = "user" | "admin";
export type Player = { id: string; first_name: string; last_name: string; phone: string; email: string; login: string; role: Role };
export type Stats = {
  summary: { rounds: number; correct: number; total: number; best_timed: number };
  recent: { mode: Mode; score: number; total: number; finished_at: string }[];
};

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

function detail(d: unknown, status: number): string {
  const v = (d as { detail?: unknown })?.detail;
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return "Ma'lumotlar to'liq yoki to'g'ri kiritilmagan";
  return `Xatolik yuz berdi (${status})`;
}

export async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/py${path}`, {
    credentials: "same-origin",
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(detail(data, res.status), res.status);
  return data as T;
}

const post = (body?: unknown): RequestInit => ({
  method: "POST",
  body: body === undefined ? undefined : JSON.stringify(body),
});

export const api = {
  me: () => call<{ player: Player | null }>("/auth/me"),
  register: (b: { first_name: string; last_name: string; phone: string; email: string; login: string; password: string }) =>
    call<{ player: Player }>("/auth/register", post(b)),
  login: (login: string, password: string) => call<{ player: Player }>("/auth/login", post({ login, password })),
  changePassword: (current_password: string, new_password: string) =>
    call<{ ok: boolean }>("/auth/change-password", post({ current_password, new_password })),
  logout: () => call<{ ok: boolean }>("/auth/logout", post()),
  stats: () => call<Stats>("/me/stats"),

  createRound: (mode: Mode) => call<Round>("/rounds", post({ mode })),
  answer: (roundId: string, b: { position: number; book_id?: number; text?: string; time_ms: number }) =>
    call<AnswerResult>(`/rounds/${roundId}/answer`, post(b)),
  finish: (roundId: string) => call<{ score: number; total: number; mode: Mode }>(`/rounds/${roundId}/finish`, post()),
  leaderboard: (mode: Mode) => call<{ rows: LeaderRow[] }>(`/leaderboard?mode=${mode}`),
};
