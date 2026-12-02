"use client";

import { useEffect, useState } from "react";
import { api, type LeaderRow, type Mode } from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";
import { useLists } from "@/components/ListGate";

const medals = ["🥇", "🥈", "🥉"];

export default function Leaderboard() {
  const { player, loading } = useAuth();
  const lists = useLists();
  const [list, setList] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("timed");
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Boshlang'ich: foydalanuvchi toifasi (reyting har toifa uchun alohida)
  useEffect(() => {
    if (loading || list || !lists?.length) return;
    setList(player?.list_code ?? lists[0].code);
  }, [loading, player, lists, list]);

  useEffect(() => {
    if (!list) return;
    setRows(null);
    setError(null);
    api.leaderboard(list, mode).then((d) => setRows(d.rows)).catch((e) => setError(e.message));
  }, [list, mode]);

  return (
    <section className="section narrow">
      <h1 className="page-title">Reyting</h1>
      {lists && (
        <div className="tabs inline wrap" role="tablist" aria-label="Toifa">
          {lists.map((l) => (
            <button key={l.code} role="tab" aria-selected={l.code === list} className={l.code === list ? "tab active" : "tab"} onClick={() => setList(l.code)}>
              {l.contest === "Yosh kitobxon oila" ? "Oila" : l.title}
              {player?.list_code === l.code ? " ★" : ""}
            </button>
          ))}
        </div>
      )}
      <div className="tabs inline" role="tablist" aria-label="Usul">
        <button role="tab" aria-selected={mode === "timed"} className={mode === "timed" ? "tab active" : "tab"} onClick={() => setMode("timed")}>Test</button>
        <button role="tab" aria-selected={mode === "practice"} className={mode === "practice" ? "tab active" : "tab"} onClick={() => setMode("practice")}>Yozma javob</button>
      </div>
      <div className="panel">
        {error && <p className="error">{error}</p>}
        {!rows && !error && <p className="muted">Yuklanmoqda…</p>}
        {rows && rows.length === 0 && <p className="muted">Hali natijalar yo&apos;q. Birinchi bo&apos;ling!</p>}
        {rows && rows.length > 0 && (
          <table className="table">
            <thead><tr><th>#</th><th>Ishtirokchi</th><th>Eng yaxshi ball</th><th>Raundlar</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className={i < 3 ? "top" : ""}>
                  <td>{medals[i] ?? i + 1}</td>
                  <td>{r.display_name}</td>
                  <td><b>{r.best_score}</b></td>
                  <td className="muted">{r.rounds_played}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
