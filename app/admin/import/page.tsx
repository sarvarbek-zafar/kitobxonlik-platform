"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge } from "@/components/AdminShell";
import { admin, type CatalogSummary, type ImportSummary, type SummaryImport } from "@/lib/admin";

function ExcerptImport() {
  const [file, setFile] = useState<File | null>(null);
  const [sum, setSum] = useState<ImportSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function preview(f: File, cols?: { excerpt_col: number; title_col: number }) {
    setBusy(true);
    setError(null);
    try {
      setSum(await admin.importFile(f, { commit: false, ...cols }));
    } catch (e) {
      setSum(null);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function commit() {
    if (!file || !sum) return;
    setBusy(true);
    setError(null);
    try {
      setSum(await admin.importFile(file, { commit: true, excerpt_col: sum.excerpt_col, title_col: sum.title_col }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const setCol = (k: "excerpt_col" | "title_col", v: number) => {
    if (!file || !sum) return;
    preview(file, { excerpt_col: sum.excerpt_col, title_col: sum.title_col, [k]: v });
  };

  return (
    <>
      <div className="panel">
        <h2 className="h3">Excel'dan parchalar yuklash</h2>
        <p className="muted small">
          .xlsx fayl: birinchi qatorda sarlavhalar, bitta ustunda parcha matni, boshqasida asar nomi. Avval natija ko&apos;rsatiladi —
          «Saqlash»ni bosmaguningizcha bazaga hech narsa yozilmaydi. Bazada bor parchalar qayta qo&apos;shilmaydi.
        </p>
        <input
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setFile(f);
            setSum(null);
            if (f) preview(f);
          }}
        />
        {busy && <p className="muted">Fayl tekshirilmoqda…</p>}
        {error && <p className="error">{error}</p>}
      </div>

      {sum && (
        <>
          {sum.committed ? (
            <div className="notice">
              ✓ Saqlandi: {sum.new_books} ta yangi kitob, {sum.new_excerpts} ta yangi parcha
              {sum.answers_updated > 0 ? `, ${sum.answers_updated} ta parchaga javob qo'shildi` : ""}. Ular o&apos;yinga darhol qo&apos;shildi.{" "}
              <Link href="/admin/parchalar" className="link">Parchalarni ko&apos;rish →</Link>
            </div>
          ) : (
            <div className="panel">
              <div className="grid-2 tight">
                <label className="field">
                  Parcha ustuni
                  <select value={sum.excerpt_col} onChange={(e) => setCol("excerpt_col", Number(e.target.value))} disabled={busy}>
                    {sum.header.map((h, i) => <option key={i} value={i}>{h || `${i + 1}-ustun`}</option>)}
                  </select>
                </label>
                <label className="field">
                  Asar nomi ustuni
                  <select value={sum.title_col} onChange={(e) => setCol("title_col", Number(e.target.value))} disabled={busy}>
                    {sum.header.map((h, i) => <option key={i} value={i}>{h || `${i + 1}-ustun`}</option>)}
                  </select>
                </label>
              </div>
            </div>
          )}

          <div className="admin-tiles">
            <div className="panel stat"><span className="stat-n">{sum.new_excerpts}</span><span>Yangi parcha</span></div>
            <div className="panel stat"><span className="stat-n">{sum.new_books}</span><span>Yangi kitob</span></div>
            <div className="panel stat"><span className="stat-n">{sum.already_in_db}</span><span>Bazada bor</span><span className="muted small">qayta qo&apos;shilmaydi</span></div>
            <div className="panel stat"><span className="stat-n">{sum.skipped_count}</span><span>O&apos;tkazib yuboriladi</span></div>
          </div>
          {sum.answers > 0 && (
            <div className="notice">
              {sum.answers} ta qatorda parcha ichidagi savolga javob topildi
              {sum.answer_col === null ? " («Javob (Kitob)» ko'rinishidan ajratildi)" : ` («${sum.header[sum.answer_col]}» ustunidan)`}.
              Bunday savollarda o&apos;yinchi kitob nomini emas, javobni yozadi; ular faqat yozma javob rejimida chiqadi.
              {sum.answers_updated > 0 && ` Bazadagi ${sum.answers_updated} ta parchaga javob qo'shiladi.`}
            </div>
          )}

          <div className="panel">
            <h2 className="h3">Kitoblar</h2>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Asar nomi</th><th>Holat</th><th>Parchalar (yangi / faylda)</th></tr></thead>
                <tbody>
                  {sum.books.map((b) => (
                    <tr key={b.title}>
                      <td>
                        <b>{b.title}</b>
                        {b.similar && (
                          <div className="warn-text small">
                            ⚠ O&apos;xshash kitob bor: {b.similar.map((s) => `«${s}»`).join(", ")}. Bir asar bo&apos;lsa, Excel&apos;da nomni
                            tuzating yoki importdan keyin «Kitoblar» bo&apos;limida birlashtiring.
                          </div>
                        )}
                      </td>
                      <td>{b.new ? <Badge kind="new">Yangi</Badge> : <Badge kind="ok">Mavjud</Badge>}</td>
                      <td className="tnum">{b.new_excerpts} / {b.excerpts}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {sum.skipped_count > 0 && (
            <div className="panel">
              <h2 className="h3">O&apos;tkazib yuboriladigan qatorlar</h2>
              <ul className="plain-list small">
                {sum.skipped.map((s) => <li key={s.row}>{s.row}-qator: {s.reason}</li>)}
                {sum.skipped_count > sum.skipped.length && <li className="muted">… va yana {sum.skipped_count - sum.skipped.length} ta</li>}
              </ul>
            </div>
          )}

          {!sum.committed && sum.sample.length > 0 && (
            <div className="panel">
              <h2 className="h3">Namuna (tozalangan holda)</h2>
              <ul className="plain-list">
                {sum.sample.map((s) => (
                  <li key={s.row}>
                    <b>{s.title}</b> <span className="muted small">({s.row}-qator)</span>
                    {s.answer && <> · Javob: <b>{s.answer}</b></>}
                    <div className="muted small">{s.text}…</div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!sum.committed && (
            <div className="row">
              <button className="btn primary" disabled={busy || sum.new_excerpts + sum.answers_updated === 0} onClick={commit}>
                {sum.new_excerpts + sum.answers_updated === 0
                  ? "Yangi parcha yo'q"
                  : `Saqlash: ${sum.new_excerpts} ta parcha${sum.answers_updated ? `, ${sum.answers_updated} ta javob` : ""}`}
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}


function CatalogImport() {
  const [file, setFile] = useState<File | null>(null);
  const [sum, setSum] = useState<CatalogSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(f: File, commit: boolean) {
    setBusy(true);
    setError(null);
    try {
      setSum(await admin.importCatalog(f, commit));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="panel">
        <h2 className="h3">Kitoblar katalogi (tanlov ro&apos;yxatlari)</h2>
        <p className="muted small">
          <code>data/katalog.xlsx</code> shablonidagi fayl: ro&apos;yxat kodi, kitob nomi, janr, muallif, Mutolaa, muqobil nomlar.
          Fayldagi har bir ro&apos;yxat to&apos;liq yangilanadi. Mavjud kitoblar rasmiy yoki muqobil nomi orqali topiladi — parchalari va
          statistikasi saqlanadi. Avval natija ko&apos;rsatiladi.
        </p>
        <input
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setFile(f);
            setSum(null);
            if (f) run(f, false);
          }}
        />
        {busy && <p className="muted">Fayl tekshirilmoqda…</p>}
        {error && <p className="error">{error}</p>}
      </div>

      {sum && (
        <>
          {sum.committed && <div className="notice">✓ Katalog saqlandi: {sum.books} ta kitob ({sum.new_books} tasi yangi).</div>}
          <div className="admin-tiles">
            <div className="panel stat"><span className="stat-n">{sum.books}</span><span>Kitob</span><span className="muted small">noyob</span></div>
            <div className="panel stat"><span className="stat-n">{sum.new_books}</span><span>Yangi</span></div>
            <div className="panel stat"><span className="stat-n">{sum.matched}</span><span>Bazada bor</span><span className="muted small">ma&apos;lumoti yangilanadi</span></div>
            <div className="panel stat"><span className="stat-n">{sum.problem_count}</span><span>Muammoli qator</span></div>
          </div>
          <div className="panel">
            <h2 className="h3">Ro&apos;yxatlar</h2>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Tanlov</th><th>Toifa</th><th className="tnum">Kitoblar</th><th className="tnum">Ro&apos;yxatdan chiqadi</th></tr></thead>
                <tbody>
                  {sum.lists.map((l) => (
                    <tr key={l.code}>
                      <td>{l.contest}</td>
                      <td>{l.title}</td>
                      <td className="tnum">{l.books}</td>
                      <td className="tnum">{l.removed || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {sum.renamed.length > 0 && (
            <div className="panel">
              <h2 className="h3">Rasmiy nomga o&apos;zgartiriladi</h2>
              <p className="muted small">Eski nom muqobil nom sifatida saqlanadi — yozma javobda u ham qabul qilinadi.</p>
              <ul className="plain-list small">
                {sum.renamed.map((r) => <li key={r.from}>«{r.from}» → <b>«{r.to}»</b></li>)}
              </ul>
            </div>
          )}
          {sum.problem_count > 0 && (
            <div className="panel">
              <h2 className="h3">Muammolar</h2>
              <ul className="plain-list small">
                {sum.problems.map((p, i) => <li key={i}>{p.row ? `${p.row}-qator: ` : ""}{p.reason}</li>)}
              </ul>
            </div>
          )}
          {!sum.committed && (
            <div className="row">
              <button className="btn primary" disabled={busy || !file} onClick={() => file && run(file, true)}>
                Saqlash: {sum.books} ta kitob
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}

function SummariesImport() {
  const [file, setFile] = useState<File | null>(null);
  const [sum, setSum] = useState<SummaryImport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(f: File, opts: { commit: boolean; create_books?: boolean; book_col?: number; body_col?: number }) {
    setBusy(true);
    setError(null);
    try {
      setSum(await admin.importSummaries(f, opts));
    } catch (e) {
      if (!opts.commit) setSum(null);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const cols = sum ? { book_col: sum.book_col, body_col: sum.body_col, create_books: sum.create_books } : {};
  const setCol = (k: "book_col" | "body_col", v: number) => file && run(file, { ...cols, commit: false, [k]: v });

  return (
    <>
      <div className="panel">
        <h2 className="h3">Excel&apos;dan asar xulosalari yuklash</h2>
        <p className="muted small">
          .xlsx fayl, birinchi qatorda sarlavhalar: <b>Kitob</b> | <b>Xulosa</b> | Sarlavha (ixtiyoriy) | Manba (ixtiyoriy).
          Bitta kitob bir nechta qatorda kelishi mumkin — har bir qator alohida xulosa bo&apos;ladi (masalan, «Qisqa mazmun» va «Asosiy g&apos;oya»).
          Katak ichidagi yangi qatorlar xatboshi sifatida saqlanadi. Bazada aynan shunday matn bo&apos;lsa, qayta qo&apos;shilmaydi.{" "}
          <a href="/shablonlar/xulosalar.xlsx" download className="link">Shablonni yuklab olish</a>
        </p>
        <input
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setFile(f);
            setSum(null);
            if (f) run(f, { commit: false });
          }}
        />
        {busy && <p className="muted">Fayl tekshirilmoqda…</p>}
        {error && <p className="error">{error}</p>}
      </div>

      {sum && (
        <>
          {sum.committed && <div className="notice">✓ Saqlandi: {sum.new_summaries} ta xulosa.</div>}
          {!sum.committed && (
            <div className="panel">
              <div className="row wrap">
                <label className="field">
                  Kitob nomi ustuni
                  <select value={sum.book_col} onChange={(e) => setCol("book_col", Number(e.target.value))} disabled={busy}>
                    {sum.header.map((h, i) => <option key={i} value={i}>{h || `${i + 1}-ustun`}</option>)}
                  </select>
                </label>
                <label className="field">
                  Xulosa matni ustuni
                  <select value={sum.body_col} onChange={(e) => setCol("body_col", Number(e.target.value))} disabled={busy}>
                    {sum.header.map((h, i) => <option key={i} value={i}>{h || `${i + 1}-ustun`}</option>)}
                  </select>
                </label>
              </div>
              <p className="muted small">
                Sarlavha: {sum.title_col !== null ? `«${sum.header[sum.title_col]}» ustuni` : "ustun topilmadi"} · Manba:{" "}
                {sum.source_col !== null ? `«${sum.header[sum.source_col]}» ustuni` : "ustun topilmadi"}
              </p>
            </div>
          )}
          <div className="admin-tiles">
            <div className="panel stat"><span className="stat-n">{sum.rows}</span><span>Qator</span></div>
            <div className="panel stat"><span className="stat-n">{sum.new_summaries}</span><span>Yangi xulosa</span></div>
            <div className="panel stat"><span className="stat-n">{sum.already_in_db}</span><span>Bazada bor</span></div>
            <div className="panel stat"><span className="stat-n">{sum.skipped_count}</span><span>O&apos;tkazib yuboriladi</span></div>
          </div>

          {sum.unknown_books.length > 0 && (
            <div className="panel">
              <h2 className="h3">Bazada yo&apos;q kitoblar</h2>
              <p className="muted small">
                Nomi yozilishi katalogdagidan farq qilishi mumkin. Excel&apos;da nomni tuzating yoki Admin → Kitoblar&apos;da muqobil nom qo&apos;shing
                va faylni qayta tanlang.
              </p>
              <ul className="plain-list small">
                {sum.unknown_books.map((u) => (
                  <li key={u.title}>
                    <b>«{u.title}»</b> — {u.rows} qator
                    {u.similar.length > 0 && <> · o&apos;xshashi: {u.similar.map((t) => `«${t}»`).join(", ")}</>}
                  </li>
                ))}
              </ul>
              {!sum.committed && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={sum.create_books}
                    disabled={busy}
                    onChange={(e) => file && run(file, { ...cols, commit: false, create_books: e.target.checked })}
                  />{" "}
                  Bu kitoblarni yangi kitob sifatida yaratish
                </label>
              )}
            </div>
          )}

          {sum.books.length > 0 && (
            <div className="panel">
              <h2 className="h3">Kitoblar bo&apos;yicha</h2>
              <ul className="plain-list small">
                {sum.books.map((b) => <li key={b.title}>«{b.title}» — {b.new} ta yangi xulosa</li>)}
              </ul>
            </div>
          )}

          {sum.sample.length > 0 && !sum.committed && (
            <div className="panel">
              <h2 className="h3">Namuna</h2>
              <ul className="plain-list">
                {sum.sample.map((x) => (
                  <li key={x.row}>
                    <b>{x.book}</b>
                    {x.title && <> — {x.title}</>} <span className="muted small">({x.row}-qator)</span>
                    <div className="muted small">{x.text}…</div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {sum.skipped_count > 0 && (
            <div className="panel">
              <h2 className="h3">O&apos;tkazib yuboriladigan qatorlar</h2>
              <ul className="plain-list small">
                {sum.skipped.map((x, i) => <li key={i}>{x.row}-qator: {x.reason}</li>)}
              </ul>
            </div>
          )}

          {!sum.committed && (
            <div className="row">
              <button className="btn primary" disabled={busy || !file || sum.new_summaries === 0} onClick={() => file && run(file, { ...cols, commit: true })}>
                {sum.new_summaries === 0 ? "Yangi xulosa yo'q" : `Saqlash: ${sum.new_summaries} ta xulosa`}
              </button>
            </div>
          )}
          {sum.committed && (
            <div className="row">
              <Link href="/admin/xulosalar" className="btn ghost">Xulosalarni ko&apos;rish</Link>
            </div>
          )}
        </>
      )}
    </>
  );
}

type Tab = "excerpts" | "catalog" | "summaries";
const TABS: { v: Tab; l: string }[] = [
  { v: "excerpts", l: "Parchalar" },
  { v: "summaries", l: "Xulosalar" },
  { v: "catalog", l: "Katalog" },
];

export default function ImportPage() {
  const [tab, setTab] = useState<Tab>("excerpts");
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t === "catalog" || t === "summaries") setTab(t);
  }, []);
  return (
    <>
      <div className="tabs inline" role="tablist">
        {TABS.map((t) => (
          <button key={t.v} role="tab" aria-selected={tab === t.v} className={tab === t.v ? "tab active" : "tab"} onClick={() => setTab(t.v)}>
            {t.l}
          </button>
        ))}
      </div>
      {tab === "excerpts" ? <ExcerptImport /> : tab === "summaries" ? <SummariesImport /> : <CatalogImport />}
    </>
  );
}
