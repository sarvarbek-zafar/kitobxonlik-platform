"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api, loadPlayer, savePlayer, type AnswerResult, type Round } from "@/lib/api";

export default function Game({ mode }: { mode: "practice" | "timed" }) {
  const [round, setRound] = useState<Round | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pos, setPos] = useState(0);
  const [result, setResult] = useState<(AnswerResult & { chosen: number | null }) | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const startedAt = useRef(0);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const p = loadPlayer();
    if (!p.name) {
      window.location.href = "/";
      return;
    }
    api
      .createRound({ display_name: p.name, player_id: p.id, mode })
      .then((r) => {
        savePlayer(r.player_id, p.name);
        setRound(r);
        startedAt.current = Date.now();
      })
      .catch((e) => setError(e.message));
  }, [mode]);

  const choose = useCallback(
    async (bookId: number | null) => {
      if (!round || result) return;
      const item = round.items[pos];
      const time_ms = Date.now() - startedAt.current;
      try {
        // Vaqt tugasa, birinchi variant "javob" sifatida yuboriladi va server uni kechikkan deb hisoblaydi.
        const r = await api.answer(round.round_id, {
          position: item.position,
          book_id: bookId ?? item.options[0].book_id,
          time_ms,
        });
        setResult({ ...r, chosen: bookId });
        if (r.is_correct) setScore((s) => s + 1);
      } catch (e) {
        setError((e as Error).message);
      }
    },
    [round, pos, result],
  );

  // Vaqtli rejim uchun taymer
  useEffect(() => {
    if (!round?.time_limit_ms || result || done) {
      setLeft(null);
      return;
    }
    const limit = round.time_limit_ms;
    const t = setInterval(() => {
      const rem = limit - (Date.now() - startedAt.current);
      setLeft(Math.max(0, Math.ceil(rem / 1000)));
      if (rem <= 0) {
        clearInterval(t);
        choose(null);
      }
    }, 250);
    return () => clearInterval(t);
  }, [round, pos, result, done, choose]);

  async function next() {
    if (!round) return;
    if (pos + 1 >= round.items.length) {
      await api.finish(round.round_id).catch(() => {});
      setDone(true);
      return;
    }
    setPos(pos + 1);
    setResult(null);
    startedAt.current = Date.now();
  }

  if (error)
    return (
      <section className="card">
        <p className="error">{error}</p>
        <Link href="/">Bosh sahifa</Link>
      </section>
    );
  if (!round) return <section className="card muted">Yuklanmoqda…</section>;

  if (done)
    return (
      <section className="card">
        <h1>Natija: {score} / {round.items.length}</h1>
        <div className="row">
          <button className="primary" onClick={() => window.location.reload()}>Yana o&apos;ynash</button>
          <Link href="/leaderboard" className="btn">Reyting</Link>
        </div>
      </section>
    );

  const item = round.items[pos];
  return (
    <section className="card">
      <div className="row between muted">
        <span>Savol {pos + 1} / {round.items.length}</span>
        <span>Ball: {score}</span>
        {left !== null && <span className={left <= 5 ? "error" : ""}>⏱ {left} s</span>}
      </div>
      <blockquote>{item.excerpt}</blockquote>
      <div className="options">
        {item.options.map((o) => {
          let cls = "option";
          if (result) {
            if (o.book_id === result.correct_book_id) cls += " correct";
            else if (o.book_id === result.chosen) cls += " wrong";
          }
          return (
            <button key={o.book_id} className={cls} disabled={!!result} onClick={() => choose(o.book_id)}>
              {o.title}
            </button>
          );
        })}
      </div>
      {result && (
        <div className="row between">
          <span className={result.is_correct ? "ok" : "error"}>
            {result.is_correct
              ? "To'g'ri!"
              : result.late
                ? `Vaqt tugadi. To'g'ri javob: ${result.correct_title}`
                : `Noto'g'ri. To'g'ri javob: ${result.correct_title}`}
          </span>
          <button className="primary" onClick={next}>
            {pos + 1 >= round.items.length ? "Yakunlash" : "Keyingisi →"}
          </button>
        </div>
      )}
    </section>
  );
}
