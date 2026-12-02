"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import RequireAuth from "@/components/RequireAuth";
import { useAuth } from "@/components/AuthProvider";
import { api, type Stats } from "@/lib/api";

function ChangePassword() {
  const [f, setF] = useState({ current: "", next: "", next2: "" });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const type = show ? "text" : "password";

  async function submit() {
    setMsg(null);
    if (f.next !== f.next2) return setMsg({ ok: false, text: "Yangi parollar bir xil emas." });
    setBusy(true);
    try {
      await api.changePassword(f.current, f.next);
      setF({ current: "", next: "", next2: "" });
      setMsg({ ok: true, text: "Parol o'zgartirildi. Boshqa qurilmalardagi sessiyalar yopildi." });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel">
      <h2 className="h3">Parolni o&apos;zgartirish</h2>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label className="field">
          Joriy parol
          <div className="pw-wrap">
            <input required type={type} autoComplete="current-password" value={f.current} onChange={set("current")} maxLength={128} />
            <button type="button" className="pw-toggle" onClick={() => setShow(!show)} aria-label={show ? "Parollarni yashirish" : "Parollarni ko'rsatish"}>
              {show ? "Yashirish" : "Ko'rsatish"}
            </button>
          </div>
        </label>
        <div className="grid-2">
          <label className="field">
            Yangi parol
            <input required type={type} autoComplete="new-password" value={f.next} onChange={set("next")} minLength={8} maxLength={128} />
            <small className="hint">Kamida 8 belgi, harf va raqam aralash</small>
          </label>
          <label className="field">
            Yangi parolni takrorlang
            <input required type={type} autoComplete="new-password" value={f.next2} onChange={set("next2")} maxLength={128} />
          </label>
        </div>
        {msg && <p className={msg.ok ? "notice" : "error"}>{msg.text}</p>}
        <button className="btn primary" disabled={busy}>{busy ? "Saqlanmoqda…" : "Saqlash"}</button>
      </form>
    </div>
  );
}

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
          <p className="muted small">@{player.login} · {player.email} · {player.phone}</p>
        </div>
      </div>

      <div className="grid-3 stats">
        <div className="panel stat"><span className="stat-n">{s?.rounds ?? "–"}</span><span className="muted">Raundlar</span></div>
        <div className="panel stat"><span className="stat-n">{s ? `${acc}%` : "–"}</span><span className="muted">Aniqlik</span></div>
        <div className="panel stat"><span className="stat-n">{s?.best_timed ?? "–"}</span><span className="muted">Eng yaxshi (test)</span></div>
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
                  <td>{r.mode === "timed" ? "Test" : "Yozma javob"}</td>
                  <td><b>{r.score}</b> / {r.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <ChangePassword />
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
