"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Flash, Pager } from "@/components/AdminShell";
import { admin, fmtDate, type AdminBook, type AdminSummary, type Paged } from "@/lib/admin";

type Msg = { ok: boolean; text: string } | null;
type Draft = { id: number | null; book_id: number | ""; title: string; body: string; source: string; position: number };

const PREVIEW = 420;

export default function SummariesPage() {
  const [books, setBooks] = useState<AdminBook[]>([]);
  const [data, setData] = useState<Paged<AdminSummary> | null>(null);
  const [q, setQ] = useState("");
  const [bookId, setBookId] = useState<number | "">("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [msg, setMsg] = useState<Msg>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);

  // /admin/xulosalar?book=5 — Kitoblar sahifasidan kelganda filtr
  useEffect(() => {
    const b = new URLSearchParams(window.location.search).get("book");
    if (b) setBookId(Number(b));
    setReady(true);
    admin.books().then((r) => setBooks(r.rows)).catch(() => {});
  }, []);

  const load = useCallback(() => {
    if (!ready) return;
    admin
      .summaries({ q, book_id: bookId === "" ? null : bookId, status, page })
      .then(setData)
      .catch((e) => setMsg({ ok: false, text: e.message }));
  }, [q, bookId, status, page, ready]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  async function run(fn: () => Promise<string>) {
    setBusy(true);
    try {
      setMsg({ ok: true, text: await fn() });
      load();
      return true;
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
      return false;
    } finally {
      setBusy(false);
    }
  }

  function edit(d: Draft) {
    setDraft(d);
    setTimeout(() => editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }

  const filter = (f: () => void) => {
    f();
    setPage(1);
  };

  const toggle = (id: number) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <>
      {draft ? (
        <div className="panel" ref={editorRef}>
          <h2 className="h3">{draft.id ? "Xulosani tahrirlash" : "Yangi xulosa"}</h2>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (draft.book_id === "") return;
              const body = {
                book_id: draft.book_id as number,
                title: draft.title.trim(),
                body: draft.body,
                source: draft.source.trim(),
              };
              const ok = await run(async () => {
                if (draft.id) {
                  await admin.updateSummary(draft.id, { ...body, position: draft.position });
                  return "Xulosa saqlandi";
                }
                await admin.createSummary(body);
                return "Xulosa qo'shildi";
              });
              if (ok) setDraft(null);
            }}
          >
            <label className="field">
              Kitob
              <select value={draft.book_id} onChange={(e) => setDraft({ ...draft, book_id: e.target.value ? Number(e.target.value) : "" })} required>
                <option value="">— kitobni tanlang —</option>
                {books.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                    {b.summaries ? ` (${b.summaries} xulosa)` : ""}
                    {b.is_active ? "" : " (yashirin)"}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Sarlavha (ixtiyoriy)
              <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={200} placeholder="masalan: Qisqa mazmun, Asosiy g'oya, Obrazlar tahlili" />
              <span className="hint">Bir kitobda bir nechta xulosa bo&apos;lsa, foydalanuvchi ularni shu sarlavhalar orqali almashtiradi.</span>
            </label>
            <label className="field">
              Xulosa matni
              <textarea value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} rows={14} required minLength={20} />
              <span className="hint">{draft.body.trim().length} belgi · har bir yangi qator alohida xatboshi bo&apos;lib chiqadi.</span>
            </label>
            <div className="row wrap">
              <label className="field grow">
                Manba yoki muallif (ixtiyoriy)
                <input value={draft.source} onChange={(e) => setDraft({ ...draft, source: e.target.value })} maxLength={300} placeholder="masalan: «Ma'naviyat» nashriyoti, 2021" />
              </label>
              {draft.id && (
                <label className="field">
                  Tartib raqami
                  <input type="number" min={0} max={10000} value={draft.position} onChange={(e) => setDraft({ ...draft, position: Number(e.target.value) || 0 })} />
                </label>
              )}
            </div>
            <div className="row">
              <button className="btn primary" disabled={busy}>{draft.id ? "Saqlash" : "Qo'shish"}</button>
              <button type="button" className="btn ghost" onClick={() => setDraft(null)}>Bekor qilish</button>
            </div>
          </form>
        </div>
      ) : (
        <div className="row">
          <button className="btn primary" onClick={() => edit({ id: null, book_id: bookId, title: "", body: "", source: "", position: 0 })}>
            + Yangi xulosa
          </button>
          <Link href="/admin/import?tab=summaries" className="btn ghost">Excel&apos;dan yuklash</Link>
        </div>
      )}

      <Flash msg={msg} onClose={() => setMsg(null)} />

      <div className="panel">
        <div className="toolbar">
          <input type="search" placeholder="Matn, sarlavha yoki kitob nomi…" value={q} onChange={(e) => filter(() => setQ(e.target.value))} />
          <select value={bookId} onChange={(e) => filter(() => setBookId(e.target.value ? Number(e.target.value) : ""))} aria-label="Kitob">
            <option value="">Barcha kitoblar</option>
            {books.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
          </select>
          <select value={status} onChange={(e) => filter(() => setStatus(e.target.value))} aria-label="Holat">
            <option value="all">Hammasi</option>
            <option value="active">Ko&apos;rinadi</option>
            <option value="hidden">Yashirin</option>
          </select>
        </div>
        <p className="muted small">
          Xulosalar «Asar xulosasi» sahifasida foydalanuvchi toifasidagi kitoblar bo&apos;yicha ko&apos;rinadi. «Yashirish» — foydalanuvchilarga ko&apos;rinmaydi, o&apos;chirilmaydi.
        </p>

        {data && data.rows.length === 0 && <p className="muted">Hech narsa topilmadi.</p>}
        <div className="excerpt-list">
          {data?.rows.map((s) => {
            const full = open.has(s.id) || s.body.length <= PREVIEW;
            return (
              <article key={s.id} className={`excerpt-card${s.is_active ? "" : " dim-row"}`}>
                <div className="row between">
                  <span>
                    <b>{s.book}</b>
                    {s.title && <> — {s.title}</>} {s.is_active ? <Badge kind="ok">Ko&apos;rinadi</Badge> : <Badge kind="off">Yashirin</Badge>}
                  </span>
                  <span className="muted small">
                    #{s.id} · {s.body.length} belgi{s.book_summaries > 1 ? ` · kitobda ${s.book_summaries} ta xulosa, tartib ${s.position}` : ""}
                  </span>
                </div>
                <div className="summary-text">
                  {(full ? s.body : s.body.slice(0, PREVIEW) + "…").split("\n\n").map((p, i) => <p key={i}>{p}</p>)}
                </div>
                {s.body.length > PREVIEW && (
                  <button className="link-btn small read-more" onClick={() => toggle(s.id)}>{full ? "Qisqartirish" : "To'liq o'qish"}</button>
                )}
                <div className="row between">
                  <span className="muted small">
                    {s.source ?? "manba ko'rsatilmagan"} · qo&apos;shilgan {fmtDate(s.created_at, false)}
                    {s.updated_at ? ` · tahrirlangan ${fmtDate(s.updated_at)}` : ""}
                  </span>
                  <span className="actions">
                    <button
                      className="link-btn"
                      onClick={() =>
                        edit({ id: s.id, book_id: s.book_id, title: s.title ?? "", body: s.body.split("\n\n").join("\n"), source: s.source ?? "", position: s.position })
                      }
                    >
                      Tahrirlash
                    </button>
                    <button
                      className="link-btn"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          await admin.updateSummary(s.id, { is_active: !s.is_active });
                          return s.is_active ? `#${s.id} yashirildi` : `#${s.id} qayta ko'rsatildi`;
                        })
                      }
                    >
                      {s.is_active ? "Yashirish" : "Ko'rsatish"}
                    </button>
                    <button
                      className="link-btn danger"
                      disabled={busy}
                      onClick={() => {
                        if (!confirm(`«${s.book}» xulosasi (#${s.id}) butunlay o'chirilsinmi?`)) return;
                        run(async () => {
                          await admin.deleteSummary(s.id);
                          return `#${s.id} o'chirildi`;
                        });
                      }}
                    >
                      O&apos;chirish
                    </button>
                  </span>
                </div>
              </article>
            );
          })}
        </div>
        {data && <Pager page={data.page} total={data.total} size={data.page_size} onPage={setPage} />}
      </div>
    </>
  );
}
