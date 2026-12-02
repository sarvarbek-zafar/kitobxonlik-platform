import { Suspense } from "react";
import AuthForm from "./AuthForm";

export const metadata = { title: "Kirish — Kitobxon" };

export default function KirishPage() {
  return (
    <Suspense fallback={<div className="panel center muted">Yuklanmoqda…</div>}>
      <AuthForm />
    </Suspense>
  );
}
