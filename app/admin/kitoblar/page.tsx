"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Badge, Flash } from "@/components/AdminShell";
import { useLists } from "@/components/ListGate";
import { admin, type AdminBook } from "@/lib/admin";
import type { BookList } from "@/lib/api";

const shortList = (l?: BookList) => (!l ? "?" : l.contest === "Yosh kitobxon oila" ? "Oila" : l.title);

type Msg = { ok: boolean; text: string } | null;

function BookRow({ b, all, lists, onDone }: { b: AdminBook; all: AdminBook[]; lists: BookList[]; onDone: (m: Msg) => void }) {
  const [mode, setMode] = useState<"view" | "edit" | "merge">("view");
  const [title, setTitle] = useState(b.title);
  const [author, setAuthor] = useState(b.author ?? "");
  const [genre, setGenre] = useState(b.genre ?? "");
  const [aliases, setAliases] = useState(b.aliases.join("; "));
  const [mutolaa, setMutolaa] = useState(b.in_mutolaa);
  const [inLists, setInLists] = useState<string[]>(b.lists);
  const [into, setInto] = useState<number | "">("");
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<string>) {
    setBusy(true);
    try {
      onDone({ ok: true, text: await fn() });
      setMode("view");
    } catch (e) {
      onDone({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  if (mode === "edit")
    return (
      <tr className="editing">
        <td colSpan={4}>
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await admin.updateBook(b.id, {
                  title,
                  author,
                  genre,
                  aliases: aliases.split(/[;\n]/).map((x) => x.trim()).filter(Boolean),
                  in_mutolaa: mutolaa,
                  lists: inLists,
                });
                return `«${title}» saqlandi`;
              });
            }}
          >
            <label className="field grow">Nomi<input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} /></label>
            <label className="field">Muallif<input value={author} onChange={(e) => setAuthor(e.target.value)} maxLength={120} placeholder="ixtiyoriy" /></label>
            <label className="field">Janr<input value={genre} onChange={(e) => setGenre(e.target.value)} maxLength={60} placeholder="roman, qissa…" /></label>
            <label className="field grow">
              Muqobil nomlar
              <input value={aliases} onChange={(e) => setAliases(e.target.value)} placeholder="; bilan ajrating — yozma javobda ham qabul qilinadi" />
            </label>
            <div className="field">
              Ro&apos;yxatlar
              <div className="check-row">
                {lists.map((l) => (
                  <label key={l.code} className="check">
                    <input
                      type="checkbox"
                      checked={inLists.includes(l.code)}
                      onChange={(e) => setInLists(e.target.checked ? [...inLists, l.code] : inLists.filter((c) => c !== l.code))}
                    />
                    {shortList(l)}
                  </label>
                ))}
                <label className="check">
                  <input type="checkbox" checked={mutolaa} onChange={(e) => setMutolaa(e.target.checked)} /> Mutolaa&apos;da bor
                </label>
              </div>
            </div>
            <button className="btn primary sm" disabled={busy}>Saqlash</button>
            <button type="button" className="btn ghost sm" onClick={() => setMode("view")}>Bekor</button>
          </form>
        </td>
      </tr>
    );

  if (mode === "merge")
    return (
      <tr className="editing">
        <td colSpan={4}>
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault();
              const target = all.find((x) => x.id === into);
              if (!target) return;
              if (!confirm(`«${b.title}» ning barcha parchalari va xulosalari «${target.title}» ga o'tkaziladi va «${b.title}» o'chiriladi. Davom etasizmi?`)) return;
              run(async () => {
                const r = await admin.mergeBook(b.id, target.id);
                return `Birlashtirildi: ${r.moved} ta parcha ko'chirildi${r.duplicates ? `, ${r.duplicates} ta takroriy parcha olib tashlandi` : ""}`;
              });
            }}
          >
            <span className="muted small">«{b.title}» ni quyidagi kitobga birlashtirish:</span>
            <select value={into} onChange={(e) => setInto(e.target.value ? Number(e.target.value) : "")} required>
              <option value="">— kitobni tanlang —</option>
              {all.filter((x) => x.id !== b.id).map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
            </select>
            <button className="btn primary sm" disabled={busy || into === ""}>Birlashtirish</button>
            <button type="button" className="btn ghost sm" onClick={() => setMode("view")}>Bekor</button>
          </form>
        </td>
      </tr>
    );

  return (
    <tr className={b.is_active ? "" : "dim-row"}>
      <td>
        <b>{b.title}</b>
        <div className="muted small">
          {b.author || "muallif ko'rsatilmagan"}
          {b.genre ? ` · ${b.genre}` : ""}
          {b.aliases.length > 0 && <> · <i>{b.aliases.join("; ")}</i></>}
        </div>
        <div className="badges">
          {b.lists.map((c) => <span key={c} className="badge off">{shortList(lists.find((l) => l.code === c))}</span>)}
          {b.in_mutolaa && <span className="badge ok">Mutolaa</span>}
        </div>
      </td>
      <td className="tnum">
        <Link href={`/admin/parchalar?book=${b.id}`} className="link">{b.active_excerpts} / {b.excerpts}</Link>
        <div className="small">
          <Link href={`/admin/xulosalar?book=${b.id}`} className="link muted">
            {b.summaries ? `${b.summaries} xulosa` : "+ xulosa"}
          </Link>
        </div>
      </td>
      <td>{b.is_active ? <Badge kind="ok">O&apos;yinda</Badge> : <Badge kind="off">Yashirin</Badge>}</td>
      <td className="actions">
        <button className="link-btn" onClick={() => setMode("edit")}>Tahrirlash</button>
        <button
          className="link-btn"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await admin.updateBook(b.id, { is_active: !b.is_active });
              return b.is_active ? `«${b.title}» o'yindan yashirildi` : `«${b.title}» o'yinga qaytarildi`;
            })
          }
        >
          {b.is_active ? "Yashirish" : "Ko'rsatish"}
        </button>
        <button className="link-btn" onClick={() => setMode("merge")}>Birlashtirish</button>
        {b.excerpts === 0 && b.summaries === 0 && !b.used && (
          <button
            className="link-btn danger"
            disabled={busy}
            onClick={() => {
              if (!confirm(`«${b.title}» butunlay o'chirilsinmi?`)) return;
              run(async () => {
                await admin.deleteBook(b.id);
                return `«${b.title}» o'chirildi`;
              });
            }}
          >
            O&apos;chirish
          </button>
        )}
      </td>
    </tr>
  );
}

export default function BooksPage() {
  const [rows, setRows] = useState<AdminBook[] | null>(null);
  const [q, setQ] = useState("");
  const [listFilter, setListFilter] = useState("");
  const lists = useLists() ?? [];
  const [msg, setMsg] = useState<Msg>(null);
  const [form, setForm] = useState({ title: "", author: "" });
  const [all, setAll] = useState<AdminBook[]>([]);

  const load = useCallback(() => {
    admin.books(q, listFilter || undefined).then((r) => setRows(r.rows)).catch((e) => setMsg({ ok: false, text: e.message }));
    admin.books().then((r) => setAll(r.rows)).catch(() => {});
  }, [q, listFilter]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const done = (m: Msg) => {
    setMsg(m);
    load();
  };

  return (
    <>
      <div className="panel">
        <h2 className="h3">Yangi kitob</h2>
        <form
          className="inline-form"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const b = await admin.createBook(form);
              setForm({ title: "", author: "" });
              done({ ok: true, text: `«${b.title}» qo'shildi. Endi unga parcha qo'shing yoki Excel'dan import qiling.` });
            } catch (err) {
              setMsg({ ok: false, text: (err as Error).message });
            }
          }}
        >
          <label className="field grow">Nomi<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required maxLength={200} /></label>
          <label className="field">Muallif<input value={form.author} onChange={(e) => setForm({ ...form, author: e.target.value })} maxLength={120} placeholder="ixtiyoriy" /></label>
          <button className="btn primary sm">Qo&apos;shish</button>
        </form>
      </div>

      <Flash msg={msg} onClose={() => setMsg(null)} />

      <div className="panel">
        <div className="toolbar">
          <input type="search" placeholder="Kitob, muallif yoki muqobil nom bo'yicha qidirish…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={listFilter} onChange={(e) => setListFilter(e.target.value)} aria-label="Ro'yxat">
            <option value="">Barcha ro&apos;yxatlar</option>
            {lists.map((l) => <option key={l.code} value={l.code}>{l.contest === "Yosh kitobxon oila" ? "Oila" : `${l.contest} ${l.title}`}</option>)}
          </select>
          <span className="muted small">{rows ? `${rows.length} ta kitob` : ""}</span>
        </div>
        <p className="muted small">
          «Yashirish» — kitob va uning parchalari o&apos;yinda chiqmaydi, statistika saqlanadi. «O&apos;chirish» faqat parchasi yo&apos;q va hech
          qachon o&apos;yinda ishlatilmagan kitob uchun. Bir kitob ikki xil yozilgan bo&apos;lsa, «Birlashtirish»dan foydalaning.
        </p>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Kitob</th><th>Parchalar (faol / jami)</th><th>Holat</th><th>Amallar</th></tr></thead>
            <tbody>
              {rows?.map((b) => (
                <BookRow key={`${b.id}-${b.title}-${b.is_active}-${b.lists.join()}-${b.aliases.join()}-${b.in_mutolaa}`} b={b} all={all} lists={lists} onDone={done} />
              ))}
            </tbody>
          </table>
        </div>
        {rows && rows.length === 0 && <p className="muted">Hech narsa topilmadi.</p>}
      </div>
    </>
  );
}
