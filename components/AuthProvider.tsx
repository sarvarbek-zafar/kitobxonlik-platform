"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, type Player } from "@/lib/api";

type Ctx = {
  player: Player | null;
  loading: boolean;
  setPlayer: (p: Player | null) => void;
  logout: () => Promise<void>;
};

const AuthContext = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [player, setPlayer] = useState<Player | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.me().then((r) => setPlayer(r.player)).catch(() => setPlayer(null)).finally(() => setLoading(false));
  }, []);

  const logout = useCallback(async () => {
    await api.logout().catch(() => {});
    setPlayer(null);
  }, []);

  return <AuthContext.Provider value={{ player, loading, setPlayer, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const c = useContext(AuthContext);
  if (!c) throw new Error("useAuth AuthProvider ichida ishlatilishi kerak");
  return c;
}
