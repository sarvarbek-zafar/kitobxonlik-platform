"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, type CodeSent } from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";

type Tab = "register" | "login";

function formatPhone(v: string) {
  // +998 90 123 45 67 ko'rinishida ko'rsatish
  let d = v.replace(/\D/g, "");
  if (!d.startsWith("998")) d = "998" + d;
  d = d.slice(0, 12);
  const p = [d.slice(0, 3), d.slice(3, 5), d.slice(5, 8), d.slice(8, 10), d.slice(10, 12)].filter(Boolean);
  return "+" + p.join(" ");
}

export default function AuthForm() {
  const router = useRouter();
  const params = useSearchParams();
  const raw = params.get("next") || "/play";
  const next = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/play";
  const { player, setPlayer } = useAuth();

  const [tab, setTab] = useState<Tab>("register");
  const [form, setForm] = useState({ first_name: "", last_name: "", phone: "+998 ", email: "" });
  const [sent, setSent] = useState<CodeSent | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (player) router.replace(next);
  }, [player, next, router]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  useEffect(() => {
    if (sent) codeRef.current?.focus();
  }, [sent]);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [k]: k === "phone" ? formatPhone(e.target.value) : e.target.value });

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const sendCode = () =>
    run(async () => {
      const r = tab === "register" ? await api.register(form) : await api.requestCode(form.email);
      setSent(r);
      setCode("");
      setCooldown(60);
    });

  const verify = () =>
    run(async () => {
      const r = await api.verify(sent!.email, code);
      setPlayer(r.player);
      router.replace(next);
    });

  if (sent) {
    return (
      <div className="auth-wrap">
        <div className="panel auth-card">
          <h1>Emailni tasdiqlang</h1>
          <p className="muted">
            <b>{sent.email}</b> manziliga 6 xonali kod yubordik. Xat kelmasa, &quot;Spam&quot; papkasini tekshiring.
          </p>
          {sent.dev_code && <p className="notice">Lokal rejim: kod <b>{sent.dev_code}</b></p>}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              verify();
            }}
            className="form"
          >
            <input
              ref={codeRef}
              className="code-input"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder="••••••"
            />
            {error && <p className="error">{error}</p>}
            <button className="btn primary lg block" disabled={busy || code.length !== 6}>
              {busy ? "Tekshirilmoqda…" : "Tasdiqlash"}
            </button>
          </form>
          <div className="row between small">
            <button className="link-btn" onClick={() => { setSent(null); setError(null); }}>← Ortga</button>
            <button className="link-btn" disabled={cooldown > 0 || busy} onClick={sendCode}>
              {cooldown > 0 ? `Qayta yuborish (${cooldown})` : "Kodni qayta yuborish"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-wrap">
      <div className="panel auth-card">
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === "register"} className={tab === "register" ? "tab active" : "tab"} onClick={() => { setTab("register"); setError(null); }}>
            Ro&apos;yxatdan o&apos;tish
          </button>
          <button role="tab" aria-selected={tab === "login"} className={tab === "login" ? "tab active" : "tab"} onClick={() => { setTab("login"); setError(null); }}>
            Kirish
          </button>
        </div>
        <p className="muted">
          {tab === "register"
            ? "Tanlovda qatnashish uchun ma'lumotlaringizni kiriting."
            : "Ro'yxatdan o'tgan emailingizni kiriting, unga kirish kodi yuboriladi."}
        </p>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            sendCode();
          }}
        >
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
            </>
          )}
          <label className="field">
            Elektron pochta
            <input required type="email" autoComplete="email" value={form.email} onChange={set("email")} placeholder="siz@example.com" maxLength={120} />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="btn primary lg block" disabled={busy}>
            {busy ? "Yuborilmoqda…" : "Kod olish"}
          </button>
        </form>
      </div>
    </div>
  );
}
