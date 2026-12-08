import { ApiError, call, type Role } from "./api";

export type Paged<T> = { rows: T[]; total: number; page: number; page_size: number };

export type AdminBook = {
  id: number;
  title: string;
  author: string | null;
  genre: string | null;
  aliases: string[];
  in_mutolaa: boolean;
  lists: string[];
  is_active: boolean;
  created_at: string;
  excerpts: number;
  active_excerpts: number;
  summaries: number;
  used: boolean;
};

export type AdminExcerpt = {
  id: number;
  book_id: number;
  book: string;
  text: string;
  source: string | null;
  created_at: string;
  updated_at: string | null;
  is_active: boolean;
  question_id: number | null;
  answer: string | null; // bo'lsa — parchadagi savolning javobi
  answer_alts: string[] | null;
  asked: number;
  correct: number;
};

export type AdminUser = {
  id: string;
  first_name: string;
  last_name: string;
  login: string;
  phone: string;
  email: string;
  role: Role;
  list_code: string | null;
  list_chosen_at: string | null;
  blocked_at: string | null;
  created_at: string;
  locked: boolean;
  rounds: number;
  best_test: number | null;
  best_written: number | null;
  last_played: string | null;
};

export type AuditRow = {
  id: number;
  actor_name: string;
  action: string;
  entity: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
};

export type AdminStats = {
  totals: {
    players: number;
    blocked: number;
    active_7d: number;
    books: number;
    books_hidden: number;
    excerpts: number;
    excerpts_hidden: number;
    rounds_test: number;
    rounds_written: number;
    answers: number;
    correct_pct: number | null;
  };
  daily: { day: string; rounds: number; players: number }[];
  hardest: { id: number; book: string; excerpt: string; asked: number; correct_pct: number }[];
  books: { book: string; asked: number; correct_pct: number | null }[];
};

export type CatalogSummary = {
  rows: number;
  books: number;
  new_books: number;
  matched: number;
  renamed: { from: string; to: string }[];
  lists: { code: string; contest: string; title: string; books: number; removed: number }[];
  problems: { row: number; reason: string }[];
  problem_count: number;
  sample: { title: string; author: string; action: string; lists: string[] }[];
  committed: boolean;
};

export type ImportSummary = {
  header: string[];
  excerpt_col: number;
  title_col: number;
  answer_col: number | null;
  rows: number;
  valid: number;
  skipped: { row: number; reason: string }[];
  skipped_count: number;
  already_in_db: number;
  new_excerpts: number;
  new_books: number;
  answers: number;
  answers_updated: number;
  books: { title: string; new: boolean; excerpts: number; new_excerpts: number; similar?: string[] }[];
  sample: { row: number; title: string; text: string; answer: string | null }[];
  committed: boolean;
};

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

function qs(params: Record<string, string | number | boolean | null | undefined>) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") u.set(k, String(v));
  const s = u.toString();
  return s ? `?${s}` : "";
}

export type AdminSummary = {
  id: number;
  book_id: number;
  book: string;
  title: string | null;
  body: string;
  source: string | null;
  position: number;
  is_active: boolean;
  created_at: string;
  updated_at: string | null;
  book_summaries: number;
};

export type SummaryImport = {
  header: string[];
  book_col: number;
  body_col: number;
  title_col: number | null;
  source_col: number | null;
  rows: number;
  valid: number;
  new_summaries: number;
  already_in_db: number;
  skipped: { row: number; reason: string }[];
  skipped_count: number;
  unknown_books: { title: string; rows: number; similar: string[] }[];
  create_books: boolean;
  books: { title: string; new: number }[];
  sample: { row: number; book: string; title: string | null; text: string }[];
  committed: boolean;
};

export type SummaryDraft = { book_id?: number; title?: string; body?: string; source?: string; position?: number; is_active?: boolean };

export const admin = {
  stats: () => call<AdminStats>("/admin/stats"),

  books: (q?: string, list?: string) => call<{ rows: AdminBook[] }>(`/admin/books${qs({ q, list })}`),
  createBook: (b: { title: string; author?: string }) => call<AdminBook>("/admin/books", json("POST", b)),
  updateBook: (
    id: number,
    b: { title?: string; author?: string; genre?: string; aliases?: string[]; in_mutolaa?: boolean; lists?: string[]; is_active?: boolean },
  ) =>
    call<AdminBook>(`/admin/books/${id}`, json("PATCH", b)),
  mergeBook: (id: number, into_id: number) =>
    call<{ ok: boolean; moved: number; duplicates: number }>(`/admin/books/${id}/merge`, json("POST", { into_id })),
  deleteBook: (id: number) => call<{ ok: boolean }>(`/admin/books/${id}`, json("DELETE")),

  excerpts: (p: { q?: string; book_id?: number | null; status?: string; page?: number }) =>
    call<Paged<AdminExcerpt>>(`/admin/excerpts${qs(p)}`),
  createExcerpt: (b: { book_id: number; text: string; answer?: string }) => call<AdminExcerpt>("/admin/excerpts", json("POST", b)),
  updateExcerpt: (id: number, b: { book_id?: number; text?: string; answer?: string; is_active?: boolean }) =>
    call<AdminExcerpt>(`/admin/excerpts/${id}`, json("PATCH", b)),
  deleteExcerpt: (id: number) => call<{ ok: boolean }>(`/admin/excerpts/${id}`, json("DELETE")),

  summaries: (p: { q?: string; book_id?: number | null; status?: string; page?: number }) =>
    call<Paged<AdminSummary>>(`/admin/summaries${qs(p)}`),
  createSummary: (b: SummaryDraft & { book_id: number; body: string }) => call<AdminSummary>("/admin/summaries", json("POST", b)),
  updateSummary: (id: number, b: SummaryDraft) => call<AdminSummary>(`/admin/summaries/${id}`, json("PATCH", b)),
  deleteSummary: (id: number) => call<{ ok: boolean }>(`/admin/summaries/${id}`, json("DELETE")),
  importSummaries: (file: File, opts: { commit: boolean; create_books?: boolean; book_col?: number; body_col?: number }) =>
    upload<SummaryImport>("/admin/summary-import", file, opts),

  /** Excel faylni xom holda yuboradi (multipart emas): commit=false — oldindan ko'rish. */
  importFile: (file: File, opts: { commit: boolean; excerpt_col?: number; title_col?: number }) =>
    upload<ImportSummary>("/admin/import", file, opts),
  importCatalog: (file: File, commit: boolean) => upload<CatalogSummary>("/admin/catalog-import", file, { commit }),

  users: (p: { q?: string; role?: string; status?: string; page?: number }) =>
    call<Paged<AdminUser>>(`/admin/users${qs(p)}`),
  updateUser: (id: string, b: { role?: Role; blocked?: boolean; unlock?: boolean; list_code?: string }) =>
    call<AdminUser>(`/admin/users/${id}`, json("PATCH", b)),
  resetPassword: (id: string) => call<{ temp_password: string }>(`/admin/users/${id}/reset-password`, json("POST")),

  audit: (p: { entity?: string; page?: number }) => call<Paged<AuditRow>>(`/admin/audit${qs(p)}`),
};

async function upload<T>(path: string, file: File, opts: Record<string, string | number | boolean | undefined>): Promise<T> {
  const res = await fetch(`/api/py${path}${qs({ ...opts, filename: file.name })}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/octet-stream" },
    body: await file.arrayBuffer(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const d = (data as { detail?: unknown }).detail;
    throw new ApiError(typeof d === "string" ? d : `Xatolik yuz berdi (${res.status})`, res.status);
  }
  return data as T;
}

export const fmtDate = (s: string | null, time = true) =>
  s
    ? new Date(s).toLocaleString("uz-UZ", time ? { dateStyle: "short", timeStyle: "short" } : { dateStyle: "short" })
    : "—";
