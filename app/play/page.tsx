import Link from "next/link";
import RequireAuth from "@/components/RequireAuth";
import Game from "./Game";

export const metadata = { title: "O'ynash — Kitobxon" };

export default async function PlayPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const { mode } = await searchParams;
  if (mode !== "timed" && mode !== "practice") {
    return (
      <RequireAuth>
        <section className="section narrow">
          <h1 className="page-title">Rejimni tanlang</h1>
          <div className="grid-2">
            <Link href="/play?mode=practice" className="panel mode-card link-card">
              <h3>📖 Mashq</h3>
              <p className="muted">Vaqt cheklovisiz, o&apos;rganish uchun.</p>
            </Link>
            <Link href="/play?mode=timed" className="panel mode-card link-card featured">
              <h3>⏱ Vaqtli raund</h3>
              <p className="muted">10 savol × 30 soniya. Reytingga yoziladi.</p>
            </Link>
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
