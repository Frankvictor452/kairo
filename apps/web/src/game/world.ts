import * as T from "three";
import { route, rocks } from "./rules.mts";

// Bake the environment into one vertex-coloured mesh.
export function landscape(menu: boolean) {
  const pos: number[] = [],
    rgb: number[] = [];
  let seed = 147;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const box = new T.BoxGeometry(),
    stone = new T.DodecahedronGeometry(),
    peak = new T.ConeGeometry(0.5, 1, 7),
    pole = new T.CylinderGeometry(0.36, 0.5, 1, 8);
  function put(
    g: T.BufferGeometry,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rz = 0,
    ry = 0,
    rx = 0,
  ) {
    const col = new T.Color(c),
      v = new T.Vector3(),
      r = new T.Euler(rx, ry, rz),
      scale = new T.Vector3(w, h, d);
    const a = g.attributes.position;
    for (let i = 0; i < (g.index?.count ?? a.count); i++) {
      v.fromBufferAttribute(a, g.index?.getX(i) ?? i)
        .multiply(scale)
        .applyEuler(r);
      pos.push(v.x + x, v.y + y, v.z + z);
      rgb.push(col.r, col.g, col.b);
    }
  }
  const moss = "#658444",
    bark = "#513a33",
    gold = "#ffb32a",
    wall = "#bc8153",
    dark = "#563938";
  function tree(x: number, z: number, h: number) {
    put(pole, bark, x, h * 0.5, z, 0.13 * h, h, 0.14 * h, 0.1);
    for (let j = -1; j <= 1; j++) {
      put(
        pole,
        bark,
        x + j * h * 0.17,
        h * 0.75,
        z,
        0.07 * h,
        h * 0.72,
        0.07 * h,
        -j * 0.94,
      );
      put(
        stone,
        ["#275641", "#51783b", "#324f38"][j + 1],
        x + j * h * 0.36,
        h * (j ? 0.96 : 1.14),
        z,
        0.52 * h,
        0.19 * h,
        0.43 * h,
      );
      put(
        stone,
        moss,
        x + j * h * 0.36,
        h * (j ? 1.05 : 1.23),
        z,
        0.45 * h,
        0.12 * h,
        0.42 * h,
      );
    }
  }
  function grass(x: number, z: number) {
    for (let j = -2; j <= 2; j++)
      put(
        peak,
        j % 2 ? "#a1aa44" : "#487036",
        x + j * 0.12,
        0.24,
        z + random() * 0.32,
        0.28,
        0.6 + random() * 0.7,
        0.24,
        -j * 0.55,
      );
  }
  function gate(x: number, z: number, h: number) {
    for (const s of [-1, 1]) {
      const u = x + s * h * 0.44;
      put(box, dark, u, h / 2, z, h * 0.22, h, h * 0.26);
      for (let k = 0; k < 5; k++)
        put(
          box,
          k % 2 ? wall : "#d49a5f",
          u,
          (h * (k + 0.5)) / 5,
          z,
          h * 0.29,
          h * 0.19,
          h * 0.32,
        );
      for (const y of [0.1, 0.88, 0.95])
        put(box, gold, u, h * y, z, h * 0.32, h * 0.035, h * 0.35);
      put(box, "#a43727", u, h * 0.62, z + h * 0.17, h * 0.17, h * 0.43, 0.05);
      put(box, gold, u, h * 0.62, z + h * 0.18, h * 0.1, h * 0.1, 0.06, 0.785);
    }
    put(box, dark, x, h, z, h * 1.38, h * 0.18, h * 0.38);
    put(box, wall, x, h * 1.1, z, h * 1.46, h * 0.08, h * 0.39);
    put(box, gold, x, h, z + 0.21 * h, h * 0.19, h * 0.19, 0.1, 0.785);
    put(box, dark, x, h, z + 0.22 * h, h * 0.11, h * 0.11, 0.11, 0.785);
  }
  put(box, "#a76e49", 0, -0.23, -27, 16, 0.4, 80);
  for (let j = 0; j < (menu ? 26 : 65); j++) {
    const z = 5 - j;
    for (let i = -4; i <= 4; i++)
      put(
        box,
        random() > 0.5 ? "#ce9160" : "#d59c69",
        i,
        0.001,
        z,
        0.98,
        0.025,
        0.98,
        0,
        random() * 0.05,
      );
    for (const s of [-1, 1]) {
      const x = s * (5.2 + random());
      put(stone, "#536637", x, -0.29, z, 1.2, 0.6, 1.1);
      grass(x * 0.91, z);
      if (j % 5 === 0) tree(x * 1.38, z, 3 + random() * 4);
      if (j % 3 === 0)
        put(stone, "#754938", x * 1.9, 0, z, 3, 2 + random() * 7, 4);
      for (let i = 0; i < 1; i++)
        put(
          stone,
          "#eaaf70",
          random() * 9 - 4.5,
          0.02,
          z + random(),
          0.03 + random() * 0.09,
          0.025,
          0.08,
        );
    }
  }
  if (menu) {
    put(pole, dark, 2, 0.12, 0, 7, 0.35, 6);
    put(pole, gold, 2, 0.31, 0, 6.8, 0.05, 5.8);
    put(pole, wall, 2, 0.39, 0, 6.68, 0.13, 5.68);
    gate(3, -13, 7);
    tree(6, -3, 5);
    tree(-2, -6, 4);
    for (let i = 0; i < 22; i++)
      put(
        peak,
        "#674744",
        random() * 55 - 26,
        0,
        -24 - random() * 10,
        12,
        9 + random() * 23,
        13,
      );
    for (let i = 0; i < 12; i++) grass(i * 0.5 - 1, 2 + random());
  } else {
    for (const [x, z] of rocks) {
      put(stone, "#764f40", x, 0.32, z, 1, 0.95, 1);
      grass(x + 0.48, z + 0.4);
    }
    for (const [i, [x, z]] of route.entries()) {
      if (i === 1 || i === 7) gate(x, z, 3.4);
      else if (i === 2) {
        for (let k = -4; k <= 4; k++)
          put(peak, dark, k, 0.38, z, 0.76, 1, 0.78);
      } else if (i === 3) {
        put(stone, dark, x, 1.35, z, 1, 1.3, 0.7);
        put(box, wall, x, 2.52, z, 1.3, 1.25, 1);
        for (const s of [-1, 1]) {
          put(
            box,
            gold,
            x + s * 0.28,
            2.6,
            z + 0.53,
            0.39,
            0.1,
            0.08,
            s * 0.24,
          );
          put(stone, wall, x + s, 1.6, z, 0.46, 0.94, 0.6);
          put(peak, gold, x + s * 0.48, 3.35, z, 0.42, 1, 0.44, -s * 0.33);
        }
      } else {
        for (let k = 0; k < (i === 6 ? 8 : 1); k++) {
          const u = i === 6 ? k - 3.5 : x;
          put(pole, dark, u, 0.55, z, 0.88, 1.1, 0.88);
          put(box, gold, u, 1.3, z, 0.38, 0.38, 0.38, 0.785);
        }
      }
    }
    for (const x of [-4, 4]) {
      put(pole, wall, x, 0.85, 1, 3, 1.7, 3);
      put(peak, "#8f4729", x, 2.25, 1, 4, 1.7, 4);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  g.computeVertexNormals();
  box.dispose();
  stone.dispose();
  peak.dispose();
  pole.dispose();
  return g;
}
