"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { loadPlayer, savePlayer } from "@/lib/api";

export default function Home() {
  const router = useRouter();
  const [name, setName] = useState("");

  useEffect(() => setName(loadPlayer().name), []);

  function start(mode: "practice" | "timed") {
    const n = name.trim();
    if (!n) return;
    savePlayer(loadPlayer().id, n);
    router.push(`/play?mode=${mode}`);
  }

  return (
    <section className="card">
      <h1>Parchadan kitobni toping</h1>
      <p className="muted">
        Sizga kitobdan parcha ko&apos;rsatiladi. 4 ta variantdan u qaysi kitobdan ekanini tanlang.
        Raundda 10 ta savol bor.
      </p>
      <label className="field">
        Ismingiz
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          placeholder="Masalan, Sarvar"
          onKeyDown={(e) => e.key === "Enter" && start("practice")}
        />
      </label>
      <div className="row">
        <button disabled={!name.trim()} onClick={() => start("practice")}>Mashq</button>
        <button disabled={!name.trim()} className="primary" onClick={() => start("timed")}>
          Vaqtli raund (30 s / savol)
        </button>
      </div>
    </section>
  );
}
