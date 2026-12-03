"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { ListChooserModal } from "@/components/ListGate";
import HeroSlides from "@/components/HeroSlides";

const steps = [
  {
    img: "/images/gullar-sm.webp",
    t: "Ro'yxatdan o'ting",
    d: "Ism, familiya, telefon va email kiriting, o'zingizga login va parol tanlang.",
    icon: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 8c0-3.3 3.1-6 7-6s7 2.7 7 6" />,
  },
  {
    img: "/images/lavanda-sm.webp",
    t: "Parchani o'qing",
    d: "Har bir savolda o'zbek adabiyotidan bir parcha ko'rsatiladi.",
    icon: <path d="M3 6c3-1.2 6-1 9 .8V20c-3-1.8-6-2-9-.8V6zm18 0c-3-1.2-6-1-9 .8V20c3-1.8 6-2 9-.8V6z" />,
  },
  {
    img: "/images/oltin-tepalar-sm.webp",
    t: "Kitobni toping",
    d: "4 ta variantdan to'g'risini tanlang, ball to'plang va reytingga chiqing.",
    icon: <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4" />,
  },
];

export default function Home() {
  const { player } = useAuth();
  const go = (path: string) => (player ? path : `/kirish?next=${encodeURIComponent(path)}`);
  const needsList = !!player && !player.list_code && player.role !== "admin"; // admin toifaga bog'lanmaydi
  const [chooser, setChooser] = useState(false);

  // Toifasi tanlanmagan foydalanuvchiga bosh sahifada bir martalik tanlov oynasi ochiladi
  useEffect(() => {
    setChooser(needsList);
  }, [needsList]);

  return (
    <>
      <section className="hero">
        <HeroSlides />
        <div className="hero-inner">
          <h1 className="hero-title">Kitobxon</h1>
          <span className="pill-white">Tanlovlarga muvaffaqiyat bilan tayyorlaning!</span>
          <p className="hero-lead">
            Kitobxonlik tanlovi platformasi. O&apos;qigan kitoblaringiz bo&apos;yicha bilimingizni sinang!
          </p>
          <div className="row center-row">
            {needsList ? (
              <button className="btn lime lg" onClick={() => setChooser(true)}>Toifangizni tanlang</button>
            ) : (
              <Link href={go("/play")} className="btn lime lg">Bilimingizni sinash</Link>
            )}
            {player && <span className="hero-hello">Xush kelibsiz, {player.first_name}!</span>}
          </div>
        </div>
      </section>

      <section className="photo-band" style={{ backgroundImage: "url(/images/yashil-kopruk.webp)" }}>
      <div className="container band">
        <div className="band-head">
          <h2 className="display">Qanday o&apos;ynaladi</h2>
          <p className="muted">Uch oddiy qadam: ro&apos;yxatdan o&apos;ting, o&apos;qing, toping.</p>
        </div>
        <div className="grid-3">
          {steps.map((s) => (
            <div key={s.t} className="glass feature">
              <div className="feature-img" style={{ backgroundImage: `url(${s.img})` }} />
              <span className="icon-circle">
                <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  {s.icon}
                </svg>
              </span>
              <h3>{s.t}</h3>
              <p className="muted">{s.d}</p>
            </div>
          ))}
        </div>
      </div>
      </section>

      <section className="photo-band" style={{ backgroundImage: "url(/images/tegirmon.webp)" }}>
      <div className="container band">
        <h2 className="display">O&apos;yin rejimlari</h2>
        <div className="modes">
          <div className="num-list">
            <Link href={go("/play?mode=timed")} className="num-item">
              <span className="num-thumb" style={{ backgroundImage: "url(/images/tepalik-uylar-sm.webp)" }} />
              <span className="num">01.</span>
              <span><b>Mashq · Test</b><small>4 ta variant, har parchaga 30 soniya</small></span>
            </Link>
            <Link href={go("/play?mode=practice")} className="num-item">
              <span className="num-thumb" style={{ backgroundImage: "url(/images/kuz-orman-sm.webp)" }} />
              <span className="num">02.</span>
              <span><b>Mashq · Yozma javob</b><small>Asar nomini o&apos;zingiz yozasiz, 75 soniya</small></span>
            </Link>
            <Link href="/leaderboard" className="num-item">
              <span className="num-thumb" style={{ backgroundImage: "url(/images/bugdoy-sm.webp)" }} />
              <span className="num">03.</span>
              <span><b>Reyting</b><small>Eng yaxshi kitobxonlar ro&apos;yxati</small></span>
            </Link>
          </div>
          <div className="glass sample" aria-hidden="true">
            <div className="row between muted small">
              <span>Savol 3 / 10</span>
              <span className="timer-pill">⏱ 24 s</span>
            </div>
            <blockquote className="excerpt">
              Bu yerda kitobdan olingan parcha ko&apos;rsatiladi. Uni diqqat bilan o&apos;qing va qaysi asardan
              ekanini toping…
            </blockquote>
            <div className="mini-options">
              <span>O&apos;tkan kunlar</span>
              <span className="is-correct">Kecha va kunduz</span>
              <span>Mehrobdan chayon</span>
              <span>Ikki eshik orasi</span>
            </div>
          </div>
        </div>
      </div>
      </section>
      {chooser && needsList && <ListChooserModal onClose={() => setChooser(false)} />}
    </>
  );
}
