"use client";

import { useEffect, useState } from "react";

const SLIDES = [
  "/images/hero-alp-yoli.webp",
  "/images/kol-tog.webp",
  "/images/dala-daraxt.webp",
  "/images/tog-kol-yoz.webp",
];

export default function HeroSlides() {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % SLIDES.length), 7000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="hero-slides" aria-hidden="true">
      {SLIDES.map((src, k) => (
        <div key={src} className={k === i ? "slide on" : "slide"} style={{ backgroundImage: `url(${src})` }} />
      ))}
    </div>
  );
}
