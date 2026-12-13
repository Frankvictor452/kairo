import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { initialDpr, adjustDpr, type Graphics } from "./graphics.mts";
import { memo, useEffect, useMemo, useRef } from "react";
import * as T from "three";
import { landscape } from "./world";
import { route, walk } from "./rules.mts";
import { tone } from "./sound";
type Props = {
  menu: boolean;
  room: number;
  paused: boolean;
  busy: boolean;
  near: (v: boolean) => void;
  lost: (value: boolean) => void;
  quality: Graphics;
  effects: boolean;
  motion: React.RefObject<{ x: number; y: number; keys: Set<string> }>;
};
const black = "#201e26",
  skin = "#87432b",
  gold = "#ffbf0a";
function Part({
  p,
  s,
  c,
  r = 0,
  round = false,
}: {
  p: [number, number, number];
  s: [number, number, number];
  c: string;
  r?: number;
  round?: boolean;
}) {
  return (
    <mesh position={p} scale={s} rotation-z={r}>
      {round ? <dodecahedronGeometry args={[0.55]} /> : <boxGeometry />}
      <meshStandardMaterial color={c} flatShading />
    </mesh>
  );
}
function Stage({
  menu,
  room,
  motion,
  near,
  paused,
  busy,
  lost,
  quality,
  effects,
}: Props) {
  const geo = useMemo(() => landscape(menu), [menu]);
  const body = useRef<T.Group>(null!),
    marker = useRef<T.Group>(null!),
    limbs = useRef<T.Group[]>([]);
  const { gl, setDpr, invalidate } = useThree();
  const mobile = matchMedia("(pointer:coarse)").matches;
  const ceiling = initialDpr(
    quality,
    mobile,
    navigator.hardwareConcurrency,
    devicePixelRatio,
  );
  const target = useMemo(() => new T.Vector3(), []);
  const dust = useRef<T.Points>(null);
  const particles = useMemo(
    () =>
      new Float32Array(
        Array.from({ length: 144 }, (_, i) =>
          i % 3 === 1 ? 1 + Math.sin(i) * 0.88 : Math.sin(i * 14.13) * 5,
        ),
      ),
    [],
  );
  const rich = effects && ceiling > 0.75;

  const [tx, tz] = route[room];
  const where = useRef({
    x: 0,
    z: Math.min(2.7, tz + 6),
    close: false,
    phase: 0,
    frames: 0,
    seconds: 0,
    time: 0,
  });
  useEffect(() => {
    const canvas = gl.domElement;
    const onLoss = (e: Event) => {
      e.preventDefault();
      lost(true);
    };
    const restore = () => {
      lost(false);
      invalidate();
    };
    canvas.addEventListener("webglcontextlost", onLoss);
    canvas.addEventListener("webglcontextrestored", restore);
    return () => {
      canvas.removeEventListener("webglcontextlost", onLoss);
      canvas.removeEventListener("webglcontextrestored", restore);
      geo.dispose();
    };
  }, [geo, gl, lost, invalidate]);
  useFrame(({ clock, camera, size }, dt) => {
    const t = clock.elapsedTime,
      a = where.current,
      b = body.current;
    if (room === 1 && a.z < -7) {
      a.z = 2;
      a.x = 0;
      a.time = 0;
      a.close = false;
    }
    if (dt < 1 && !paused) {
      a.seconds += dt;
      a.frames++;
    }
    if (a.seconds >= 2 || gl.getPixelRatio() > ceiling) {
      const next =
        quality === "Auto"
          ? adjustDpr(
              gl.getPixelRatio(),
              ceiling,
              a.frames / Math.max(0.001, a.seconds),
            )
          : ceiling;
      if (gl.getPixelRatio() !== next) setDpr(next);
      a.seconds = 0;
      a.frames = 0;
    }
    if (dust.current)
      dust.current.position.set(
        Math.sin(t * 0.5),
        0.45 + 0.35 * Math.sin(t),
        menu ? 0 : a.z - 3,
      );
    const key = (s: string, k: string) =>
      +(motion.current.keys.has(s) || motion.current.keys.has(k));
    let dx = motion.current.x + key("d", "arrowright") - key("a", "arrowleft"),
      dz = motion.current.y + key("s", "arrowdown") - key("w", "arrowup");
    const l = Math.hypot(dx, dz);
    const move =
      !menu &&
      !paused &&
      !busy &&
      l > 0.12 &&
      document.visibilityState === "visible" &&
      size.width > size.height;
    if (move) {
      const v = (Math.min(0.125, dt) * 4.8) / Math.max(1, l);
      dx *= v;
      dz *= v;
      if (walk(a.x + dx, a.z, room)) a.x += dx;
      if (walk(a.x, a.z + dz, room)) a.z += dz;
      b.rotation.y = Math.atan2(dx, dz);
      const old = a.phase;
      a.phase += Math.hypot(dx, dz) * 2.7;
      if (Math.floor(a.phase / Math.PI) !== Math.floor(old / Math.PI))
        tone(84, 0.08);
    }
    const close = Math.hypot(tx - a.x, tz - a.z) < 2.85;
    if (!menu && close !== a.close) {
      near(close);
      a.close = close;
    }
    const stride = move ? Math.sin(a.phase) * Math.min(1, l) : 0;
    limbs.current.forEach(
      (limb, i) =>
        (limb.rotation.x =
          busy && i === 1
            ? -1.25 + Math.sin(t * 4) * 0.2
            : stride * [0.75, -0.75, -0.7, 0.7][i]),
    );
    const bob = 0.018 * Math.sin(t * 2.6) + 0.08 * Math.abs(stride);
    if (menu) {
      b.position.set(2, 0.46 + bob, 0);
      b.rotation.y = -0.44 + 0.07 * Math.sin(t);
      camera.position.set(1.8 + Math.sin(t * 0.23) * 0.4, 1.72, 4.5);
      camera.lookAt(0.72, 1.64, 0);
    } else {
      b.position.set(a.x, bob, a.z);
      const blend = a.time ? 1 - Math.exp(-dt * 8) : 1;
      a.time = t;
      camera.position.lerp(target.set(a.x * 0.72, 7.1, a.z + 5.7), blend);
      camera.lookAt(camera.position.x, 0, camera.position.z - 7.8);
      marker.current.position.set(
        tx,
        (room === 3 || room === 1 || room === 7 ? 4.5 : 2.35) +
          Math.sin(t * 3) * 0.18,
        tz,
      );
      marker.current.rotation.y = t * 2;
    }
  });
  return (
    <>
      <color attach="background" args={["#ffcd8a"]} />
      <fog
        attach="fog"
        args={[menu ? "#f9ab62" : "#f7bb78", menu ? 4 : 10, menu ? 42 : 29]}
      />
      <hemisphereLight args={["#fff0d2", "#d79886", 1.65]} />
      <directionalLight
        position={[-3, 4, 6]}
        intensity={1.22}
        color="#fff4dc"
      />
      <directionalLight position={[5, 8, -4]} intensity={3} color="#ffdf91" />
      <mesh geometry={geo}>
        <meshStandardMaterial vertexColors flatShading />
      </mesh>
      {menu ? (
        <mesh position={[1, 5, -19]}>
          <sphereGeometry args={[2, 32, 16]} />
          <meshBasicMaterial color="#fffdd4" fog={false} />
        </mesh>
      ) : (
        <group ref={marker}>
          <mesh>
            <octahedronGeometry args={[0.44]} />
            <meshBasicMaterial color="#ffe025" />
          </mesh>
          {rich && <pointLight color={gold} intensity={7} distance={5} />}
        </group>
      )}
      {rich && (
        <points ref={dust}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[particles, 3]}
            />
          </bufferGeometry>
          <pointsMaterial
            size={0.035}
            color="#fff7b2"
            transparent
            opacity={0.74}
            depthWrite={false}
          />
        </points>
      )}
      <group ref={body}>
        <mesh rotation-x={-Math.PI / 2} position-y={0.033}>
          <circleGeometry args={[0.55, mobile || ceiling < 1 ? 8 : 24]} />
          <meshBasicMaterial transparent opacity={0.44} color="#31181a" />
        </mesh>
        <Part p={[0, 1.03, 0]} s={[0.61, 0.72, 0.37]} c={black} />
        <Part p={[0, 1.15, 0.2]} s={[0.085, 0.7, 0.05]} c="#a45e2a" r={-0.7} />
        <Part p={[0, 0.83, 0]} s={[0.67, 0.1, 0.43]} c="#70442b" />
        <Part p={[0, 0.83, 0.23]} s={[0.15, 0.11, 0.025]} c={gold} />
        <Part p={[0, 1.16, -0.25]} s={[0.5, 0.53, 0.27]} c="#483433" />
        <Part p={[0, 1.23, -0.395]} s={[0.51, 0.07, 0.04]} c={gold} />
        <Part p={[0, 1.42, 0]} s={[0.72, 0.26, 0.58]} c={gold} round />
        <Part
          p={[-0.22, 1.28, -0.25]}
          s={[0.18, 0.5, 0.1]}
          c={gold}
          r={-0.46}
        />
        <Part p={[0, 1.77, 0]} s={[0.68, 0.75, 0.61]} c={skin} round />
        <Part p={[0, 1.7, 0.307]} s={[0.098, 0.105, 0.082]} c="#a85630" round />
        <Part p={[0, 1.59, 0.282]} s={[0.12, 0.022, 0.028]} c="#412127" />
        <Part p={[0, 2, -0.04]} s={[0.76, 0.5, 0.69]} c="#16151c" round />
        {Array.from({ length: 17 }, (_, i) => (
          <Part
            key={i}
            p={[
              0.31 * Math.sin(i * 2.4),
              2.03 + Math.sin(i * 7) * 0.06,
              0.27 * Math.cos(i * 2.4),
            ]}
            s={[0.15, 0.35, 0.15]}
            r={Math.sin(i) * 0.4}
            c={i % 2 ? "#201c24" : "#15151a"}
            round
          />
        ))}
        {[-1, 1].map((s, i) => (
          <group key={i}>
            <Part p={[s * 0.34, 1.73, 0]} s={[0.1, 0.17, 0.1]} c={skin} round />
            <Part p={[s * 0.35, 1.67, 0.03]} s={[0.05, 0.055, 0.07]} c={gold} />
            <Part
              p={[s * 0.145, 1.78, 0.291]}
              s={[0.095, 0.108, 0.044]}
              c="#17151b"
              round
            />
            <Part
              p={[s * 0.145 - 0.014, 1.8, 0.313]}
              s={[0.025, 0.024, 0.015]}
              c="white"
            />
            <Part
              p={[s * 0.15, 1.86, 0.283]}
              s={[0.154, 0.039, 0.04]}
              c={black}
              r={s * 0.17}
            />
            <group
              position={[s * 0.39, 1.33, 0]}
              ref={(o) => {
                if (o) limbs.current[i] = o;
              }}
            >
              <Part p={[0, -0.15, 0]} s={[0.19, 0.38, 0.29]} c={black} />
              <Part p={[0, -0.27, 0]} s={[0.2, 0.06, 0.31]} c={gold} />
              <Part p={[0, -0.47, 0.02]} s={[0.17, 0.29, 0.22]} c={skin} />
              <Part p={[0, -0.61, 0.05]} s={[0.21, 0.16, 0.25]} c={black} />
              {i === 1 && (
                <Part
                  p={[0.07, -0.54, 0.14]}
                  s={[0.16, 0.14, 0.12]}
                  c="#27ffe5"
                />
              )}
            </group>
            <group
              position={[s * 0.16, 0.78, 0]}
              ref={(o) => {
                if (o) limbs.current[i + 2] = o;
              }}
            >
              <Part p={[0, -0.3, 0]} s={[0.26, 0.6, 0.31]} c="#282732" />
              <Part p={[0, -0.59, 0]} s={[0.28, 0.23, 0.34]} c="#52352a" />
              <Part p={[0, -0.51, 0]} s={[0.29, 0.055, 0.35]} c={gold} />
              <Part p={[0, -0.69, 0.065]} s={[0.29, 0.16, 0.48]} c={black} />
            </group>
          </group>
        ))}
      </group>
    </>
  );
}
function Scene(p: Props) {
  return (
    <Canvas
      key={String(p.menu)}
      frameloop={p.paused && !p.menu && !p.busy ? "demand" : "always"}
      dpr={initialDpr(
        p.quality,
        matchMedia("(pointer:coarse)").matches,
        navigator.hardwareConcurrency,
        devicePixelRatio,
      )}
      gl={{ antialias: false, alpha: false }}
      camera={{ fov: p.menu ? 40 : 52, far: 75 }}
      fallback={<p>WebGL 2 required</p>}
    >
      <Stage {...p} />
    </Canvas>
  );
}

export default memo(Scene);
