export type Option = { book_id: number; title: string };
// kind: "book" — parcha qaysi asardan; "answer" — parcha ichidagi savolga javob (faqat yozma javobda)
export type ItemKind = "book" | "answer";
export type Item = { position: number; kind?: ItemKind; excerpt: string; options: Option[] };
export type Mode = "practice" | "timed";
export type Round = {
  round_id: string;
  mode: Mode;
  focus?: boolean;
  time_limit_ms: number | null;
  items: Item[];
};
export type MatchKind = "exact" | "typo" | "partial" | "ambiguous" | "wrong" | "empty";
export type AnswerResult = {
  is_correct: boolean;
  late: boolean;
  match: MatchKind | null;
  correct_book_id: number;
  kind?: ItemKind;
  correct_title: string; // "answer" turida — savolning javobi
};
export type LeaderRow = { display_name: string; best_score: number; rounds_played: number };
export type Role = "user" | "admin";
export type Player = {
  id: string;
  first_name: string;
  last_name: string;
  phone: string;
  email: string;
  login: string;
  role: Role;
  list_code: string | null; // tanlov va toifa (bir marta tanlanadi)
};
export type BookList = { code: string; contest: string; title: string; books: number; books_with_excerpts: number };
export type SummaryBook = { id: number; title: string; author: string | null; genre: string | null; position: number | null; summaries: number };
export type Summary = { id: number; title: string | null; body: string; source: string | null };

export type CatalogBook = {
  id: number;
  title: string;
  author: string | null;
  genre: string | null;
  in_mutolaa: boolean;
  position: number | null;
  excerpts: number;
  summaries: number;
};
export type WeakBook = { id: number; title: string; author: string | null; asked: number; wrong: number; correct_pct: number };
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
  register: (b: { first_name: string; last_name: string; phone: string; email: string; login: string; password: string; list_code: string }) =>
    call<{ player: Player }>("/auth/register", post(b)),
  login: (login: string, password: string) => call<{ player: Player }>("/auth/login", post({ login, password })),
  changePassword: (current_password: string, new_password: string) =>
    call<{ ok: boolean }>("/auth/change-password", post({ current_password, new_password })),
  logout: () => call<{ ok: boolean }>("/auth/logout", post()),
  stats: () => call<Stats>("/me/stats"),

  createRound: (mode: Mode, focus = false, list_code?: string) => call<Round>("/rounds", post({ mode, focus, list_code })),
  answer: (roundId: string, b: { position: number; book_id?: number; text?: string; time_ms: number }) =>
    call<AnswerResult>(`/rounds/${roundId}/answer`, post(b)),
  finish: (roundId: string) => call<{ score: number; total: number; mode: Mode }>(`/rounds/${roundId}/finish`, post()),
  leaderboard: (list: string, mode: Mode) => call<{ rows: LeaderRow[] }>(`/leaderboard?list=${encodeURIComponent(list)}&mode=${mode}`),
  lists: () => call<{ rows: BookList[] }>("/lists"),
  chooseList: (list_code: string) => call<{ player: Player }>("/me/list", post({ list_code })),
  catalog: (list: string) =>
    call<{ list: { code: string; contest: string; title: string }; rows: CatalogBook[] }>(`/catalog?list=${encodeURIComponent(list)}`),
  weakBooks: () => call<{ rows: WeakBook[] }>("/me/weak-books"),
  summaryBooks: (list: string) =>
    call<{ list: { code: string; contest: string; title: string }; rows: SummaryBook[]; books_in_list: number }>(
      `/summaries?list=${encodeURIComponent(list)}`,
    ),
  bookSummaries: (bookId: number) =>
    call<{ book: { id: number; title: string; author: string | null; genre: string | null }; rows: Summary[] }>(
      `/books/${bookId}/summaries`,
    ),
};
