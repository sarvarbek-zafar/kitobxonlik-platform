"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api, type AnswerResult, type Mode, type Round } from "@/lib/api";
import { ANSWER_TASK_TITLE, MODES, TASK_TITLE } from "@/lib/modes";

function feedbackText(r: AnswerResult & { chosen: number | null; typed?: string }): string {
  const isAnswer = r.kind === "answer";
  const title = isAnswer ? r.correct_title : `«${r.correct_title}»`;
  if (r.late && !r.is_correct) return `⏱ Vaqt tugadi. To'g'ri javob: ${title}`;
  if (r.is_correct) {
    if (r.match === "typo") return `✓ To'g'ri! (kichik xato bor) ${isAnswer ? "To'g'ri yozilishi" : "To'liq nomi"}: ${title}`;
    if (r.match === "partial") return `✓ To'g'ri! To'liq nomi: ${title}`;
    return "✓ To'g'ri!";
  }
  if (r.match === "ambiguous") return `✗ Javobingiz bir nechta asarga mos keladi. To'g'ri javob: ${title}`;
  if (r.match === "empty") return `✗ Javob yozilmadi. To'g'ri javob: ${title}`;
  return `✗ Noto'g'ri. To'g'ri javob: ${title}`;
}

export default function Game({ mode, focus = false, list }: { mode: Mode; focus?: boolean; list?: string }) {
  const [round, setRound] = useState<Round | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pos, setPos] = useState(0);
  const [result, setResult] = useState<(AnswerResult & { chosen: number | null; typed?: string }) | null>(null);
  const [typed, setTyped] = useState("");
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  const startedAt = useRef(0);
  const sending = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setRound(null);
    setPos(0);
    setScore(0);
    setDone(false);
    setResult(null);
    setTyped("");
    setError(null);
    api
      .createRound(mode, focus, list)
      .then((r) => {
        if (cancelled) return;
        setRound(r);
        startedAt.current = Date.now();
      })
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [mode, focus, list, attempt]);

  const typedRef = useRef("");
  typedRef.current = typed;

  // bookId === null — vaqt tugadi. Mashqda yozilgan matn, vaqtli raundda variant yuboriladi.
  const choose = useCallback(
    async (bookId: number | null) => {
      if (!round || result || sending.current) return;
      sending.current = true;
      const item = round.items[pos];
      const timeout = bookId === null;
      const time_ms = timeout ? (round.time_limit_ms ?? 0) + 1 : Date.now() - startedAt.current;
      const text = typedRef.current.trim();
      try {
        const r =
          round.mode === "practice"
            ? await api.answer(round.round_id, { position: item.position, text, time_ms })
            : await api.answer(round.round_id, {
                position: item.position,
                // Vaqt tugasa, birinchi variant yuboriladi; server uni kechikkan deb hisoblaydi.
                book_id: bookId ?? item.options[0].book_id,
                time_ms,
              });
        setResult({ ...r, chosen: bookId, typed: text });
        if (r.is_correct) setScore((s) => s + 1);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        sending.current = false;
      }
    },
    [round, pos, result],
  );

  useEffect(() => {
    if (!round?.time_limit_ms || result || done) {
      setLeft(null);
      return;
    }
    const limit = round.time_limit_ms;
    const tick = () => {
      const rem = limit - (Date.now() - startedAt.current);
      setLeft(Math.max(0, rem));
      if (rem <= 0) {
        clearInterval(t);
        choose(null);
      }
    };
    const t = setInterval(tick, 200);
    tick();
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
    setTyped("");
    startedAt.current = Date.now();
  }

  if (error)
    return (
      <div className="panel center game">
        <p className="error">{error}</p>
        <div className="row center-row">
          <Link href="/kitoblar" className="btn ghost">Kitoblar ro&apos;yxati</Link>
          <Link href="/profil" className="btn ghost">Profil</Link>
        </div>
      </div>
    );
  if (!round) return <div className="panel center muted game">Savollar tayyorlanmoqda…</div>;

  const total = round.items.length;

  if (done) {
    const pct = Math.round((score / total) * 100);
    const msg = pct >= 80 ? "Ajoyib! Siz haqiqiy kitobxonsiz." : pct >= 50 ? "Yaxshi natija!" : "Ko'proq o'qing, keyingi safar albatta!";
    return (
      <div className="panel center game result">
        <span className="eyebrow">{focus ? "Xatolar ustida ishlash" : "Mashq"} · {MODES[mode].label} yakunlandi</span>
        <div className="score-ring" style={{ ["--p" as string]: `${pct}%` }}>
          <span>{score}<small>/{total}</small></span>
        </div>
        <h2>{msg}</h2>
        <div className="row center-row">
          <button className="btn primary" onClick={() => setAttempt((a) => a + 1)}>Yana o&apos;ynash</button>
          <Link href="/play" className="btn ghost">Usulni almashtirish</Link>
          <Link href="/leaderboard" className="btn ghost">Reyting</Link>
          <Link href="/profil" className="btn ghost">Natijalarim</Link>
        </div>
      </div>
    );
  }

  const item = round.items[pos];
  const timePct = left !== null && round.time_limit_ms ? (left / round.time_limit_ms) * 100 : null;

  return (
    <div className="panel game">
      <div className="game-top">
        <span className="muted">
          <span className="mode-chip">{MODES[round.mode].icon} {MODES[round.mode].label}</span>
          {focus && <span className="mode-chip">🎯 Xatolar ustida</span>} Savol <b>{pos + 1}</b> / {total}
        </span>
        <span className="score-pill">Ball: {score}</span>
      </div>
      <div className="progress"><div style={{ width: `${((pos + (result ? 1 : 0)) / total) * 100}%` }} /></div>
      {timePct !== null && (
        <div className={`timer ${left! <= (round.mode === "practice" ? 10000 : 5000) ? "danger" : ""}`}>
          <div className="timer-bar" style={{ width: `${timePct}%` }} />
          <span>{Math.ceil(left! / 1000)} s</span>
        </div>
      )}
      <h2 className="task-title">{item.kind === "answer" ? ANSWER_TASK_TITLE : TASK_TITLE}</h2>
      <blockquote className="excerpt">{item.excerpt}</blockquote>
      {round.mode === "practice" ? (
        <form
          className="answer-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (typed.trim()) choose(0);
          }}
        >
          <label className="field">
            {item.kind === "answer" ? "Javob" : "Asar nomi"}
            <input
              value={result ? (result.typed ?? "") : typed}
              onChange={(e) => setTyped(e.target.value)}
              disabled={!!result}
              placeholder={item.kind === "answer" ? "Javobni yozing…" : "Asar nomini yozing…"}
              maxLength={200}
              autoComplete="off"
              autoCapitalize="sentences"
              spellCheck={false}
              autoFocus
              className={result ? (result.is_correct ? "answer-ok" : "answer-bad") : ""}
            />
          </label>
          {!result && (
            <button className="btn primary" disabled={!typed.trim()}>
              Tekshirish
            </button>
          )}
        </form>
      ) : (
      <div className="options">
        {item.options.map((o, i) => {
          let cls = "option";
          if (result) {
            if (o.book_id === result.correct_book_id) cls += " correct";
            else if (o.book_id === result.chosen) cls += " wrong";
            else cls += " dim";
          }
          return (
            <button key={o.book_id} className={cls} disabled={!!result} onClick={() => choose(o.book_id)}>
              <span className="opt-key">{"ABCD"[i]}</span>
              {o.title}
            </button>
          );
        })}
      </div>
      )}
      {result && (
        <div className={`feedback ${result.is_correct ? "ok" : "bad"}`}>
          <span>{feedbackText(result)}</span>
          <button className="btn primary" onClick={next} autoFocus>
            {pos + 1 >= total ? "Natijani ko'rish" : "Keyingisi →"}
          </button>
        </div>
      )}
    </div>
  );
}
