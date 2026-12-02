"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "./AuthProvider";

export default function RequireAuth({ children }: { children: React.ReactNode }) {
  const { player, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !player) {
      const here = window.location.pathname + window.location.search;
      router.replace(`/kirish?next=${encodeURIComponent(here)}`);
    }
  }, [loading, player, router]);

  if (loading || !player) return <div className="panel center muted">Yuklanmoqda…</div>;
  return <>{children}</>;
}
