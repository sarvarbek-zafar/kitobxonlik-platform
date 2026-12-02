import Link from "next/link";
import RequireAuth from "@/components/RequireAuth";
import { MODES, MODE_ORDER, TASK_TITLE } from "@/lib/modes";
import Game from "./Game";

export const metadata = { title: "Mashq — Kitobxon" };

export default async function PlayPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const { mode } = await searchParams;
  if (mode !== "timed" && mode !== "practice") {
    return (
      <RequireAuth>
        <section className="section narrow">
          <span className="eyebrow">Mashq</span>
          <h1 className="page-title">{TASK_TITLE}</h1>
          <p className="muted">10 ta parcha beriladi. Javob berish usulini tanlang:</p>
          <div className="grid-2">
            {MODE_ORDER.map((m) => (
              <Link key={m} href={`/play?mode=${m}`} className={`panel mode-card link-card${m === "timed" ? " featured" : ""}`}>
                <h3>
                  {MODES[m].icon} {MODES[m].label}
                </h3>
                <span className="mode-time">⏱ {MODES[m].seconds} soniya</span>
                <p className="muted">{MODES[m].desc}</p>
              </Link>
            ))}
          </div>
        </section>
      </RequireAuth>
    );
  }
  return (
    <RequireAuth>
      <Game key={mode} mode={mode} />
    </RequireAuth>
  );
}
