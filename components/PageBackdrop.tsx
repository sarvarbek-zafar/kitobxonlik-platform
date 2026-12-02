"use client";

import { usePathname } from "next/navigation";

// Har bir sahifaga o'z manzarasi (bosh sahifada hero o'zi fon vazifasini bajaradi)
const BACKDROPS: Record<string, string> = {
  "/kirish": "/images/qishki-kol.webp",
  "/play": "/images/uzumzor.webp",
  "/leaderboard": "/images/bugdoy.webp",
  "/profil": "/images/kanyon.webp",
};

export default function PageBackdrop() {
  const path = usePathname();
  const img = BACKDROPS[path];
  if (!img) return null;
  return <div className="backdrop" style={{ backgroundImage: `url(${img})` }} aria-hidden="true" />;
}
