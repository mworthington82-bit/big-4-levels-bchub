import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useAnimationControls, useMotionValue, useMotionValueEvent, useReducedMotion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import Stage from "@/components/striker/Stage";
import Tower, { stepY, yToStep } from "@/components/striker/Tower";
import ResultTag from "@/components/striker/ResultTag";
import AttractPanel from "@/components/striker/AttractPanel";
import WoolConfetti from "@/components/striker/WoolConfetti";
import { newRoomCode, useStrikerChannel, type Phase, type Player, type StrikerMsg } from "@/lib/striker/channel";
import { departmentRace, findByUsername, loadBestToday, markSwung, preparePlayer } from "@/lib/striker/lookup";
import * as sound from "@/lib/striker/sound";
import { ST, useStrikerFont } from "@/lib/striker/theme";

const HIT_DEBOUNCE_MS = 3000;
const RESULT_MS = 12000;
const RESET_KEY = "striker_reset_at";
const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

/** Falls under gravity onto a peg at `floor`, with a few bounces. */
const dropTo = (y: ReturnType<typeof useMotionValue<number>>, floor: number, onBounce: (n: number) => void, stale: () => boolean) =>
  new Promise<void>((resolve) => {
    let pos = y.get();
    let v = 0;
    let bounces = 0;
    let last = performance.now();
    const frame = (now: number) => {
      if (stale()) return resolve();
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      v += 4200 * dt;
      pos += v * dt;
      if (pos >= floor) {
        pos = floor;
        bounces += 1;
        onBounce(bounces);
        v = -v * 0.36;
        if (bounces >= 3 || Math.abs(v) < 140) {
          y.set(floor);
          return resolve();
        }
      }
      y.set(pos);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });

const StrikerDisplay = () => {
  useStrikerFont();
  const reduced = !!useReducedMotion();
  const [room] = useState(() => {
    let r = localStorage.getItem("striker_room");
    if (!r) {
      r = newRoomCode();
      localStorage.setItem("striker_room", r);
    }
    return r;
  });
  const [phase, setPhaseState] = useState<Phase>("attract");
  const [player, setPlayerState] = useState<Player | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [ooh, setOoh] = useState(false);
  const [lit, setLit] = useState(0);
  const [ring, setRing] = useState(0);
  const [burst, setBurst] = useState(0);
  const [muted, setMutedState] = useState(false);
  const [best, setBest] = useState<{ firstName: string; steps: number } | null>(null);
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState("");

  const puckY = useMotionValue(stepY(0));
  const shake = useAnimationControls();
  const phaseRef = useRef<Phase>("attract");
  const playerRef = useRef<Player | null>(null);
  const mutedRef = useRef(false);
  const run = useRef(0);
  const lastHit = useRef(0);
  const sendRef = useRef<(m: StrikerMsg) => void>(() => {});

  const announce = useCallback(() => {
    sendRef.current({ t: "state", phase: phaseRef.current, muted: mutedRef.current, name: playerRef.current?.firstName ?? null });
  }, []);
  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
    announce();
  }, [announce]);
  const setPlayer = (p: Player | null) => {
    playerRef.current = p;
    setPlayerState(p);
  };

  const { data: race = [] } = useQuery({ queryKey: ["striker", "department-race"], queryFn: departmentRace, staleTime: 10 * 60 * 1000 });

  useEffect(() => {
    document.title = "Big 4 Strength Test";
    void loadBestToday(localStorage.getItem(RESET_KEY)).then((b) => b && setBest((cur) => (cur && cur.steps >= b.steps ? cur : b)));
  }, []);

  useMotionValueEvent(puckY, "change", (v) => {
    const s = Math.max(0, Math.floor(yToStep(v) + 0.2));
    setLit((cur) => (cur === s ? cur : s));
  });

  const toAttract = useCallback(() => {
    run.current += 1;
    setCount(null);
    setOoh(false);
    setPlayer(null);
    setPhase("attract");
    void animate(puckY, stepY(0), { type: "spring", stiffness: 70, damping: 16 });
  }, [puckY, setPhase]);

  const sendUp = useCallback(async (p: Player) => {
    if (phaseRef.current === "swing") return;
    const id = ++run.current;
    const stale = () => run.current !== id;
    setPlayer(p);
    setCount(null);
    setOoh(false);
    setPhase("name");
    void animate(puckY, stepY(0), { type: "spring", stiffness: 70, damping: 16 });
    await sleep(1700);
    if (stale()) return;
    setPhase("count");
    for (const n of [3, 2, 1]) {
      setCount(n);
      sound.count(n);
      await sleep(850);
      if (stale()) return;
    }
    setCount(null);
    sound.go();
    setPhase("ready");
  }, [puckY, setPhase]);

  const hit = useCallback(async () => {
    const p = playerRef.current;
    const now = Date.now();
    if (phaseRef.current !== "ready" || !p || now - lastHit.current < HIT_DEBOUNCE_MS) return;
    lastHit.current = now;
    const id = ++run.current;
    const stale = () => run.current !== id;
    setPhase("swing");
    sound.thwack();
    void markSwung(p.swingId);
    const isLeader = p.steps >= 9;

    if (reduced) {
      await animate(puckY, stepY(p.steps), { duration: 0.8, ease: "easeOut" });
      if (stale()) return;
      if (isLeader) sound.bell();
      else sound.clunk();
    } else {
      void shake.start({ x: [0, -12, 9, -6, 3, 0], y: [0, 7, -5, 3, -1, 0], transition: { duration: 0.36 } });
      sound.whoosh();
      const peak = isLeader ? 9 : p.steps >= 8 ? 8.8 : 8.6;
      await animate(puckY, stepY(peak), { type: "spring", stiffness: 130, damping: 19, velocity: -2600, restDelta: 1.5, restSpeed: 30 });
      if (stale()) return;
      if (isLeader) {
        setRing((r) => r + 1);
        setBurst((b) => b + 1);
        sound.bell();
        window.setTimeout(() => sound.stab(), 280);
        await sleep(1500);
      } else {
        setOoh(true);
        await sleep(420);
        if (stale()) return;
        await dropTo(puckY, stepY(p.steps), (n) => sound.clunk(n === 1 ? 1 : n === 2 ? 0.5 : 0.25), stale);
        setOoh(false);
      }
      if (stale()) return;
    }

    setBest((cur) => (!cur || p.steps > cur.steps ? { firstName: p.firstName, steps: p.steps } : cur));
    setPhase("result");
    await sleep(RESULT_MS);
    if (!stale()) toAttract();
  }, [puckY, reduced, setPhase, shake, toAttract]);

  const { send } = useStrikerChannel(room, (m) => {
    if (m.t === "send") void sendUp(m.player);
    else if (m.t === "attract") toAttract();
    else if (m.t === "hello") announce();
    else if (m.t === "mute") {
      mutedRef.current = m.muted;
      setMutedState(m.muted);
      sound.setMuted(m.muted);
      announce();
    } else if (m.t === "reset") {
      localStorage.setItem(RESET_KEY, new Date().toISOString());
      setBest(null);
    }
  });
  sendRef.current = send;

  // The USB button is an Enter key. It only counts while "Hit it!" is showing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      sound.unlock();
      if (phaseRef.current !== "ready") return;
      if (e.key === "Enter" || e.key === " " || e.code === "Space") {
        e.preventDefault();
        if (!e.repeat) void hit();
      }
    };
    const onPointer = () => sound.unlock();
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [hit]);

  // Idle: the puck twitches now and then.
  useEffect(() => {
    if (phase !== "attract" || reduced) return;
    const id = window.setInterval(() => {
      if (phaseRef.current === "attract") void animate(puckY, [stepY(0), stepY(0) - 16, stepY(0)], { duration: 0.34, ease: "easeOut" });
    }, 6500);
    return () => window.clearInterval(id);
  }, [phase, reduced, puckY]);

  const submitTyped = async () => {
    setTypedError("");
    try {
      const row = await findByUsername(typed);
      if (!row) return setTypedError("No single match");
      setTyped("");
      (document.activeElement as HTMLElement | null)?.blur();
      void sendUp(await preparePlayer(row));
    } catch {
      setTypedError("Could not look that up");
    }
  };

  const overlay = phase === "name" || phase === "count";
  const showName = player && (phase === "ready" || phase === "swing" || phase === "result");

  return (
    <Stage>
      <motion.div animate={shake} style={{ position: "absolute", inset: 0 }}>
        <Tower
          puckY={puckY}
          lit={lit}
          bulbs={burst && phase !== "attract" && player?.steps === 9 && (phase === "swing" || phase === "result") ? "party" : phase === "attract" ? "chase" : "steady"}
          ring={ring}
          ready={phase === "ready"}
          reduced={reduced}
        />

        {phase === "attract" && <AttractPanel best={best} race={race} reduced={reduced} />}

        {showName && (
          <div style={{ position: "absolute", left: 90, top: 400, width: 600 }}>
            <div style={{ fontSize: 18, fontWeight: 600, letterSpacing: 4, textTransform: "uppercase", color: ST.dim }}>On the mallet</div>
            <div style={{ fontSize: 124, fontWeight: 900, lineHeight: 1, letterSpacing: -4, marginTop: 14, maxWidth: 620, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{player.firstName}</div>
          </div>
        )}

        <AnimatePresence>
          {ooh && (
            <motion.div
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 16 }}
              style={{ position: "absolute", left: 1180, top: 470, fontSize: 150, fontWeight: 900, letterSpacing: -4, lineHeight: 1 }}
            >
              Ooh.
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>{phase === "result" && player && <ResultTag key="tag" player={player} reduced={reduced} />}</AnimatePresence>
        {!reduced && <WoolConfetti burst={burst} />}
      </motion.div>

      {/* Name, then the countdown */}
      <AnimatePresence>
        {overlay && player && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            style={{ position: "absolute", inset: 0, background: "rgba(42,27,15,0.93)", display: "flex", alignItems: "center", justifyContent: "center" }}
          >
            {phase === "name" ? (
              <motion.div
                initial={reduced ? { opacity: 0 } : { scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 180, damping: 14 }}
                style={{ fontSize: player.firstName.length > 9 ? 190 : 280, fontWeight: 900, letterSpacing: -8, lineHeight: 1 }}
              >
                {player.firstName}
              </motion.div>
            ) : (
              count !== null && (
                <motion.div
                  key={count}
                  initial={reduced ? { opacity: 0 } : { scale: 3, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 420, damping: 22 }}
                  style={{ fontSize: 620, fontWeight: 900, color: ST.orange, lineHeight: 1 }}
                >
                  {count}
                </motion.div>
              )
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {phase === "attract" && (
        <>
          {/* Fallback if the live link drops: type a username, then Enter. Masked for the big screen. */}
          <div style={{ position: "absolute", left: 90, bottom: 44, display: "flex", alignItems: "center", gap: 14 }}>
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void submitTyped();
              }}
              aria-label="Username"
              placeholder="Username, then Enter"
              autoComplete="off"
              spellCheck={false}
              style={{ width: 250, padding: "8px 12px", fontSize: 17, fontFamily: ST.font, background: "transparent", color: ST.cream, border: `1px solid ${ST.faint}`, borderRadius: 6, outline: "none", WebkitTextSecurity: "disc" } as React.CSSProperties}
            />
            {typedError && <span style={{ fontSize: 17, color: ST.dim }}>{typedError}</span>}
          </div>
          <div style={{ position: "absolute", right: 70, bottom: 44, display: "flex", alignItems: "center", gap: 16 }}>
            <div style={{ textAlign: "right", fontSize: 17, color: ST.dim, lineHeight: 1.3 }}>
              <div>Control</div>
              <div style={{ fontSize: 24, fontWeight: 800, color: ST.cream, letterSpacing: 3 }}>{room}</div>
              {muted && <div>Sound off</div>}
            </div>
            <div style={{ background: ST.cream, padding: 7, borderRadius: 5, lineHeight: 0 }}>
              <QRCodeSVG value={`${window.location.origin}/admin/striker/control?room=${room}`} size={92} fgColor={ST.ink} bgColor={ST.cream} />
            </div>
          </div>
        </>
      )}
    </Stage>
  );
};

export default StrikerDisplay;
