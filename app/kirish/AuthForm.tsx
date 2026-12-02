"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";
import { ListPicker, useLists } from "@/components/ListGate";

type Tab = "register" | "login";

function formatPhone(v: string) {
  // +998 90 123 45 67 ko'rinishida ko'rsatish
  let d = v.replace(/\D/g, "");
  if (!d.startsWith("998")) d = "998" + d;
  d = d.slice(0, 12);
  const p = [d.slice(0, 3), d.slice(3, 5), d.slice(5, 8), d.slice(8, 10), d.slice(10, 12)].filter(Boolean);
  return "+" + p.join(" ");
}

const empty = { first_name: "", last_name: "", phone: "+998 ", email: "", login: "", password: "", password2: "", list_code: "" };

export default function AuthForm() {
  const router = useRouter();
  const params = useSearchParams();
  const raw = params.get("next") || "/play";
  const next = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/play";
  const { player, setPlayer } = useAuth();

  const [tab, setTab] = useState<Tab>("login");
  const [form, setForm] = useState(empty);
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lists = useLists();

  useEffect(() => {
    if (player) router.replace(next);
  }, [player, next, router]);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    let v = e.target.value;
    if (k === "phone") v = formatPhone(v);
    if (k === "login") v = v.toLowerCase().replace(/[^a-z0-9_.]/g, "");
    setForm({ ...form, [k]: v });
  };

  function switchTab(t: Tab) {
    setTab(t);
    setError(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (tab === "register" && form.password !== form.password2) {
      setError("Parollar bir xil emas");
      return;
    }
    if (tab === "register" && !form.list_code) {
      setError("Tanlov va toifangizni tanlang");
      return;
    }
    setBusy(true);
    try {
      const { password2: _, ...data } = form;
      const r = tab === "register" ? await api.register(data) : await api.login(form.login, form.password);
      setPlayer(r.player);
      router.replace(next);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const pwType = showPw ? "text" : "password";

  return (
    <div className="auth-wrap">
      <div className="panel auth-card">
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === "login"} className={tab === "login" ? "tab active" : "tab"} onClick={() => switchTab("login")}>
            Kirish
          </button>
          <button role="tab" aria-selected={tab === "register"} className={tab === "register" ? "tab active" : "tab"} onClick={() => switchTab("register")}>
            Ro&apos;yxatdan o&apos;tish
          </button>
        </div>
        <p className="muted">
          {tab === "register"
            ? "Tanlovda qatnashish uchun ma'lumotlaringizni kiriting va login, parol o'ylab toping."
            : "Login (yoki email) va parolingizni kiriting."}
        </p>
        <form className="form" onSubmit={submit}>
          {tab === "register" && (
            <>
              <div className="grid-2 tight">
                <label className="field">
                  Ism
                  <input required autoComplete="given-name" value={form.first_name} onChange={set("first_name")} maxLength={50} />
                </label>
                <label className="field">
                  Familiya
                  <input required autoComplete="family-name" value={form.last_name} onChange={set("last_name")} maxLength={50} />
                </label>
              </div>
              <label className="field">
                Telefon raqami
                <input required type="tel" autoComplete="tel" value={form.phone} onChange={set("phone")} placeholder="+998 90 123 45 67" />
              </label>
              <label className="field">
                Elektron pochta
                <input required type="email" autoComplete="email" value={form.email} onChange={set("email")} placeholder="siz@example.com" maxLength={120} />
              </label>
              <div className="field">
                Tanlov va toifa
                <ListPicker value={form.list_code} onChange={(c) => setForm({ ...form, list_code: c })} lists={lists} />
                <span className="hint">Faqat bir marta tanlanadi. Keyin o&apos;zgartirish uchun admin bilan bog&apos;laning.</span>
              </div>
            </>
          )}
          <label className="field">
            {tab === "register" ? "Login" : "Login yoki email"}
            <input
              required
              autoComplete="username"
              value={form.login}
              onChange={tab === "register" ? set("login") : (e) => setForm({ ...form, login: e.target.value })}
              placeholder={tab === "register" ? "masalan, sarvar_93" : ""}
              maxLength={tab === "register" ? 30 : 120}
            />
            {tab === "register" && <small className="hint">Lotin harflari, raqamlar, _ yoki . (3–30 belgi)</small>}
          </label>
          <label className="field">
            Parol
            <div className="pw-wrap">
              <input
                required
                type={pwType}
                autoComplete={tab === "register" ? "new-password" : "current-password"}
                value={form.password}
                onChange={set("password")}
                minLength={tab === "register" ? 8 : undefined}
                maxLength={128}
              />
              <button type="button" className="pw-toggle" onClick={() => setShowPw(!showPw)} aria-label={showPw ? "Parolni yashirish" : "Parolni ko'rsatish"}>
                {showPw ? "Yashirish" : "Ko'rsatish"}
              </button>
            </div>
            {tab === "register" && <small className="hint">Kamida 8 belgi, harf va raqam aralash</small>}
          </label>
          {tab === "register" && (
            <label className="field">
              Parolni takrorlang
              <input required type={pwType} autoComplete="new-password" value={form.password2} onChange={set("password2")} maxLength={128} />
            </label>
          )}
          {error && <p className="error">{error}</p>}
          <button className="btn primary lg block" disabled={busy}>
            {busy ? "Kutilmoqda…" : tab === "register" ? "Ro'yxatdan o'tish" : "Kirish"}
          </button>
        </form>
      </div>
    </div>
  );
}
