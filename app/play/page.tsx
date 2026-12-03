import Link from "next/link";
import AdminListSelect from "@/components/AdminListSelect";
import ListGate from "@/components/ListGate";
import RequireAuth from "@/components/RequireAuth";
import { MODES, MODE_ORDER, TASK_TITLE } from "@/lib/modes";
import Game from "./Game";

export const metadata = { title: "Parchani toping — Kitobxon" };

export default async function PlayPage({ searchParams }: { searchParams: Promise<{ mode?: string; focus?: string; list?: string }> }) {
  const { mode, focus, list } = await searchParams;
  const listQ = list && /^[a-z0-9_]{1,20}$/.test(list) ? list : undefined; // faqat admin uchun ishlatiladi
  const isFocus = focus === "1";
  if (mode !== "timed" && mode !== "practice") {
    return (
      <RequireAuth>
        <ListGate>
          <section className="section narrow">
            <span className="eyebrow">{isFocus ? "Xatolar ustida ishlash" : "Mashq"}</span>
            <h1 className="page-title">{TASK_TITLE}</h1>
            <p className="muted">
              {isFocus
                ? "Parchalarning ko'pchiligi siz ko'p xato qilgan asarlardan olinadi. Bu raundlar reytingga yozilmaydi."
                : "Toifangiz ro'yxatidagi kitoblardan 10 ta parcha beriladi."}{" "}
              Javob berish usulini tanlang:
            </p>
            <AdminListSelect value={listQ} />
            <div className="grid-2">
              {MODE_ORDER.map((m) => (
                <Link
                  key={m}
                  href={`/play?mode=${m}${isFocus ? "&focus=1" : ""}${listQ ? `&list=${listQ}` : ""}`}
                  className={`panel mode-card link-card${m === "timed" ? " featured" : ""}`}
                >
                  <h3>
                    {MODES[m].icon} {MODES[m].label}
                  </h3>
                  <span className="mode-time">⏱ {MODES[m].seconds} soniya</span>
                  <p className="muted">{MODES[m].desc}</p>
                </Link>
              ))}
            </div>
            <p className="muted small">
              <Link href="/kitoblar" className="link">Toifangiz kitoblari ro&apos;yxati →</Link>
            </p>
          </section>
        </ListGate>
      </RequireAuth>
    );
  }
  return (
    <RequireAuth>
      <ListGate>
        <Game key={`${mode}-${isFocus}-${listQ}`} mode={mode} focus={isFocus} list={listQ} />
      </ListGate>
    </RequireAuth>
  );
}
