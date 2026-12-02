"use client";

import { useEffect, useState } from "react";
import { admin, type AdminStats } from "@/lib/admin";

function DailyChart({ daily }: { daily: AdminStats["daily"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...daily.map((d) => d.rounds));
  const step = max <= 4 ? 1 : Math.ceil(max / 4);
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step).reverse();
  const day = (s: string) => new Date(s).toLocaleDateString("uz-UZ", { day: "2-digit", month: "2-digit" });

  return (
    <figure className="chart">
      <figcaption className="chart-title">Kunlik raundlar — so&apos;nggi 14 kun</figcaption>
      <div className="chart-body">
        <div className="chart-y" aria-hidden="true">
          {ticks.map((t) => <span key={t}>{t}</span>)}
        </div>
        <div className="chart-plot" onMouseLeave={() => setHover(null)}>
          {ticks.map((t) => <div key={t} className="chart-grid" style={{ bottom: `${(t / top) * 100}%` }} />)}
          {daily.map((d, i) => (
            <div
              key={d.day}
              className="chart-slot"
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              tabIndex={0}
              aria-label={`${day(d.day)}: ${d.rounds} raund, ${d.players} o'yinchi`}
            >
              <div className="chart-bar" style={{ height: `${(d.rounds / top) * 100}%` }} />
              {hover === i && (
                <div className={`chart-tip ${i > daily.length - 4 ? "left" : ""}`}>
                  <b>{day(d.day)}</b>
                  <span>{d.rounds} raund</span>
                  <span>{d.players} o&apos;yinchi</span>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="chart-x" aria-hidden="true">
        <span />
        <div className="chart-x-in">
          {daily.map((d, i) => <span key={d.day}>{(daily.length - 1 - i) % 2 === 0 ? day(d.day) : ""}</span>)}
        </div>
      </div>
    </figure>
  );
}

export default function AdminHome() {
  const [s, setS] = useState<AdminStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    admin.stats().then(setS).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!s) return <div className="panel muted">Yuklanmoqda…</div>;
  const t = s.totals;
  const tiles = [
    { n: t.players, l: "Foydalanuvchilar", sub: t.blocked ? `${t.blocked} bloklangan` : null },
    { n: t.active_7d, l: "Faol (7 kun)", sub: "kamida bitta raund" },
    { n: t.books, l: "Kitoblar", sub: t.books_hidden ? `${t.books_hidden} yashirin` : null },
    { n: t.excerpts, l: "Parchalar", sub: t.excerpts_hidden ? `${t.excerpts_hidden} yashirin` : null },
    { n: t.rounds_test + t.rounds_written, l: "Tugagan raundlar", sub: `Test ${t.rounds_test} · Yozma ${t.rounds_written}` },
    { n: t.correct_pct === null ? "—" : `${t.correct_pct}%`, l: "To'g'ri javoblar", sub: `${t.answers} ta javobdan` },
  ];

  return (
    <>
      <div className="admin-tiles">
        {tiles.map((x) => (
          <div key={x.l} className="panel stat">
            <span className="stat-n">{x.n}</span>
            <span>{x.l}</span>
            {x.sub && <span className="muted small">{x.sub}</span>}
          </div>
        ))}
      </div>

      <div className="panel">
        <DailyChart daily={s.daily} />
      </div>

      <div className="admin-cols">
        <div className="panel">
          <h2 className="h3">Eng qiyin parchalar</h2>
          <p className="muted small">Kamida 3 marta berilgan, eng kam to&apos;g&apos;ri topilgan parchalar.</p>
          {s.hardest.length === 0 ? (
            <p className="muted">Hali yetarli ma&apos;lumot yo&apos;q.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Parcha</th><th>Berildi</th><th>To&apos;g&apos;ri</th></tr></thead>
                <tbody>
                  {s.hardest.map((h) => (
                    <tr key={h.id}>
                      <td><b>{h.book}</b><div className="muted small clamp-2">{h.excerpt}</div></td>
                      <td className="tnum">{h.asked}</td>
                      <td className="tnum">{h.correct_pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="panel">
          <h2 className="h3">Kitoblar bo&apos;yicha to&apos;g&apos;ri javoblar</h2>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Kitob</th><th>Berildi</th><th>To&apos;g&apos;ri</th></tr></thead>
              <tbody>
                {s.books.map((b) => (
                  <tr key={b.book}>
                    <td>{b.book}</td>
                    <td className="tnum">{b.asked}</td>
                    <td className="tnum">{b.correct_pct === null ? "—" : `${b.correct_pct}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
