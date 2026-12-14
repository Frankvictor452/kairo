"use client";
import { pilot } from "../chain/pilot.mts";
import { presets, type Graphics } from "../game/graphics.mts";
import dynamic from "next/dynamic";
import {
  useCallback,
  useEffectEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { create } from "zustand";
import {
  bands,
  fresh,
  practice,
  rejected,
  route,
  steps,
  stick,
  type Profile,
} from "../game/rules.mts";
import { volume, tone } from "../game/sound";
import type { open } from "../chain/live";
import {
  savedChoice,
  preference,
  ConnectionError,
  type Choice,
} from "../chain/wallet.mts";
const Pairing = dynamic(() => import("./Pairing"), { ssr: false });

const Scene = dynamic(() => import("../game/Scene"), { ssr: false });
const ui = create<{ panel: string }>(() => ({ panel: "" }));
const show = (panel = "") => ui.setState({ panel });
const names = [
  "Oath stone",
  "Sun gate",
  "Thorn crossing",
  "Stone sentinel",
  "Western beacon",
  "Eastern beacon",
  "Vault of eight",
  "Extraction",
];
const details = [
  "Register your explorer. Your wallet owns this profile.",
  "Your village lost 500 relics. Bring the first home. Three attempts share the same hidden layout.",
  "Pick a trail. One conceals a trap costing one heart.",
  "Offer a rune. A mismatch costs one heart to evade.",
  "Take your only reading from shrine 2.",
  "Take your only reading from shrine 5.",
  "Compare both distances. Choose one shrine, numbered left to right. A miss ends this attempt.",
  "Return to the village to secure your cargo.",
];
function Clues({ p }: { p: Profile }) {
  return (
    <>
      <p>
        West (2) · {bands[p.west ?? -1] || "—"}　 East (5) ·{" "}
        {bands[p.east ?? -1] || "—"}
      </p>
      <small>
        Count spaces from each beacon. Detected = 0, Hot = 1, Warm = 2, Cold = 3
        or more. Find the shrine that fits both.
      </small>
    </>
  );
}
type Session = Awaited<ReturnType<typeof open>>;
export default function Home() {
  const [quality, qualityTo] = useState<Graphics>("Auto"),
    [effects, toggle] = useState(true);
  const [manual, manualMode] = useState(false);
  const [uri, pair] = useState("");
  const [blocked, block] = useState(false);
  const [verified, setVerified] = useState(false),
    [profileLoaded, markLoaded] = useState(false);
  const [intro, setIntro] = useState(true),
    [mode, setMode] = useState(""),
    [p, set] = useState(fresh),
    [near, setNear] = useState(false),
    [busy, wait] = useState(""),
    [error, fail] = useState(""),
    [account, identify] = useState(""),
    [sound, audio] = useState(0.45),
    [lost, loss] = useState(false);
  const panel = ui((s) => s.panel),
    session = useRef<Session | null>(null),
    live = useRef<Awaited<ReturnType<Session["initialize"]>> | null>(null),
    lock = useRef(false),
    resumeId = useRef(0);
  const motion = useRef({ x: 0, y: 0, keys: new Set<string>() });
  const menu = !mode,
    r = p.room,
    done = !!p.recovered || (r === 1 && p.runs >= 3);
  const context = useRef<HTMLButtonElement>(null);
  const clear = useCallback(() => {
    motion.current.keys.clear();
    motion.current.x = motion.current.y = 0;
  }, [motion]);
  const lose = useCallback(
    (v: boolean) => {
      clear();
      loss(v);
    },
    [clear],
  );
  useEffect(() => {
    const t = setTimeout(
      () => {
        setIntro(false);
        sessionStorage.setItem("intro", "1");
      },
      sessionStorage.getItem("intro") ? 0 : 3900,
    );
    const down = (e: KeyboardEvent) => {
      if (e.repeat || window.innerHeight > window.innerWidth) return;
      const k = e.key.toLowerCase();
      if (k === "escape") {
        show(ui.getState().panel || menu ? "" : "Pause");
        return;
      }
      if (ui.getState().panel) return;
      if (k === "e" || k === "f") context.current?.click();
      motion.current.keys.add(k);
    };
    const up = (e: KeyboardEvent) =>
      motion.current.keys.delete(e.key.toLowerCase());
    const pause = () => {
      clear();
      if (!menu && !ui.getState().panel && !lock.current) show("Pause");
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", pause);
    window.addEventListener("resize", clear);
    return () => {
      clearTimeout(t);
      clear();
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", pause);
      window.removeEventListener("resize", clear);
    };
  }, [motion, clear, menu]);
  const restoreWallet = useEffectEvent(() => {
    const attempt = ++resumeId.current;
    const choice = savedChoice(localStorage.getItem(preference));
    if (lock.current || document.hidden) return;
    if (choice && !session.current && menu)
      void run("restore", undefined, choice);
    else if (session.current) {
      const active = session.current;
      void active.checkWallet().catch(() => {
        if (
          attempt !== resumeId.current ||
          active !== session.current ||
          lock.current ||
          document.hidden
        )
          return;
        block(true);
        setVerified(false);
        fail(
          "Wallet session interrupted. Check your account and Sepolia network, then retry.",
        );
        show("Trail interrupted");
      });
    }
  });
  useEffect(() => {
    const t = setTimeout(restoreWallet, 0);
    const resume = () => restoreWallet();
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pageshow", resume);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pageshow", resume);
    };
  }, []);
  function forget() {
    localStorage.removeItem(preference);
    location.reload();
  }
  async function disconnect() {
    if (lock.current) return;
    lock.current = true;
    show();
    wait("Disconnecting");
    try {
      await session.current?.disconnect();
    } finally {
      forget();
    }
  }
  function reset() {
    location.reload();
  }
  async function run(
    kind:
      "connect" | "restore" | "read" | "action" | "retry" | "resume" | "revoke",
    choice?: number,
    source: Choice = "injected",
  ) {
    if (lock.current || (kind === "action" && blocked)) return;
    lock.current = true;
    resumeId.current++;
    clear();
    show();
    fail("");
    wait("Reading trail");
    try {
      if ((kind === "connect" || kind === "restore") && !session.current) {
        wait(
          kind === "restore"
            ? "Restoring wallet"
            : source === "remote"
              ? "Starting WalletConnect"
              : "Approve browser wallet",
        );
        localStorage.setItem(preference, source);
        session.current = await (
          await import("../chain/live")
        ).open(wait, forget, source, kind === "restore", pair);
        identify(session.current.account);
        block(true);
      }
      if (session.current && (!live.current || kind === "retry")) {
        setVerified(false);
        live.current = await session.current.initialize();
        setVerified(true);
        if (kind === "restore") {
          block(false);
          return;
        }
      }
      const client = live.current;
      if (session.current && !client)
        throw new ConnectionError("Retry engine verification.");
      const q = client
        ? kind === "action"
          ? await client.act(
              p,
              choice,
              manual && r >= 2 && r <= 6 ? "manual" : undefined,
            )
          : kind === "resume" || kind === "revoke"
            ? await client.act(p, undefined, kind)
            : await client.read()
        : practice(p, choice);
      if (kind === "resume" || q.room === 7 || q.room < 2) manualMode(false);
      if (kind === "revoke") manualMode(true);
      if (q.room !== r) setNear(false);
      set(q);
      markLoaded(true);
      block(false);
      if (kind !== "connect" && kind !== "retry")
        setMode(client ? "Sepolia" : "Practice");
      tone([250, 330, 392, 104, 620, 824, 987, 523][r]);
      if (q.cargo || q.recovered) {
        tone(659, 0.42, 0.15);
        tone(784, 0.6, 0.32);
      }
      if (q.recovered || (q.room === 1 && r === 7)) show("Homecoming");
      else if (q.room === 7) show("Satchel");
      else if (kind === "action" && [4, 5].includes(r)) show("Signal");
    } catch (e) {
      if (session.current) {
        block(true);
        setVerified(false);
      } else {
        localStorage.removeItem(preference);
        if (kind === "restore") {
          show("Wallet expired");
          return;
        }
      }
      fail(
        e instanceof ConnectionError
          ? e.message
          : rejected(e)
            ? "Wallet request declined. Refresh before continuing."
            : session.current
              ? "Could not verify this step. Check Sepolia, archive access and wallet activity. Refresh before continuing."
              : source === "remote"
                ? "WalletConnect failed. Check the network, approve Sepolia and try again."
                : "No compatible browser wallet or connection failed. Try WalletConnect.",
      );
      show("Trail interrupted");
    } finally {
      lock.current = false;
      wait("");
    }
  }
  function start() {
    clear();
    show();
    setNear(false);
    if (session.current) void run(blocked ? "retry" : "read");
    else {
      set(fresh);
      setMode("Practice");
    }
  }
  const action = () => {
    if (!busy && near && !done) {
      clear();
      show("Interact");
    }
  };
  function adjust(v: number) {
    volume(v);
    audio(v);
  }
  function drag(e: React.PointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const b = e.currentTarget.getBoundingClientRect();
    [motion.current.x, motion.current.y] = stick(
      e.clientX - b.left - b.width / 2,
      e.clientY - b.top - b.height / 2,
    );
    e.currentTarget.style.setProperty("--x", motion.current.x * 30 + "px");
    e.currentTarget.style.setProperty("--y", motion.current.y * 30 + "px");
  }
  return (
    <main onPointerDown={() => volume(sound)}>
      <div className="scene">
        <Scene
          menu={menu}
          room={r}
          paused={!!panel || lost}
          busy={!!busy}
          near={setNear}
          motion={motion}
          lost={lose}
          quality={quality}
          effects={effects}
        />
      </div>
      {menu ? (
        <section className="home">
          <div className="tools">
            <button onClick={() => adjust(sound ? 0 : 0.45)}>
              {sound ? "Sound on" : "Muted"}
            </button>
            <button onClick={() => show("Settings")}>Settings</button>
          </div>
          <article>
            <div className="eyebrow">◆　 THE FIRST RELIC　 ━━━</div>
            <h1>KAIRO</h1>
            <div className="tag">500 stolen relics. One promise.</div>
            <nav>
              <button
                className="gold"
                disabled={!!busy}
                onClick={() => (account ? start() : show("Choose your path"))}
              >
                {account
                  ? blocked
                    ? "Verify adventure"
                    : "Continue adventure"
                  : "Play adventure"}
                　 →
              </button>
              <button onClick={() => show("Wallet")}>
                {account
                  ? account.slice(0, 6) +
                    "…" +
                    account.slice(-4) +
                    (verified ? " · Sepolia" : " · Connected")
                  : "Connect wallet"}
              </button>
              <div>
                <button onClick={() => show("Campaign")}>Campaign</button>
                <button onClick={() => show("Field guide")}>How to play</button>
              </div>
            </nav>
          </article>
          <footer>BUILT ON ZAMA FHE　 　 /　 　 CHAPTER 01</footer>
        </section>
      ) : (
        <>
          <header>
            <div>
              <b>{r ? "♥ ".repeat(p.hp) : "—"}</b>
              <small>
                {mode === "Practice"
                  ? "PRACTICE • OFFLINE"
                  : account.slice(0, 6) + " · Sepolia"}
              </small>
            </div>
            <div className="goal">
              <small>01　 /　 SUNKEN PASS</small>
              {done ? "Journey ended" : steps[r]}
            </div>
            <div>
              ◆ {p.recovered} / 500　
              <button
                onClick={() => {
                  clear();
                  show("Pause");
                }}
              >
                II
              </button>
            </div>
          </header>
          {!panel && !busy && (
            <>
              <div className="direction">
                {near
                  ? "◆ " + names[r]
                  : route[r][0] < -1
                    ? "↖　West trail"
                    : route[r][0] > 1
                      ? "↗　East trail"
                      : "↑　Follow the gold marker"}
                {p.cargo
                  ? " · Carrying relic"
                  : r === 7
                    ? " · Empty satchel"
                    : ""}
              </div>
              <div
                aria-label="Joystick"
                className="pad"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  drag(e);
                }}
                onPointerMove={drag}
                onLostPointerCapture={(e) => {
                  clear();
                  e.currentTarget.removeAttribute("style");
                }}
              >
                <i />
              </div>
              <button
                ref={context}
                className="act gold"
                disabled={!near && !done && !blocked}
                onClick={
                  blocked
                    ? () => void run("retry")
                    : done
                      ? () => show("Homecoming")
                      : action
                }
              >
                {blocked
                  ? "Refresh"
                  : done
                    ? "Results"
                    : r === 4 || r === 5
                      ? "Scan · F"
                      : "Interact · E"}
              </button>
              <button
                className="guide"
                onClick={() => {
                  clear();
                  show("Field guide");
                }}
              >
                ?
              </button>
            </>
          )}
        </>
      )}
      {panel && !busy && (
        <div className="cover">
          <section className="dialog">
            <button className="close" aria-label="Close" onClick={() => show()}>
              ×
            </button>
            <div className="eyebrow">◆　{mode || "KAIRO"}　 /　 01</div>
            <h2>{panel === "Interact" ? names[r] : panel}</h2>
            {panel === "Wallet expired" && (
              <>
                <p>
                  We could not restore this session. Reconnect to check your
                  progress.
                </p>
                <button onClick={() => show("Wallet")}>Reconnect</button>
              </>
            )}
            {panel === "Wallet" &&
              (account ? (
                <>
                  <p>
                    Wallet · {account.slice(0, 8)}…{account.slice(-6)}
                  </p>
                  <button onClick={() => void disconnect()}>
                    Disconnect wallet
                  </button>
                </>
              ) : (
                <>
                  <p>Ethereum Sepolia · choose your wallet</p>
                  <button
                    className="gold"
                    onClick={() => void run("connect", undefined, "remote")}
                  >
                    WalletConnect · Mobile or QR
                  </button>
                  <small>MetaMask, Trust Wallet and compatible apps</small>
                  <button onClick={() => void run("connect")}>
                    Browser wallet
                  </button>
                </>
              ))}
            {panel === "Choose your path" && (
              <>
                <p>
                  {pilot
                    ? "Session pilot • Approve entry and extraction. Sign one private read. Five sponsored steps expire after 30 minutes. Separate tutorial progress."
                    : "Live adventure uses eight Sepolia transactions and a private read signature. You approve each write and pay test ETH gas."}
                </p>
                <button className="gold" onClick={() => show("Wallet")}>
                  Connect wallet
                </button>
                {location.protocol === "https:" && (
                  <a
                    className="walletLink"
                    rel="noreferrer"
                    href={
                      "https://link.metamask.io/dapp/" + location.host + "/"
                    }
                  >
                    Open in MetaMask Mobile ↗
                  </a>
                )}
                <button onClick={start}>
                  Offline practice · no blockchain
                </button>
              </>
            )}
            {panel === "Interact" && (
              <>
                <p>
                  {r === 7 && !p.cargo
                    ? "Leave empty-handed? This attempt earns no reward."
                    : details[r]}
                </p>
                {r === 6 && <Clues p={p} />}
                {account && (
                  <small>
                    {!pilot || r === 7 || manual
                      ? "Sepolia · wallet approval and gas required"
                      : r < 2
                        ? "Entry starts a 30-minute key for trap, guardian, two scans and shrine only. No transfers. Revoke in Pause. One private read signature."
                        : "Sponsored step · Pause to renew or revoke"}
                  </small>
                )}
                {[2, 3, 6].includes(r) ? (
                  <div className="choices">
                    {Array.from({ length: r === 6 ? 8 : 4 }, (_, i) => (
                      <button key={i} onClick={() => void run("action", i)}>
                        {r === 3
                          ? ["☀ Sun", "☾ Moon", "◇ Stone", "≈ Tide"][i]
                          : i}
                      </button>
                    ))}
                  </div>
                ) : (
                  <button className="gold" onClick={() => void run("action")}>
                    {pilot && account && r < 2
                      ? "Authorize tutorial"
                      : steps[r]}
                  </button>
                )}
              </>
            )}
            {panel === "Field guide" && (
              <>
                <p>
                  Walk toward the gold diamond with the stick, WASD or arrows.
                  Approach each landmark and press E. Use F to scan. Esc pauses.
                </p>
                <Clues p={p} />
              </>
            )}
            {panel === "Signal" && <Clues p={p} />}
            {panel === "Satchel" && (
              <p>
                {p.cargo
                  ? "Relic secured in your satchel. Reach the final gate to bank it."
                  : "The shrine was empty. Return through the gate."}
              </p>
            )}
            {panel === "Campaign" && (
              <p>
                {profileLoaded && !blocked && (account || mode)
                  ? p.recovered
                  : "—"}{" "}
                / 500 relics　·　01 Sunken Pass
                <br />
                02 – 500　 Locked · upcoming
              </p>
            )}
            {panel === "Homecoming" && (
              <p>
                {mode === "Practice"
                  ? "Practice only • No on-chain reward. "
                  : ""}
                {p.recovered
                  ? "First relic returned • " + p.xp + " XP • Level 2 upcoming"
                  : "Empty-handed • " + (3 - p.runs) + " attempts left"}
              </p>
            )}
            {panel === "Trail interrupted" && <p>{error}</p>}
            {panel === "Settings" && (
              <>
                <div className="choices">
                  {presets.map((q) => (
                    <button
                      key={q}
                      aria-pressed={q === quality}
                      onClick={() => qualityTo(q)}
                    >
                      {q}
                    </button>
                  ))}
                </div>
                <label>
                  <input
                    type="checkbox"
                    checked={effects}
                    onChange={(e) => toggle(e.target.checked)}
                  />{" "}
                  Dust and beacon light (Medium+)
                </label>
                <label>
                  Volume{" "}
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step=".05"
                    value={sound}
                    onChange={(e) => adjust(Number(e.target.value))}
                  />
                </label>
                {typeof document !== "undefined" &&
                  document.fullscreenEnabled && (
                    <button
                      onClick={() =>
                        document.fullscreenElement
                          ? document.exitFullscreen()
                          : document.documentElement.requestFullscreen()
                      }
                    >
                      Toggle fullscreen
                    </button>
                  )}
              </>
            )}
            {panel === "Pause" && (
              <>
                <button onClick={() => show("Field guide")}>Field guide</button>
                <button onClick={() => show("Settings")}>Settings</button>
              </>
            )}
            {pilot &&
              account &&
              panel === "Pause" &&
              r >= 2 &&
              r <= 6 &&
              !blocked && (
                <>
                  <button onClick={() => void run("resume")}>
                    Renew 30 min · pay gas
                  </button>
                  <button onClick={() => void run("revoke")}>
                    Revoke session · pay gas
                  </button>
                  <button onClick={() => manualMode(!manual)}>
                    {manual ? "Use sponsor" : "Pay each step yourself"}
                  </button>
                </>
              )}
            {account && ["Pause", "Trail interrupted"].includes(panel) && (
              <button onClick={() => void run(blocked ? "retry" : "read")}>
                {blocked ? "Retry verification" : "Refresh from Sepolia"}
              </button>
            )}
            {!menu && ["Pause", "Homecoming"].includes(panel) && (
              <button
                onClick={() => {
                  setMode("");
                  show();
                  if (!account) set(fresh);
                }}
              >
                Main menu{account ? "" : " · reset practice"}
              </button>
            )}
            {!["Wallet", "Interact", "Choose your path"].includes(panel) && (
              <button className="gold" onClick={() => show()}>
                Continue
              </button>
            )}
          </section>
        </div>
      )}
      {uri && <Pairing uri={uri} cancel={forget} />}
      {busy && !uri && (
        <div className="waiting" role="status">
          ◆　{busy}…{" "}
          {busy === "Starting WalletConnect" ||
          busy === "Restoring wallet" ||
          busy === "Approve browser wallet" ? (
            <button onClick={forget}>Cancel</button>
          ) : null}
        </div>
      )}
      {intro && (
        <div className="intro">
          <h1>KAIRO</h1>
          <h2>Built on Zama FHE</h2>
          <button
            onClick={() => {
              sessionStorage.setItem("intro", "1");
              setIntro(false);
            }}
          >
            Skip →
          </button>
        </div>
      )}
      {lost && (
        <div className="cover">
          <button onClick={reset}>Graphics interrupted · Reload</button>
        </div>
      )}
      <div className="portrait">↻　 Rotate to landscape</div>
    </main>
  );
}
