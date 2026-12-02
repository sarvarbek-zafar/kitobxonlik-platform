"use client";

import { useEffect, useState } from "react";
import { api, type BookList } from "@/lib/api";
import { listLabel } from "@/lib/modes";
import { useAuth } from "./AuthProvider";

/** Toifa ro'yxatlarini bir marta yuklab beradi. */
export function useLists() {
  const [lists, setLists] = useState<BookList[] | null>(null);
  useEffect(() => {
    api.lists().then((r) => setLists(r.rows)).catch(() => setLists([]));
  }, []);
  return lists;
}

/** Tanlov/toifa tanlash kartalari (ro'yxatdan o'tishda va bir martalik tanlovda). */
export function ListPicker({ value, onChange, lists }: { value: string; onChange: (c: string) => void; lists: BookList[] | null }) {
  if (!lists) return <p className="muted small">Yuklanmoqda…</p>;
  return (
    <div className="list-picker" role="radiogroup" aria-label="Tanlov va toifa">
      {lists.map((l) => (
        <button
          type="button"
          role="radio"
          aria-checked={value === l.code}
          key={l.code}
          className={value === l.code ? "list-opt active" : "list-opt"}
          onClick={() => onChange(l.code)}
        >
          <b>{l.contest === "Yosh kitobxon oila" ? "Yosh kitobxon oila" : l.title}</b>
          <span className="muted small">{l.contest === "Yosh kitobxon oila" ? "er-xotin, 30 yoshgacha" : l.contest}</span>
          <span className="muted small">{l.books} ta kitob</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Toifasi tanlanmagan foydalanuvchiga (eski akkauntlar) bir martalik tanlov oynasini ko'rsatadi,
 * tanlangan bo'lsa — ichidagi sahifani.
 */
export default function ListGate({ children }: { children: React.ReactNode }) {
  const { player, setPlayer } = useAuth();
  const lists = useLists();
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!player || player.list_code) return <>{children}</>;

  const chosen = lists?.find((l) => l.code === choice);
  return (
    <section className="section narrow">
      <div className="panel">
        <span className="eyebrow">Bir martalik tanlov</span>
        <h1 className="page-title">Tanlov va toifangizni tanlang</h1>
        <p className="muted">
          Mashq, kitoblar ro&apos;yxati va reyting tanlagan toifangiz bo&apos;yicha ishlaydi. Toifani faqat <b>bir marta</b> tanlaysiz —
          keyin o&apos;zgartirish uchun admin bilan bog&apos;lanish kerak bo&apos;ladi.
        </p>
        <ListPicker value={choice} onChange={setChoice} lists={lists} />
        {error && <p className="error">{error}</p>}
        <div className="row">
          <button
            className="btn primary"
            disabled={!choice || busy}
            onClick={async () => {
              if (!chosen || !confirm(`Toifa: ${listLabel(chosen)}.\nKeyin o'zgartirib bo'lmaydi (faqat admin orqali). Tasdiqlaysizmi?`)) return;
              setBusy(true);
              setError(null);
              try {
                setPlayer((await api.chooseList(choice)).player);
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            Tasdiqlash
          </button>
        </div>
      </div>
    </section>
  );
}
