"use client";

import { useEffect, useState } from "react";
import { api, type LeaderRow } from "@/lib/api";

export default function Leaderboard() {
  const [mode, setMode] = useState<"timed" | "practice">("timed");
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRows(null);
    api.leaderboard(mode).then((d) => setRows(d.rows)).catch((e) => setError(e.message));
  }, [mode]);

  return (
    <section className="card">
      <h1>Reyting</h1>
      <div className="row">
        <button className={mode === "timed" ? "primary" : ""} onClick={() => setMode("timed")}>Vaqtli</button>
        <button className={mode === "practice" ? "primary" : ""} onClick={() => setMode("practice")}>Mashq</button>
      </div>
      {error && <p className="error">{error}</p>}
      {!rows && !error && <p className="muted">Yuklanmoqda…</p>}
      {rows && rows.length === 0 && <p className="muted">Hali natijalar yo&apos;q.</p>}
      {rows && rows.length > 0 && (
        <table>
          <thead>
            <tr><th>#</th><th>Ism</th><th>Eng yaxshi ball</th><th>Raundlar</th></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>{i + 1}</td><td>{r.display_name}</td><td>{r.best_score}</td><td>{r.rounds_played}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
