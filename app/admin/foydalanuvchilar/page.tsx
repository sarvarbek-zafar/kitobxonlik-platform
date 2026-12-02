"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge, Flash, Pager } from "@/components/AdminShell";
import { useAuth } from "@/components/AuthProvider";
import { useLists } from "@/components/ListGate";
import { admin, fmtDate, type AdminUser, type Paged } from "@/lib/admin";

type Msg = { ok: boolean; text: string } | null;

export default function UsersPage() {
  const { player } = useAuth();
  const lists = useLists() ?? [];
  const listName = (c: string | null) => {
    const l = lists.find((x) => x.code === c);
    return !c ? "tanlanmagan" : !l ? c : l.contest === "Yosh kitobxon oila" ? "Oila" : l.title;
  };
  const [data, setData] = useState<Paged<AdminUser> | null>(null);
  const [q, setQ] = useState("");
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [msg, setMsg] = useState<Msg>(null);
  const [temp, setTemp] = useState<{ who: string; pw: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    admin.users({ q, role, status, page }).then(setData).catch((e) => setMsg({ ok: false, text: e.message }));
  }, [q, role, status, page]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  async function act(u: AdminUser, confirmText: string | null, fn: () => Promise<string>) {
    if (confirmText && !confirm(confirmText)) return;
    setBusy(u.id);
    try {
      const text = await fn();
      setMsg(text ? { ok: true, text } : null);
      load();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  const name = (u: AdminUser) => `${u.first_name} ${u.last_name}`;
  const filter = (f: () => void) => {
    f();
    setPage(1);
  };

  return (
    <>
      {temp && (
        <div className="notice flash">
          <span>
            <b>{temp.who}</b> uchun vaqtinchalik parol: <code className="pw">{temp.pw}</code> — uni foydalanuvchiga bering. U kirgach, Profil
            sahifasida o&apos;z parolini qo&apos;yadi. Bu parol boshqa ko&apos;rsatilmaydi.
          </span>
          <button className="link-btn" onClick={() => setTemp(null)} aria-label="Yopish">✕</button>
        </div>
      )}
      <Flash msg={msg} onClose={() => setMsg(null)} />

      <div className="panel">
        <div className="toolbar">
          <input type="search" placeholder="Ism, login, telefon yoki email…" value={q} onChange={(e) => filter(() => setQ(e.target.value))} />
          <select value={role} onChange={(e) => filter(() => setRole(e.target.value))} aria-label="Rol">
            <option value="all">Barcha rollar</option>
            <option value="user">User</option>
            <option value="admin">Admin</option>
          </select>
          <select value={status} onChange={(e) => filter(() => setStatus(e.target.value))} aria-label="Holat">
            <option value="all">Hammasi</option>
            <option value="active">Faol</option>
            <option value="blocked">Bloklangan</option>
          </select>
        </div>
        <p className="muted small">
          Bloklangan foydalanuvchi darhol tizimdan chiqariladi, qayta kira olmaydi va reytingda ko&apos;rinmaydi. Admin huquqi admin panelga
          to&apos;liq kirish beradi — faqat ishonchli odamga bering.
        </p>

        <div className="table-wrap">
          <table className="table users">
            <thead>
              <tr>
                <th>Foydalanuvchi</th>
                <th>Aloqa</th>
                <th>Rol / holat</th>
                <th>Toifa</th>
                <th>O&apos;yin</th>
                <th>Amallar</th>
              </tr>
            </thead>
            <tbody>
              {data?.rows.map((u) => {
                const me = u.id === player?.id;
                return (
                  <tr key={u.id} className={u.blocked_at ? "dim-row" : ""}>
                    <td>
                      <b>{name(u)}</b>
                      {me && <span className="muted small"> (siz)</span>}
                      <div className="muted small">@{u.login} · {fmtDate(u.created_at, false)}</div>
                    </td>
                    <td className="small">
                      {u.phone}
                      <div className="muted">{u.email}</div>
                    </td>
                    <td>
                      <div className="badges">
                        {u.role === "admin" ? <Badge kind="admin">Admin</Badge> : <Badge kind="off">User</Badge>}
                        {u.blocked_at && <Badge kind="warn">Bloklangan</Badge>}
                        {u.locked && <Badge kind="warn">Vaqtincha qulflangan</Badge>}
                      </div>
                    </td>
                    <td className="small">
                      <select
                        value={u.list_code ?? ""}
                        disabled={busy === u.id}
                        aria-label="Toifa"
                        onChange={(e) => {
                          const v = e.target.value;
                          act(u, `${name(u)} toifasi «${listName(v || null)}» ga o'zgartirilsinmi?`, async () => {
                            await admin.updateUser(u.id, { list_code: v });
                            return v ? `${name(u)} toifasi: ${listName(v)}` : `${name(u)} keyingi kirishda toifani qayta tanlaydi`;
                          });
                        }}
                      >
                        <option value="">— tanlanmagan —</option>
                        {lists.map((l) => <option key={l.code} value={l.code}>{listName(l.code)}</option>)}
                      </select>
                    </td>
                    <td className="small">
                      {u.rounds} raund
                      <div className="muted">
                        Test: {u.best_test ?? "—"} · Yozma: {u.best_written ?? "—"}
                        <br />
                        {u.last_played ? `oxirgi: ${fmtDate(u.last_played)}` : "hali o'ynamagan"}
                      </div>
                    </td>
                    <td className="actions">
                      {!me && (
                        <button
                          className={u.blocked_at ? "link-btn" : "link-btn danger"}
                          disabled={busy === u.id}
                          onClick={() =>
                            act(u, u.blocked_at ? null : `${name(u)} bloklansinmi? U darhol tizimdan chiqariladi.`, async () => {
                              await admin.updateUser(u.id, { blocked: !u.blocked_at });
                              return u.blocked_at ? `${name(u)} blokdan chiqarildi` : `${name(u)} bloklandi`;
                            })
                          }
                        >
                          {u.blocked_at ? "Blokdan chiqarish" : "Bloklash"}
                        </button>
                      )}
                      {!me && (
                        <button
                          className="link-btn"
                          disabled={busy === u.id}
                          onClick={() =>
                            act(
                              u,
                              u.role === "admin"
                                ? `${name(u)} admin huquqidan mahrum qilinsinmi?`
                                : `${name(u)} ga admin huquqi berilsinmi? U admin paneldagi hamma narsani o'zgartira oladi.`,
                              async () => {
                                await admin.updateUser(u.id, { role: u.role === "admin" ? "user" : "admin" });
                                return u.role === "admin" ? `${name(u)} endi oddiy user` : `${name(u)} endi admin`;
                              },
                            )
                          }
                        >
                          {u.role === "admin" ? "Userga qaytarish" : "Admin qilish"}
                        </button>
                      )}
                      <button
                        className="link-btn"
                        disabled={busy === u.id}
                        onClick={() =>
                          act(u, `${name(u)} uchun yangi vaqtinchalik parol yaratilsinmi? Eski parol ishlamay qoladi.`, async () => {
                            const r = await admin.resetPassword(u.id);
                            setTemp({ who: name(u), pw: r.temp_password });
                            return "";
                          })
                        }
                      >
                        Parolni tiklash
                      </button>
                      {u.locked && (
                        <button
                          className="link-btn"
                          disabled={busy === u.id}
                          onClick={() =>
                            act(u, null, async () => {
                              await admin.updateUser(u.id, { unlock: true });
                              return `${name(u)} qulfdan chiqarildi`;
                            })
                          }
                        >
                          Qulfni ochish
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {data && data.rows.length === 0 && <p className="muted">Hech kim topilmadi.</p>}
        {data && <Pager page={data.page} total={data.total} size={data.page_size} onPage={setPage} />}
      </div>
    </>
  );
}
