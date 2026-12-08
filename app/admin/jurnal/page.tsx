"use client";

import { useEffect, useState } from "react";
import { Pager } from "@/components/AdminShell";
import { admin, fmtDate, type AuditRow, type Paged } from "@/lib/admin";

const ACTIONS: Record<string, string> = {
  "book.create": "Kitob qo'shdi",
  "book.update": "Kitobni tahrirladi",
  "book.hide": "Kitobni yashirdi",
  "book.show": "Kitobni o'yinga qaytardi",
  "book.merge": "Kitoblarni birlashtirdi",
  "book.delete": "Kitobni o'chirdi",
  "excerpt.create": "Parcha qo'shdi",
  "excerpt.update": "Parchani tahrirladi",
  "excerpt.hide": "Parchani yashirdi",
  "excerpt.show": "Parchani o'yinga qaytardi",
  "excerpt.delete": "Parchani o'chirdi",
  "summary.create": "Xulosa qo'shdi",
  "summary.update": "Xulosani tahrirladi",
  "summary.hide": "Xulosani yashirdi",
  "summary.show": "Xulosani qayta ko'rsatdi",
  "summary.delete": "Xulosani o'chirdi",
  "summary.import": "Excel'dan xulosalar yukladi",
  import: "Excel'dan import qildi",
  "catalog.import": "Katalogni yukladi",
  "user.list": "Toifani o'zgartirdi",
  "user.block": "Foydalanuvchini blokladi",
  "user.unblock": "Blokdan chiqardi",
  "user.role": "Rolni o'zgartirdi",
  "user.reset_password": "Parolni tiklab berdi",
  "user.unlock": "Qulfni ochdi",
};

const FILTERS = [
  { v: "all", l: "Hammasi" },
  { v: "book", l: "Kitoblar" },
  { v: "excerpt", l: "Parchalar" },
  { v: "summary", l: "Xulosalar" },
  { v: "import", l: "Import" },
  { v: "user", l: "Foydalanuvchilar" },
];

const KEYS: Record<string, string> = {
  title: "nomi", author: "muallif", is_active: "o'yinda", text: "matn", book_id: "kitob", role: "rol",
  from: "qaysi", into: "qayerga", moved: "ko'chirildi", duplicates: "takroriy", file: "fayl",
  new_books: "yangi kitob", genre: "janr", aliases: "muqobil nomlar", in_mutolaa: "Mutolaa", lists: "ro'yxatlar",
  list_code: "toifa", books: "kitoblar", renamed: "qayta nomlandi", new_excerpts: "yangi parcha", skipped: "o'tkazildi", already_in_db: "bazada bor",
  new_summaries: "yangi xulosa", body: "matn", source: "manba", position: "tartib", answer: "javob", answers: "javobli", answers_updated: "javob qo'shildi",
};

function describe(d: Record<string, unknown>) {
  const fmt = (v: unknown) => (typeof v === "boolean" ? (v ? "ha" : "yo'q") : v === null ? "—" : String(v));
  const subject = (d.user ?? d.title ?? d.book) as string | undefined;
  const parts = Object.entries(d)
    .filter(([k]) => !["user", "title", "book"].includes(k) || Array.isArray(d[k]))
    .map(([k, v]) => (Array.isArray(v) ? `${KEYS[k] ?? k}: ${fmt(v[0])} → ${fmt(v[1])}` : `${KEYS[k] ?? k}: ${fmt(v)}`));
  return { subject, parts };
}

export default function AuditPage() {
  const [entity, setEntity] = useState("all");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<AuditRow> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    admin.audit({ entity, page }).then(setData).catch((e) => setError(e.message));
  }, [entity, page]);

  return (
    <div className="panel">
      <div className="tabs inline wrap">
        {FILTERS.map((f) => (
          <button key={f.v} className={entity === f.v ? "tab active" : "tab"} onClick={() => { setEntity(f.v); setPage(1); }}>
            {f.l}
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      {data && data.rows.length === 0 && <p className="muted">Hali yozuv yo&apos;q.</p>}
      <ul className="audit-list">
        {data?.rows.map((r) => {
          const { subject, parts } = describe(r.details);
          return (
            <li key={r.id}>
              <span className="muted small nowrap">{fmtDate(r.created_at)}</span>
              <div>
                <b>{r.actor_name}</b> — {ACTIONS[r.action] ?? r.action}
                {subject && <>: «{subject}»</>}
                {parts.length > 0 && <div className="muted small">{parts.join(" · ")}</div>}
              </div>
            </li>
          );
        })}
      </ul>
      {data && <Pager page={data.page} total={data.total} size={data.page_size} onPage={setPage} />}
    </div>
  );
}
