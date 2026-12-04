import type { Mode } from "./api";

/** Javob berish usullari. Ichki nomlar (timed / practice) bazada saqlanadi, shuning uchun o'zgartirilmaydi. */
export const TASK_TITLE = "Berilgan parcha qaysi asardan ekanligini toping";
export const ANSWER_TASK_TITLE = "Parchani o'qing va undagi savolga javob bering";

export const MODES: Record<Mode, { label: string; icon: string; seconds: number; desc: string }> = {
  timed: {
    label: "Test",
    icon: "☑️",
    seconds: 45,
    desc: "4 ta variantdan to'g'risini tanlaysiz. Har parchaga 45 soniya.",
  },
  practice: {
    label: "Yozma javob",
    icon: "✍️",
    seconds: 90,
    desc: "Variantlar berilmaydi: asar nomini o'zingiz yozasiz. Har parchaga 90 soniya. Chala nom, katta-kichik harf va kichik imlo xatolari hisobga olinadi.",
  },
};

export const MODE_ORDER: Mode[] = ["timed", "practice"];

/** Toifa ro'yxati yorlig'i: "Yosh kitobxon · 15–19 yosh" yoki "Yosh kitobxon oila". */
export function listLabel(l: { contest: string; title: string } | undefined | null) {
  if (!l) return "—";
  return l.contest === "Yosh kitobxon oila" ? l.contest : `${l.contest} · ${l.title}`;
}
