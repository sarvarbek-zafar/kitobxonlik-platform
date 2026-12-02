import Game from "./Game";

export default async function PlayPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const { mode } = await searchParams;
  return <Game mode={mode === "timed" ? "timed" : "practice"} />;
}
