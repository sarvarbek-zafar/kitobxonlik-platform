"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "./AuthProvider";

const sections = [
  { href: "/admin", label: "Umumiy" },
  { href: "/admin/kitoblar", label: "Kitoblar" },
  { href: "/admin/parchalar", label: "Parchalar" },
  { href: "/admin/xulosalar", label: "Xulosalar" },
  { href: "/admin/import", label: "Excel import" },
  { href: "/admin/foydalanuvchilar", label: "Foydalanuvchilar" },
  { href: "/admin/jurnal", label: "Jurnal" },
];

/** Faqat admin ko'radi. Bu — qulaylik uchun; haqiqiy himoya serverda (har bir /api/py/admin so'rovida). */
export default function AdminShell({ children }: { children: React.ReactNode }) {
  const { player, loading } = useAuth();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (!loading && !player) router.replace(`/kirish?next=${encodeURIComponent(path)}`);
  }, [loading, player, router, path]);

  if (loading || !player) return <div className="panel center muted">Yuklanmoqda…</div>;
  if (player.role !== "admin")
    return (
      <div className="panel center">
        <h2>Ruxsat yo&apos;q</h2>
        <p className="muted">Bu bo&apos;lim faqat administrator uchun.</p>
        <Link href="/" className="btn ghost">Bosh sahifa</Link>
      </div>
    );

  return (
    <section className="section admin">
      <div className="admin-head">
        <span className="eyebrow">Admin panel</span>
        <nav className="admin-nav" aria-label="Admin bo'limlari">
          {sections.map((s) => (
            <Link key={s.href} href={s.href} className={path === s.href ? "tab active" : "tab"}>
              {s.label}
            </Link>
          ))}
        </nav>
      </div>
      {children}
    </section>
  );
}

export function Pager({ page, total, size, onPage }: { page: number; total: number; size: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages <= 1) return null;
  return (
    <div className="pager">
      <button className="btn ghost sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>← Oldingi</button>
      <span className="muted small">{page} / {pages} · jami {total}</span>
      <button className="btn ghost sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Keyingi →</button>
    </div>
  );
}

export function Badge({ kind, children }: { kind: "ok" | "off" | "warn" | "admin" | "new"; children: React.ReactNode }) {
  return <span className={`badge ${kind}`}>{children}</span>;
}

/** Amal natijasi yoki xato haqida qisqa xabar (avtomatik yo'qolmaydi — foydalanuvchi o'qib olsin). */
export function Flash({ msg, onClose }: { msg: { ok: boolean; text: string } | null; onClose: () => void }) {
  if (!msg) return null;
  return (
    <div className={msg.ok ? "notice flash" : "error-box flash"} role="status">
      <span>{msg.text}</span>
      <button className="link-btn" onClick={onClose} aria-label="Yopish">✕</button>
    </div>
  );
}
