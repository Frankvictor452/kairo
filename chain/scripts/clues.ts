export const route = [
  "guardian",
  "west",
  "east",
  "collect",
  "extract",
] as const;

// Only takes the two permitted proximity bands. Never read layout storage.
export function inferShrine(west: bigint, east: bigint) {
  const band = (distance: number) =>
    BigInt(Math.max(0, 3 - Math.abs(distance)));
  const candidates = Array.from({ length: 8 }, (_, i) => i).filter(
    (i) => band(i - 2) === west && band(i - 5) === east,
  );
  if (candidates.length !== 1) throw new Error("No unique shrine");
  return candidates[0];
}
