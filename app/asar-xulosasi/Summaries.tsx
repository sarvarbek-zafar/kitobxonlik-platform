"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { useLists } from "@/components/ListGate";
import { api, type Summary, type SummaryBook } from "@/lib/api";
import { listLabel } from "@/lib/modes";

type Detail = { book: { id: number; title: string; author: string | null; genre: string | null }; rows: Summary[] };

/** Manzil satrini yangilaydi (sahifa qayta yuklanmaydi) — havolani ulashish mumkin bo'lsin. */
function syncUrl(list: string | null, book: number | null) {
  const u = new URLSearchParams();
  if (list) u.set("list", list);
  if (book) u.set("kitob", String(book));
  window.history.replaceState(null, "", `${window.location.pathname}${u.size ? `?${u}` : ""}`);
}

export default function Summaries() {
  const { player, loading } = useAuth();
  const lists = useLists();
  const [list, setList] = useState<string | null>(null);
  const [rows, setRows] = useState<SummaryBook[] | null>(null);
  const [inList, setInList] = useState(0);
  const [bookId, setBookId] = useState<number | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [tab, setTab] = useState(0);
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Havoladagi ?list=&kitob= — birinchi render'dayoq o'qib olinadi (keyin manzil satri yangilanadi)
  const initial = useRef<{ list: string | null; book: number } | null>(null);
  if (initial.current === null && typeof window !== "undefined") {
    const p = new URLSearchParams(window.location.search);
    initial.current = { list: p.get("list"), book: Number(p.get("kitob")) || 0 };
  }

  // Boshlang'ich holat: ?list=&kitob= -> foydalanuvchi toifasi -> birinchi ro'yxat
  useEffect(() => {
    if (loading || list || !lists?.length) return;
    const fromUrl = initial.current?.list;
    setList(fromUrl && lists.some((l) => l.code === fromUrl) ? fromUrl : player?.list_code ?? lists[0].code);
    if (initial.current?.book) setBookId(initial.current.book);
  }, [loading, player, lists, list]);

  useEffect(() => {
    if (!list) return;
    setRows(null);
    setError(null);
    api
      .summaryBooks(list)
      .then((r) => {
        setRows(r.rows);
        setInList(r.books_in_list);
      })
      .catch((e) => setError(e.message));
  }, [list]);

  useEffect(() => {
    if (!list) return; // boshlang'ich holat hali aniqlanmagan — manzil satriga tegmaymiz
    syncUrl(list, bookId);
    setDetail(null);
    setTab(0);
    if (!bookId) return;
    api.bookSummaries(bookId).then(setDetail).catch((e) => setError(e.message));
  }, [list, bookId]);

  const cur = lists?.find((l) => l.code === list);
  const needle = q.trim().toLowerCase();
  const shown = rows?.filter((b) => !needle || `${b.title} ${b.author ?? ""}`.toLowerCase().includes(needle));
  const s = detail?.rows[tab];

  return (
    <section className="section">
      <div>
        <span className="eyebrow">Tanlov asarlari</span>
        <h1 className="page-title">Asar xulosasi</h1>
        <p className="muted">Tanlov ro&apos;yxatidagi asarlarning qisqacha mazmuni va asosiy g&apos;oyalari.</p>
      </div>

      {lists && (
        <div className="tabs inline wrap" role="tablist">
          {lists.map((l) => (
            <button
              key={l.code}
              role="tab"
              aria-selected={l.code === list}
              className={l.code === list ? "tab active" : "tab"}
              onClick={() => {
                setList(l.code);
                setBookId(null);
              }}
            >
              {l.contest === "Yosh kitobxon oila" ? "Oila" : l.title}
              {player?.list_code === l.code ? " ★" : ""}
            </button>
          ))}
        </div>
      )}

      {error && <p className="error">{error}</p>}

      <div className={`summary-layout${bookId ? " has-book" : ""}`}>
        <aside className="panel summary-books">
          <input type="search" placeholder="Kitob yoki muallif…" value={q} onChange={(e) => setQ(e.target.value)} />
          {rows && (
            <p className="muted small">
              {listLabel(cur)}: {rows.length} ta asarda xulosa bor{inList ? ` (ro'yxatda ${inList} ta)` : ""}
            </p>
          )}
          {!rows && !error && <p className="muted">Yuklanmoqda…</p>}
          {rows && rows.length === 0 && <p className="muted">Bu toifa uchun hali xulosa qo&apos;shilmagan.</p>}
          <ul className="summary-book-list">
            {shown?.map((b) => (
              <li key={b.id}>
                <button className={b.id === bookId ? "active" : ""} onClick={() => setBookId(b.id)}>
                  <b>{b.title}</b>
                  {(b.author || b.summaries > 1) && (
                    <span className="muted small">
                      {[b.author, b.summaries > 1 ? `${b.summaries} ta xulosa` : null].filter(Boolean).join(" · ")}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <article className="panel summary-reader">
          {!bookId && <p className="muted">Chap tomondagi ro&apos;yxatdan asarni tanlang.</p>}
          {bookId && !detail && !error && <p className="muted">Yuklanmoqda…</p>}
          {detail && (
            <>
              <button className="link-btn summary-back" onClick={() => setBookId(null)}>← Asarlar ro&apos;yxati</button>
              <h2 className="summary-title">{detail.book.title}</h2>
              <p className="muted small">
                {detail.book.author || "Muallif ko'rsatilmagan"}
                {detail.book.genre ? ` · ${detail.book.genre}` : ""}
              </p>
              {detail.rows.length === 0 && <p className="muted">Bu asar uchun xulosa yo&apos;q.</p>}
              {detail.rows.length > 1 && (
                <div className="tabs inline wrap" role="tablist">
                  {detail.rows.map((r, i) => (
                    <button key={r.id} role="tab" aria-selected={i === tab} className={i === tab ? "tab active" : "tab"} onClick={() => setTab(i)}>
                      {r.title || `${i + 1}-xulosa`}
                    </button>
                  ))}
                </div>
              )}
              {s && (
                <>
                  {detail.rows.length === 1 && s.title && <h3 className="h3">{s.title}</h3>}
                  <div className="summary-text">
                    {s.body.split("\n\n").map((p, i) => <p key={i}>{p}</p>)}
                  </div>
                  {s.source && <p className="muted small">Manba: {s.source}</p>}
                </>
              )}
              <div className="row summary-foot">
                <Link href="/play" className="btn ghost sm">Parchani toping →</Link>
              </div>
            </>
          )}
        </article>
      </div>
    </section>
  );
}
