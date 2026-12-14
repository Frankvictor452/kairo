export const actions = [
  "register",
  "startRun",
  "crossTrap",
  "faceGuardian",
  "moveAndScan",
  "moveAndScan",
  "collect",
  "extract",
] as const;
export const steps = [
  "Take the oath",
  "Leave the village",
  "Cross the trap",
  "Face the guardian",
  "Scan west",
  "Scan east",
  "Search the shrines",
  "Return through the gate",
];
export const bands = ["Cold", "Warm", "Hot", "Detected"];
export type Profile = {
  room: number;
  nonce: bigint;
  runs: number;
  hp: number;
  recovered: number;
  xp: number;
  cargo: boolean;
  west?: number;
  east?: number;
};
export const fresh: Profile = {
  room: 0,
  nonce: 0n,
  runs: 0,
  hp: 0,
  recovered: 0,
  xp: 0,
  cargo: false,
};
export function check(ok: unknown): asserts ok {
  if (!ok) throw Error("Verification failed");
}
export function input(p: Profile, c?: number) {
  check(actions[p.room] && !p.recovered && !(p.room === 1 && p.runs >= 3));
  if ([2, 3, 6].includes(p.room))
    check(
      c !== undefined &&
        Number.isInteger(c) &&
        c >= 0 &&
        c < (p.room === 6 ? 8 : 4),
    );
  if (p.room === 5) check(p.west !== undefined);
  if (p.room === 6)
    check(
      Array.from({ length: 8 }, (_, i) => i).filter(
        (i) =>
          Math.max(0, 3 - Math.abs(i - 2)) === p.west &&
          Math.max(0, 3 - Math.abs(i - 5)) === p.east,
      ).length === 1,
    );
  return p.room === 0
    ? []
    : p.room === 4 || p.room === 5
      ? [p.nonce, p.room + 1]
      : [p.nonce];
}
export function next(p: Profile) {
  return {
    room: p.room === 7 ? 1 : p.room + 1,
    nonce: p.nonce + (p.room ? 1n : 0n),
    runs: p.runs + Number(p.room === 1),
  };
}
export function matches(
  p: ReturnType<typeof next>,
  s: readonly [bigint, number, number],
) {
  return p.nonce === s[0] && p.runs === s[1] && p.room === s[2];
}
export function personal(values: unknown[]) {
  const [hp, xp, recovered, level, cargo] = values;
  check(
    typeof hp === "bigint" &&
      hp >= 1n &&
      hp <= 3n &&
      typeof cargo === "boolean" &&
      (recovered === 0n || recovered === 1n) &&
      level === recovered + 1n &&
      xp === (recovered ? 97n + hp : 0n),
  );
  return {
    hp: Number(hp),
    xp: Number(xp),
    recovered: Number(recovered),
    cargo,
  };
}
export function signal(v: unknown) {
  check(typeof v === "bigint" && v >= 0n && v <= 3n);
  return Number(v);
}
export function rejected(e: unknown): boolean {
  return (
    !!e &&
    typeof e === "object" &&
    (("code" in e && [4001, 5000, 5001, 5002, 5003].includes(Number(e.code))) ||
      ("cause" in e && rejected(e.cause)))
  );
}
// Independent public training exercise. No encryption or persistence.
export function practice(p: Profile, c?: number): Profile {
  input(p, c);
  const q = { ...p, ...next(p) };
  switch (p.room) {
    case 0:
    case 1:
      return { ...q, hp: 3, west: undefined, east: undefined };
    case 2:
    case 3:
      return { ...q, hp: p.hp - Number(c === 0) };
    case 4:
      return { ...q, west: 2 };
    case 5:
      return { ...q, east: 1 };
    case 6:
      return { ...q, cargo: c === 3 };
    case 7:
      return {
        ...q,
        recovered: Number(p.cargo),
        cargo: false,
        xp: p.cargo ? 97 + p.hp : 0,
      };
    default:
      throw Error();
  }
}
export const route = [
  [0, 0],
  [0, -7],
  [-2, -15],
  [2, -23],
  [-2.45, -31],
  [2.45, -39],
  [0, -47],
  [0, -55],
];
export const rocks = [
  [-3, -4],
  [2, -11],
  [-2, -19],
  [2, -27],
  [-3, -35],
  [2, -43],
  [-2, -51],
];
export function walk(x: number, z: number, room: number) {
  return (
    Math.abs(x) < 4.65 &&
    !(Math.abs(z + 7) < 0.8 && Math.abs(Math.abs(x) - 1.5) < 0.75) &&
    !(z > -0.65 && Math.abs(x) > 2.25) &&
    z < 3 &&
    z >= route[room][1] + 0.9 &&
    rocks.every(([a, b]) => Math.hypot(a - x, b - z) > 1.22)
  );
}
export function stick(x: number, y: number) {
  const d = Math.max(40, Math.hypot(x, y));
  return [x / d, y / d];
}
