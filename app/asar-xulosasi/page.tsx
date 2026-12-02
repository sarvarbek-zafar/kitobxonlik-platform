import ComingSoon from "@/components/ComingSoon";

export const metadata = { title: "Asar xulosasi — Kitobxon" };

export default function AsarXulosasiPage() {
  return (
    <ComingSoon
      title="Asar xulosasi"
      text="Tanlov asarlarining qisqacha mazmuni va asosiy g'oyalari bo'limi tayyorlanmoqda."
      extra={{ href: "/kitoblar", label: "Kitoblar ro'yxati" }}
    />
  );
}
