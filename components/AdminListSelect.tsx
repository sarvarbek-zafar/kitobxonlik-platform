"use client";

import { useRouter } from "next/navigation";
import { useAuth } from "./AuthProvider";
import { useLists } from "./ListGate";

/** Faqat admin ko'radi: "Parchani toping"ni istalgan toifa bo'yicha sinab ko'rish. */
export default function AdminListSelect({ value }: { value?: string }) {
  const { player } = useAuth();
  const lists = useLists();
  const router = useRouter();
  if (player?.role !== "admin" || !lists) return null;
  const current = value || player.list_code || "oila";
  return (
    <label className="field admin-list">
      <span>
        Toifa <span className="badge admin">admin</span>
      </span>
      <select value={current} onChange={(e) => router.replace(`/play?list=${e.target.value}`)}>
        {lists.map((l) => (
          <option key={l.code} value={l.code}>
            {l.contest === "Yosh kitobxon oila" ? "Yosh kitobxon oila" : `${l.contest} · ${l.title}`} ({l.books_with_excerpts} kitobda parcha)
          </option>
        ))}
      </select>
    </label>
  );
}
