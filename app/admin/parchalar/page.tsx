"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Flash, Pager } from "@/components/AdminShell";
import { admin, fmtDate, type AdminBook, type AdminExcerpt, type Paged } from "@/lib/admin";

type Msg = { ok: boolean; text: string } | null;
type Draft = { id: number | null; book_id: number | ""; text: string; answer: string };

export default function ExcerptsPage() {
  const [books, setBooks] = useState<AdminBook[]>([]);
  const [data, setData] = useState<Paged<AdminExcerpt> | null>(null);
  const [q, setQ] = useState("");
  const [bookId, setBookId] = useState<number | "">("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [msg, setMsg] = useState<Msg>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);

  // /admin/parchalar?book=5 — Kitoblar sahifasidan kelganda filtr
  useEffect(() => {
    const b = new URLSearchParams(window.location.search).get("book");
    if (b) setBookId(Number(b));
    setReady(true);
    admin.books().then((r) => setBooks(r.rows)).catch(() => {});
  }, []);

  const load = useCallback(() => {
    if (!ready) return;
    admin
      .excerpts({ q, book_id: bookId === "" ? null : bookId, status, page })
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
    setTimeout(() => editorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
  }

  const filter = (f: () => void) => {
    f();
    setPage(1);
  };

  return (
    <>
      {draft ? (
        <div className="panel" ref={editorRef}>
          <h2 className="h3">{draft.id ? "Parchani tahrirlash" : "Yangi parcha"}</h2>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (draft.book_id === "") return;
              const ok = await run(async () => {
                if (draft.id) {
                  await admin.updateExcerpt(draft.id, { book_id: draft.book_id as number, text: draft.text, answer: draft.answer.trim() });
                  return "Parcha saqlandi";
                }
                await admin.createExcerpt({ book_id: draft.book_id as number, text: draft.text, answer: draft.answer.trim() || undefined });
                return "Parcha qo'shildi va o'yinga kiritildi";
              });
              if (ok) setDraft(null);
            }}
          >
            <label className="field">
              Kitob
              <select value={draft.book_id} onChange={(e) => setDraft({ ...draft, book_id: e.target.value ? Number(e.target.value) : "" })} required>
                <option value="">— kitobni tanlang —</option>
                {books.map((b) => <option key={b.id} value={b.id}>{b.title}{b.is_active ? "" : " (yashirin)"}</option>)}
              </select>
            </label>
            <label className="field">
              Parcha matni
              <textarea value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} rows={8} required minLength={40} />
              <span className="hint">{draft.text.trim().length} belgi · kamida 40. Ortiqcha bo&apos;shliq va qatordagi bo&apos;g&apos;in ko&apos;chirishlari avtomatik tozalanadi.</span>
            </label>
            <label className="field">
              Savolga javob (ixtiyoriy)
              <input value={draft.answer} onChange={(e) => setDraft({ ...draft, answer: e.target.value })} maxLength={500} placeholder="masalan: Tangribaliq" />
              <span className="hint">
                Parcha ichida savol bo&apos;lsa («… nomini toping!»), javobini yozing. Unda o&apos;yinchi kitob nomini emas, shu javobni yozadi;
                bu savol faqat yozma javob rejimida chiqadi va kitob nomi ko&apos;rsatilmaydi. Muqobil yozilishlar: «U-Di / Udi».
                Bo&apos;sh qoldirilsa — oddiy «qaysi asardan» savoli.
              </span>
            </label>
            {draft.id && (
              <p className="muted small">Kitobni o&apos;zgartirsangiz, bu parcha bo&apos;yicha avval berilgan javoblar ham yangi kitobga bog&apos;lanadi.</p>
            )}
            <div className="row">
              <button className="btn primary" disabled={busy}>{draft.id ? "Saqlash" : "Qo'shish"}</button>
              <button type="button" className="btn ghost" onClick={() => setDraft(null)}>Bekor qilish</button>
            </div>
          </form>
        </div>
      ) : (
        <div className="row">
          <button className="btn primary" onClick={() => edit({ id: null, book_id: bookId, text: "", answer: "" })}>+ Yangi parcha</button>
        </div>
      )}

      <Flash msg={msg} onClose={() => setMsg(null)} />

      <div className="panel">
        <div className="toolbar">
          <input type="search" placeholder="Matn yoki kitob nomi bo'yicha qidirish…" value={q} onChange={(e) => filter(() => setQ(e.target.value))} />
          <select value={bookId} onChange={(e) => filter(() => setBookId(e.target.value ? Number(e.target.value) : ""))} aria-label="Kitob">
            <option value="">Barcha kitoblar</option>
            {books.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
          </select>
          <select value={status} onChange={(e) => filter(() => setStatus(e.target.value))} aria-label="Holat">
            <option value="all">Hammasi</option>
            <option value="active">O&apos;yinda</option>
            <option value="hidden">Yashirin</option>
          </select>
        </div>
        <p className="muted small">
          «Yashirish» — parcha o&apos;yinda chiqmaydi, statistika saqlanadi. «O&apos;chirish» faqat hech qachon o&apos;yinda berilmagan parcha uchun ishlaydi.
        </p>

        {data && data.rows.length === 0 && <p className="muted">Hech narsa topilmadi.</p>}
        <div className="excerpt-list">
          {data?.rows.map((e) => (
            <article key={e.id} className={`excerpt-card${e.is_active ? "" : " dim-row"}`}>
              <div className="row between">
                <span>
                  <b>{e.book}</b> {e.is_active ? <Badge kind="ok">O&apos;yinda</Badge> : <Badge kind="off">Yashirin</Badge>}
                </span>
                <span className="muted small">
                  #{e.id} · {e.asked ? `${e.asked} marta berilgan, ${Math.round((e.correct / e.asked) * 100)}% to'g'ri` : "hali berilmagan"}
                </span>
              </div>
              <p className="excerpt-text">{e.text}</p>
              {e.answer && (
                <p className="small">
                  <Badge kind="new">Savol</Badge> Javob: <b>{[e.answer, ...(e.answer_alts ?? [])].join(" / ")}</b>
                </p>
              )}
              <div className="row between">
                <span className="muted small">
                  {e.source ?? "—"} · qo&apos;shilgan {fmtDate(e.created_at, false)}
                  {e.updated_at ? ` · tahrirlangan ${fmtDate(e.updated_at)}` : ""}
                </span>
                <span className="actions">
                  <button className="link-btn" onClick={() => edit({ id: e.id, book_id: e.book_id, text: e.text, answer: e.answer ? [e.answer, ...(e.answer_alts ?? [])].join(" / ") : "" })}>Tahrirlash</button>
                  <button
                    className="link-btn"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await admin.updateExcerpt(e.id, { is_active: !e.is_active });
                        return e.is_active ? `#${e.id} o'yindan yashirildi` : `#${e.id} o'yinga qaytarildi`;
                      })
                    }
                  >
                    {e.is_active ? "Yashirish" : "Ko'rsatish"}
                  </button>
                  <button
                    className="link-btn danger"
                    disabled={busy}
                    onClick={() => {
                      if (!confirm(`#${e.id} parcha butunlay o'chirilsinmi?`)) return;
                      run(async () => {
                        await admin.deleteExcerpt(e.id);
                        return `#${e.id} o'chirildi`;
                      });
                    }}
                  >
                    O&apos;chirish
                  </button>
                </span>
              </div>
            </article>
          ))}
        </div>
        {data && <Pager page={data.page} total={data.total} size={data.page_size} onPage={setPage} />}
      </div>
    </>
  );
}
