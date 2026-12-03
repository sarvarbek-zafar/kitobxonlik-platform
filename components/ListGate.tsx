"use client";

import { useRouter } from "next/navigation";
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

/** Bir martalik toifa tanlash paneli (bosh sahifadagi oynada ko'rsatiladi). */
export function ListChooser({ onDone, onLater }: { onDone?: () => void; onLater?: () => void }) {
  const { setPlayer } = useAuth();
  const lists = useLists();
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chosen = lists?.find((l) => l.code === choice);

  return (
    <>
      <span className="eyebrow">Bir martalik tanlov</span>
      <h2 className="page-title" id="toifa-title">Tanlov va toifangizni tanlang</h2>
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
              onDone?.();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          Tasdiqlash
        </button>
        {onLater && (
          <button className="btn ghost" onClick={onLater}>Keyinroq</button>
        )}
      </div>
    </>
  );
}

/** Bosh sahifadagi oyna: toifasi tanlanmagan foydalanuvchiga ochiladi. */
export function ListChooserModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="panel modal" role="dialog" aria-modal="true" aria-labelledby="toifa-title">
        <ListChooser onDone={onClose} onLater={onClose} />
      </div>
    </div>
  );
}

/**
 * Toifa tanlanmagan bo'lsa, sahifa o'rniga bosh sahifaga yo'naltiradi (tanlov o'sha yerda).
 * Tanlangan bo'lsa — ichidagi sahifani ko'rsatadi.
 */
export default function ListGate({ children }: { children: React.ReactNode }) {
  const { player } = useAuth();
  const router = useRouter();
  const needs = !!player && !player.list_code && player.role !== "admin";

  useEffect(() => {
    if (needs) router.replace("/?toifa=1");
  }, [needs, router]);

  if (needs) return <div className="panel center muted">Avval bosh sahifada toifangizni tanlang…</div>;
  return <>{children}</>;
}
