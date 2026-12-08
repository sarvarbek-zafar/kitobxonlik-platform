"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { useLists } from "@/components/ListGate";
import { api, type CatalogBook } from "@/lib/api";
import { listLabel } from "@/lib/modes";

export default function CatalogPage() {
  const { player, loading } = useAuth();
  const lists = useLists();
  const [list, setList] = useState<string | null>(null);
  const [rows, setRows] = useState<CatalogBook[] | null>(null);
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Boshlang'ich ro'yxat: foydalanuvchi toifasi, aks holda birinchisi
  useEffect(() => {
    if (loading || list || !lists?.length) return;
    setList(player?.list_code ?? lists[0].code);
  }, [loading, player, lists, list]);

  useEffect(() => {
    if (!list) return;
    setRows(null);
    setError(null);
    api.catalog(list).then((r) => setRows(r.rows)).catch((e) => setError(e.message));
  }, [list]);

  const cur = lists?.find((l) => l.code === list);
  const needle = q.trim().toLowerCase();
  const shown = rows?.filter((b) => !needle || `${b.title} ${b.author ?? ""}`.toLowerCase().includes(needle));
  const withExcerpts = rows?.filter((b) => b.excerpts > 0).length ?? 0;

  return (
    <section className="section">
      <div>
        <span className="eyebrow">Tanlov adabiyotlari ro&apos;yxati</span>
        <h1 className="page-title">Kitoblar</h1>
        <p className="muted">
          &quot;Yosh kitobxon&quot; va &quot;Yosh kitobxon oila&quot; tanlovlari nizomida tasdiqlangan ro&apos;yxatlar.
          {player?.list_code && cur && player.list_code === list && <> Bu — sizning toifangiz ro&apos;yxati.</>}
        </p>
      </div>

      {lists && (
        <div className="tabs inline wrap" role="tablist">
          {lists.map((l) => (
            <button key={l.code} role="tab" aria-selected={l.code === list} className={l.code === list ? "tab active" : "tab"} onClick={() => setList(l.code)}>
              {l.contest === "Yosh kitobxon oila" ? "Oila" : l.title}
              {player?.list_code === l.code ? " ★" : ""}
            </button>
          ))}
        </div>
      )}

      <div className="panel">
        <div className="toolbar">
          <input type="search" placeholder="Kitob yoki muallif…" value={q} onChange={(e) => setQ(e.target.value)} />
          {rows && (
            <span className="muted small">
              {listLabel(cur)}: {rows.length} ta kitob · {withExcerpts} tasida parcha bor
            </span>
          )}
        </div>
        {error && <p className="error">{error}</p>}
        {!rows && !error && <p className="muted">Yuklanmoqda…</p>}
        {rows && rows.length === 0 && <p className="muted">Bu ro&apos;yxat hali yuklanmagan.</p>}
        <ol className="book-grid">
          {shown?.map((b) => (
            <li key={b.id} className="book-card">
              <span className="book-num">{b.position ?? "•"}</span>
              <div className="book-body">
                <b>{b.title}</b>
                <span className="muted small">
                  {b.author || "—"}
                  {b.genre ? ` · ${b.genre}` : ""}
                </span>
                <span className="badges">
                  {b.in_mutolaa && <span className="badge ok">Mutolaa&apos;da bor</span>}
                  {b.excerpts > 0 ? <span className="badge new">{b.excerpts} ta parcha</span> : <span className="badge off">parcha yo&apos;q</span>}
                  {b.summaries > 0 && (
                    <Link href={`/asar-xulosasi?list=${list}&kitob=${b.id}`} className="badge ok">
                      Xulosa{b.summaries > 1 ? ` (${b.summaries})` : ""} →
                    </Link>
                  )}
                </span>
              </div>
            </li>
          ))}
        </ol>
      </div>

      {player?.list_code && player.list_code === list && withExcerpts > 0 && (
        <div className="row">
          <Link href="/play" className="btn primary">Parchani toping →</Link>
        </div>
      )}
    </section>
  );
}
