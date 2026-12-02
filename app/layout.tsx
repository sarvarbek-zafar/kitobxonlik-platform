import type { Metadata } from "next";
import { Lora, Onest } from "next/font/google";
import { AuthProvider } from "@/components/AuthProvider";
import Header from "@/components/Header";
import PageBackdrop from "@/components/PageBackdrop";
import "./globals.css";

const sans = Onest({ subsets: ["latin", "cyrillic"], variable: "--font-sans" });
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
          <PageBackdrop />
          <Header />
          <main className="main">{children}</main>
          <footer className="site-footer">
            <div className="container row between">
              <span>© {new Date().getFullYear()} Kitobxon</span>
              <span>Kitob o&apos;qing, bilimingizni sinang</span>
            </div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
