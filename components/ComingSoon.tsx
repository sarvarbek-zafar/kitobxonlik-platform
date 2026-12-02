import Link from "next/link";

export default function ComingSoon({ title, text }: { title: string; text: string }) {
  return (
    <section className="section narrow">
      <div className="panel center">
        <span className="eyebrow">Tez orada</span>
        <h1 className="page-title">{title}</h1>
        <p className="muted">{text}</p>
        <Link href="/play" className="btn primary">Hozircha: Parchani toping</Link>
      </div>
    </section>
  );
}
