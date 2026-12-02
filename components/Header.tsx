"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "./AuthProvider";
import Logo from "./Logo";

const links = [
  { href: "/", label: "Bosh sahifa" },
  { href: "/play", label: "Parchani toping" },
  { href: "/testlar", label: "Testlar" },
  { href: "/asar-xulosasi", label: "Asar xulosasi" },
  { href: "/leaderboard", label: "Reyting" },
];

export default function Header() {
  const path = usePathname();
  const router = useRouter();
  const { player, loading, logout } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <header className="site-header">
      <div className="container">
        <div className="header-inner">
        <Link href="/" className="brand" onClick={() => setOpen(false)}>
          <Logo /> <span>KITOBXON</span>
        </Link>
        <button className="menu-btn" aria-label="Menyu" onClick={() => setOpen(!open)}>
          <span /><span /><span />
        </button>
        <nav className={open ? "nav open" : "nav"}>
          {[...links, ...(player?.role === "admin" ? [{ href: "/admin", label: "Admin" }] : [])].map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={path === l.href || (l.href === "/admin" && path.startsWith("/admin/")) ? "nav-link active" : "nav-link"}
              onClick={() => setOpen(false)}
            >
              {l.label}
            </Link>
          ))}
          <div className="nav-auth">
            {loading ? null : player ? (
              <>
                <Link href="/profil" className="user-chip" onClick={() => setOpen(false)}>
                  <span className="avatar">{player.first_name[0]}{player.last_name[0]}</span>
                  {player.first_name}
                </Link>
                <button
                  className="btn ghost sm"
                  onClick={async () => {
                    await logout();
                    setOpen(false);
                    router.push("/");
                  }}
                >
                  Chiqish
                </button>
              </>
            ) : (
              <Link href="/kirish" className="btn primary sm" onClick={() => setOpen(false)}>
                Kirish
              </Link>
            )}
          </div>
        </nav>
        </div>
      </div>
    </header>
  );
}
