"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import RequireAuth from "@/components/RequireAuth";
import { useAuth } from "@/components/AuthProvider";
import { api, type Stats } from "@/lib/api";

function Profile() {
  const { player } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    api.stats().then(setStats).catch(() => {});
  }, []);

  if (!player) return null;
  const s = stats?.summary;
  const acc = s && s.total ? Math.round((s.correct / s.total) * 100) : 0;

  return (
    <section className="section narrow">
      <div className="panel profile-head">
        <span className="avatar lg">{player.first_name[0]}{player.last_name[0]}</span>
        <div>
          <h1>{player.first_name} {player.last_name}</h1>
          <p className="muted small">{player.email} · {player.phone}</p>
        </div>
      </div>

      <div className="grid-3 stats">
        <div className="panel stat"><span className="stat-n">{s?.rounds ?? "–"}</span><span className="muted">Raundlar</span></div>
        <div className="panel stat"><span className="stat-n">{s ? `${acc}%` : "–"}</span><span className="muted">Aniqlik</span></div>
        <div className="panel stat"><span className="stat-n">{s?.best_timed ?? "–"}</span><span className="muted">Eng yaxshi (vaqtli)</span></div>
      </div>

      <div className="panel">
        <h2 className="h3">So&apos;nggi raundlar</h2>
        {stats && stats.recent.length === 0 && (
          <p className="muted">Hali raund o&apos;ynamadingiz. <Link href="/play">Boshlash →</Link></p>
        )}
        {stats && stats.recent.length > 0 && (
          <table className="table">
            <thead><tr><th>Sana</th><th>Rejim</th><th>Natija</th></tr></thead>
            <tbody>
              {stats.recent.map((r, i) => (
                <tr key={i}>
                  <td>{new Date(r.finished_at).toLocaleString("uz-UZ", { dateStyle: "short", timeStyle: "short" })}</td>
                  <td>{r.mode === "timed" ? "Vaqtli" : "Mashq"}</td>
                  <td><b>{r.score}</b> / {r.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

export default function ProfilPage() {
  return (
    <RequireAuth>
      <Profile />
    </RequireAuth>
  );
}
