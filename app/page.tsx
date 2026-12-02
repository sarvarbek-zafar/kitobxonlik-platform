"use client";

import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";

const steps = [
  { n: "1", t: "Ro'yxatdan o'ting", d: "Ism, familiya, telefon va email kiriting. Emailga kelgan kod bilan tasdiqlang." },
  { n: "2", t: "Parchani o'qing", d: "Har bir savolda o'zbek adabiyotidan bir parcha ko'rsatiladi." },
  { n: "3", t: "Kitobni toping", d: "4 ta variantdan to'g'risini tanlang, ball to'plang va reytingga chiqing." },
];

export default function Home() {
  const { player } = useAuth();
  const startHref = player ? "/play" : "/kirish?next=/play";

  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <span className="eyebrow">Kitobxonlik tanlovi</span>
          <h1>Parchadan kitobni toping</h1>
          <p className="lead">
            Qancha kitob o&apos;qiganingizni sinab ko&apos;ring. Bir necha qatordan asarni taniy olasizmi?
          </p>
          <div className="row">
            <Link href={startHref} className="btn primary lg">Boshlash</Link>
            <Link href="/leaderboard" className="btn ghost lg">Reytingni ko&apos;rish</Link>
          </div>
          {player && <p className="muted small">Xush kelibsiz, {player.first_name}!</p>}
        </div>
        <div className="hero-card" aria-hidden="true">
          <div className="hero-card-top">
            <span>Savol 3 / 10</span>
            <span className="timer-pill">⏱ 24 s</span>
          </div>
          <blockquote className="excerpt">
            Bu yerda kitobdan olingan parcha ko&apos;rsatiladi. Uni diqqat bilan o&apos;qing va qaysi asardan ekanini toping…
          </blockquote>
          <div className="mini-options">
            <span>O&apos;tkan kunlar</span>
            <span className="is-correct">Kecha va kunduz</span>
            <span>Mehrobdan chayon</span>
            <span>Ikki eshik orasi</span>
          </div>
        </div>
      </section>

      <section className="section">
        <h2 className="section-title">Qanday o&apos;ynaladi</h2>
        <div className="grid-3">
          {steps.map((s) => (
            <div key={s.n} className="panel step">
              <span className="step-n">{s.n}</span>
              <h3>{s.t}</h3>
              <p className="muted">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <h2 className="section-title">O&apos;yin rejimlari</h2>
        <div className="grid-2">
          <div className="panel mode-card">
            <h3>📖 Mashq</h3>
            <p className="muted">Shoshilmasdan o&apos;ynang. Har savoldan keyin to&apos;g&apos;ri javobni ko&apos;rasiz.</p>
            <Link href={player ? "/play?mode=practice" : "/kirish?next=%2Fplay%3Fmode%3Dpractice"} className="btn ghost">
              Mashq qilish
            </Link>
          </div>
          <div className="panel mode-card featured">
            <h3>⏱ Vaqtli raund</h3>
            <p className="muted">10 ta savol, har biriga 30 soniya. Natija umumiy reytingga yoziladi.</p>
            <Link href={player ? "/play?mode=timed" : "/kirish?next=%2Fplay%3Fmode%3Dtimed"} className="btn primary">
              Raundni boshlash
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
