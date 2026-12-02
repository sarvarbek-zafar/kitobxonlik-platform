import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kitobxon",
  description: "Parchadan kitobni toping — kitobxonlik tanlovi",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz">
      <body>
        <header className="top">
          <Link href="/" className="brand">📚 Kitobxon</Link>
          <nav>
            <Link href="/leaderboard">Reyting</Link>
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
