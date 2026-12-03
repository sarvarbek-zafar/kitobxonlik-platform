"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import RequireAuth from "@/components/RequireAuth";
import { useAuth } from "@/components/AuthProvider";
import { api, type Stats, type WeakBook } from "@/lib/api";
import { useLists } from "@/components/ListGate";
import { listLabel } from "@/lib/modes";

function WeakBooks() {
  const [rows, setRows] = useState<WeakBook[] | null>(null);
  useEffect(() => {
    api.weakBooks().then((r) => setRows(r.rows)).catch(() => setRows([]));
  }, []);
  if (!rows) return null;
  return (
    <div className="panel">
      <h2 className="h3">Eng ko&apos;p xato qilgan asarlaringiz</h2>
      {rows.length === 0 ? (
        <p className="muted">Hali xato yo&apos;q yoki raund o&apos;ynalmagan. O&apos;ynagan sari bu yerda zaif asarlaringiz ko&apos;rinadi.</p>
      ) : (
        <>
          <ul className="weak-list">
            {rows.slice(0, 6).map((b) => (
              <li key={b.id}>
                <span>
                  <b>{b.title}</b>
                  {b.author && <span className="muted small"> — {b.author}</span>}
                </span>
                <span className="muted small nowrap">
                  {b.asked} martadan {b.asked - b.wrong} tasi to&apos;g&apos;ri ({b.correct_pct}%)
                </span>
                <span className="weak-bar" aria-hidden="true"><span style={{ width: `${b.correct_pct}%` }} /></span>
              </li>
            ))}
          </ul>
          <p className="muted small">«Xatolar ustida ishlash» raundida parchalarning ko&apos;pchiligi shu asarlardan olinadi (reytingga yozilmaydi).</p>
          <div className="row">
            <Link href="/play?mode=timed&focus=1" className="btn primary sm">🎯 Xatolar ustida ishlash: Test</Link>
            <Link href="/play?mode=practice&focus=1" className="btn ghost sm">Yozma javob bilan</Link>
          </div>
        </>
      )}
    </div>
  );
}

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
  const lists = useLists();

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
          <p className="small">
            Toifa:{" "}
            {player.role === "admin" && !player.list_code ? (
              <>
                <b>admin — barcha toifalar</b> <span className="muted">(«Parchani toping»da istalganini tanlaysiz)</span> ·{" "}
              </>
            ) : player.list_code ? (
              <>
                <b>{listLabel(lists?.find((l) => l.code === player.list_code))}</b>{" "}
                <span className="muted">· o&apos;zgartirish uchun admin bilan bog&apos;laning ·</span>{" "}
              </>
            ) : (
              <>
                <b>tanlanmagan</b> — <Link href="/" className="link">bosh sahifada tanlang</Link> ·{" "}
              </>
            )}
            <Link href="/kitoblar" className="link">kitoblar ro&apos;yxati</Link>
          </p>
        </div>
      </div>

      <div className="grid-3 stats">
        <div className="panel stat"><span className="stat-n">{s?.rounds ?? "–"}</span><span className="muted">Raundlar</span></div>
        <div className="panel stat"><span className="stat-n">{s ? `${acc}%` : "–"}</span><span className="muted">Aniqlik</span></div>
        <div className="panel stat"><span className="stat-n">{s?.best_timed ?? "–"}</span><span className="muted">Eng yaxshi (test)</span></div>
      </div>

      <WeakBooks />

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
