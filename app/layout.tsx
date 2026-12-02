import type { Metadata } from "next";
import { Inter, Lora } from "next/font/google";
import { AuthProvider } from "@/components/AuthProvider";
import Header from "@/components/Header";
import "./globals.css";

const sans = Inter({ subsets: ["latin", "cyrillic"], variable: "--font-sans" });
const serif = Lora({ subsets: ["latin", "cyrillic"], variable: "--font-serif" });

export const metadata: Metadata = {
  title: "Kitobxon — kitobxonlik tanlovi",
  description: "Parchadan kitobni toping: kitobxonlik tanlovi platformasi",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz" className={`${sans.variable} ${serif.variable}`}>
      <body>
        <AuthProvider>
          <Header />
          <main className="container main">{children}</main>
          <footer className="site-footer">
            <div className="container">© {new Date().getFullYear()} Kitobxon · Kitob o&apos;qing, bilimingizni sinang</div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
