"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/AdminShell";
import { admin, type CatalogSummary, type ImportSummary } from "@/lib/admin";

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

export default function ImportPage() {
  const [tab, setTab] = useState<"excerpts" | "catalog">("excerpts");
  return (
    <>
      <div className="tabs inline" role="tablist">
        <button role="tab" aria-selected={tab === "excerpts"} className={tab === "excerpts" ? "tab active" : "tab"} onClick={() => setTab("excerpts")}>
          Parchalar
        </button>
        <button role="tab" aria-selected={tab === "catalog"} className={tab === "catalog" ? "tab active" : "tab"} onClick={() => setTab("catalog")}>
          Katalog
        </button>
      </div>
      {tab === "excerpts" ? <ExcerptImport /> : <CatalogImport />}
    </>
  );
}
