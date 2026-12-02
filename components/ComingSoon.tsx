import Link from "next/link";

export default function ComingSoon({ title, text, extra }: { title: string; text: string; extra?: { href: string; label: string } }) {
  return (
    <section className="section narrow">
      <div className="panel center">
        <span className="eyebrow">Tez orada</span>
        <h1 className="page-title">{title}</h1>
        <p className="muted">{text}</p>
        <div className="row center-row">
          <Link href="/play" className="btn primary">Hozircha: Parchani toping</Link>
          {extra && <Link href={extra.href} className="btn ghost">{extra.label}</Link>}
        </div>
      </div>
    </section>
  );
}
