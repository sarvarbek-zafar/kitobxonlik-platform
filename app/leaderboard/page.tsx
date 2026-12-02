"use client";

import { useEffect, useState } from "react";
import { api, type LeaderRow, type Mode } from "@/lib/api";

const medals = ["🥇", "🥈", "🥉"];

export default function Leaderboard() {
  const [mode, setMode] = useState<Mode>("timed");
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRows(null);
    setError(null);
    api.leaderboard(mode).then((d) => setRows(d.rows)).catch((e) => setError(e.message));
  }, [mode]);

  return (
    <section className="section narrow">
      <h1 className="page-title">Reyting</h1>
      <div className="tabs inline" role="tablist">
        <button role="tab" aria-selected={mode === "timed"} className={mode === "timed" ? "tab active" : "tab"} onClick={() => setMode("timed")}>Vaqtli raund</button>
        <button role="tab" aria-selected={mode === "practice"} className={mode === "practice" ? "tab active" : "tab"} onClick={() => setMode("practice")}>Mashq</button>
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
