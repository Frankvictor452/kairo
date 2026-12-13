export const presets = ["Auto", "Low", "Medium", "High"] as const;
export type Graphics = (typeof presets)[number];
export function initialDpr(
  p: Graphics,
  mobile: boolean,
  cores: number,
  native: number,
) {
  const automatic = cores <= 4 ? "Low" : mobile ? "Medium" : "High";
  return Math.min(
    native,
    { Low: 0.75, Medium: 1, High: 1.5 }[p === "Auto" ? automatic : p],
  );
}
export function adjustDpr(current: number, ceiling: number, fps: number) {
  return Math.min(
    ceiling,
    Math.max(0.625, current + (fps < 26 ? -0.125 : fps > 52 ? 0.125 : 0)),
  );
}
