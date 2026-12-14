import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useAnimationControls, useMotionValue, useMotionValueEvent, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import Stage, { STAGE_H, STAGE_W } from "@/components/striker/Stage";
import Tower, { CX, PUCK, stepY, yToStep } from "@/components/striker/Tower";
import tile from "@/assets/big4-tile.png";
import ResultTag, { type Reaction } from "@/components/striker/ResultTag";
import AttractPanel from "@/components/striker/AttractPanel";
import WoolConfetti from "@/components/striker/WoolConfetti";
import { newRoomCode, useStrikerChannel, type Phase, type Player, type StrikerMsg } from "@/lib/striker/channel";
import { isNewFastest, validReaction, voiceForResult, type Fastest, type Highlight } from "@/lib/striker/highlights";
import { departmentRace, findByUsername, loadToday, markSwung, preparePlayer } from "@/lib/striker/lookup";
import * as sound from "@/lib/striker/sound";
import { ST, useStrikerFont } from "@/lib/striker/theme";

const HIT_DEBOUNCE_MS = 3000;
const RESULT_MS = 12000;
const RESET_KEY = "striker_reset_at";
const PEAK_HOLD_MS = 1100;
const CAM_ZOOM = 1.25;
const REPLAY_EVERY_MS = 20000;
const REPLAY_HOLD_MS = 3600;
const ATTRACT_VOICE_EVERY_MS = 120000;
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
  const [voiceOff, setVoiceOffState] = useState(false);
  const [fastest, setFastestState] = useState<Fastest[]>([]);
  const [reaction, setReaction] = useState<Reaction | null>(null);
  const [falseStart, setFalseStart] = useState(0);
  const [replay, setReplay] = useState<Highlight | null>(null);
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState("");

  const puckY = useMotionValue(stepY(0));
  // Camera: zooms in on the tower and follows the puck, never past the edges of the stage.
  const camS = useMotionValue(1);
  const camY = useSpring(puckY, { stiffness: 140, damping: 26 });
  const camX = useTransform(camS, (s) => -Math.min(Math.max(CX - STAGE_W / s / 2, 0), STAGE_W - STAGE_W / s) * s);
  const camTop = useTransform([camS, camY], ([s, y]: number[]) => {
    const viewH = STAGE_H / s;
    return -Math.min(Math.max(y - viewH * 0.6, 0), STAGE_H - viewH) * s;
  });
  const ghostY = useMotionValue(stepY(0));
  const ghostO = useMotionValue(0);
  const shake = useAnimationControls();
  const phaseRef = useRef<Phase>("attract");
  const playerRef = useRef<Player | null>(null);
  const mutedRef = useRef(false);
  const voiceOffRef = useRef(false);
  const fastestRef = useRef<Fastest[]>([]);
  const highlights = useRef<Highlight[]>([]);
  const replayIdx = useRef(0);
  const replayRun = useRef(0);
  const readyAt = useRef(0);
  const lastSave = useRef<Promise<void>>(Promise.resolve());
  const lastAttractVoice = useRef(0);
  const falseTimer = useRef(0);
  const run = useRef(0);
  const lastHit = useRef(0);
  const sendRef = useRef<(m: StrikerMsg) => void>(() => {});

  const announce = useCallback(() => {
    sendRef.current({ t: "state", phase: phaseRef.current, muted: mutedRef.current, voiceOff: voiceOffRef.current, name: playerRef.current?.firstName ?? null });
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

  const setFastest = (f: Fastest[]) => {
    fastestRef.current = f;
    setFastestState(f);
  };

  /** Score to beat, fastest hands and replays, read back from today's swing log. */
  const refreshToday = useCallback(async () => {
    try {
      await lastSave.current;
      const t = await loadToday(localStorage.getItem(RESET_KEY));
      setBest(t.best);
      setFastest(t.fastest);
      highlights.current = t.highlights;
    } catch {
      // Keep what is on screen; the next round reads it again.
    }
  }, []);

  const stopReplay = useCallback(() => {
    replayRun.current += 1;
    ghostO.set(0);
    setReplay(null);
  }, [ghostO]);

  const { data: race = [] } = useQuery({ queryKey: ["striker", "department-race"], queryFn: departmentRace, staleTime: 10 * 60 * 1000 });

  useEffect(() => {
    document.title = "Big 4 Strength Test";
    void refreshToday();
  }, [refreshToday]);

  useMotionValueEvent(puckY, "change", (v) => {
    const s = Math.max(0, Math.floor(yToStep(v) + 0.2));
    setLit((cur) => (cur === s ? cur : s));
  });

  const toAttract = useCallback(() => {
    run.current += 1;
    setCount(null);
    setOoh(false);
    setPlayer(null);
    setReaction(null);
    sound.stopDrumroll();
    void animate(camS, 1, { duration: 0.5, ease: "easeOut" });
    setPhase("attract");
    void animate(puckY, stepY(0), { type: "spring", stiffness: 70, damping: 16 });
    void refreshToday();
  }, [puckY, camS, setPhase, refreshToday]);

  const sendUp = useCallback(async (p: Player) => {
    if (phaseRef.current === "swing") return;
    const id = ++run.current;
    const stale = () => run.current !== id;
    stopReplay();
    setPlayer(p);
    setCount(null);
    setOoh(false);
    setReaction(null);
    setPhase("name");
    void sound.say("sendup");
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
    // The reaction clock starts the moment "Hit it!" appears.
    readyAt.current = performance.now();
  }, [puckY, setPhase, stopReplay]);

  const hit = useCallback(async (at: number) => {
    const p = playerRef.current;
    const now = Date.now();
    if (phaseRef.current !== "ready" || !p || now - lastHit.current < HIT_DEBOUNCE_MS) return;
    lastHit.current = now;
    const id = ++run.current;
    const stale = () => run.current !== id;
    setPhase("swing");
    sound.thwack();
    const raw = Math.max(0, Math.round(at - readyAt.current));
    const ms = validReaction(raw) ? raw : null;
    const react: Reaction = { ms, newFastest: isNewFastest(ms, fastestRef.current) };
    setReaction(react);
    lastSave.current = markSwung(p.swingId, ms).catch(() => {});
    const isLeader = p.steps >= 9;

    if (reduced) {
      await animate(puckY, stepY(p.steps), { duration: 0.8, ease: "easeOut" });
      if (stale()) return;
      if (isLeader) sound.bell();
      else sound.clunk();
    } else {
      sound.drumroll();
      void animate(camS, CAM_ZOOM, { duration: 0.9, ease: [0.3, 0, 0.2, 1] });
      void shake.start({ x: [0, -12, 9, -6, 3, 0], y: [0, 7, -5, 3, -1, 0], transition: { duration: 0.36 } });
      sound.whoosh();
      const peak = isLeader ? 9 : p.steps >= 8 ? 8.8 : 8.6;
      await animate(puckY, stepY(peak), { type: "spring", stiffness: 130, damping: 19, velocity: -2600, restDelta: 1.5, restSpeed: 30 });
      if (stale()) return;
      if (isLeader) {
        // The camera stays on the bell while it bursts.
        sound.stopDrumroll(true);
        setRing((r) => r + 1);
        setBurst((b) => b + 1);
        sound.bell();
        window.setTimeout(() => sound.stab(), 280);
        await sleep(1500);
        if (stale()) return;
        void sound.say("leader");
        await sleep(1400);
      } else {
        // Hold at the top with the drumroll, then "Ooh." and the drop.
        await sleep(PEAK_HOLD_MS / 2);
        if (stale()) return;
        void sound.say("ooh");
        await sleep(PEAK_HOLD_MS / 2);
        if (stale()) return;
        sound.stopDrumroll(true);
        setOoh(true);
        void animate(camS, 1, { duration: 1.1, ease: [0.4, 0, 0.2, 1] });
        await dropTo(puckY, stepY(p.steps), (n) => sound.clunk(n === 1 ? 1 : n === 2 ? 0.5 : 0.25), stale);
        setOoh(false);
      }
      if (stale()) return;
      void animate(camS, 1, { duration: 0.9, ease: [0.4, 0, 0.2, 1] });
    }

    if (ms !== null) {
      const mine = { firstName: p.firstName, ms };
      setFastest([...fastestRef.current, mine].sort((a, b) => a.ms - b.ms).slice(0, 3));
    }
    // The announcer: a line for the result (the bell ringer line has already been said), then any new record.
    void (async () => {
      await sleep(600);
      if (stale()) return;
      if (!isLeader || reduced) await sound.say(voiceForResult(p));
      if (stale() || !react.newFastest) return;
      sound.ping();
      void sound.say("fastest");
    })();

    setBest((cur) => (!cur || p.steps > cur.steps ? { firstName: p.firstName, steps: p.steps } : cur));
    setPhase("result");
    await sleep(RESULT_MS);
    if (!stale()) toAttract();
  }, [puckY, camS, reduced, setPhase, shake, toAttract]);

  const { send } = useStrikerChannel(room, (m) => {
    if (m.t === "send") void sendUp(m.player);
    else if (m.t === "attract") toAttract();
    else if (m.t === "hello") announce();
    else if (m.t === "mute") {
      mutedRef.current = m.muted;
      setMutedState(m.muted);
      sound.setMuted(m.muted);
      announce();
    } else if (m.t === "voice") {
      voiceOffRef.current = m.off;
      setVoiceOffState(m.off);
      sound.setVoiceOff(m.off);
      announce();
    } else if (m.t === "reset") {
      // Clears the score to beat, the fastest hands and the replays together.
      localStorage.setItem(RESET_KEY, new Date().toISOString());
      setBest(null);
      setFastest([]);
      highlights.current = [];
      stopReplay();
    }
  });
  sendRef.current = send;

  // The USB button is an Enter key. It only counts while "Hit it!" is showing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      sound.unlock();
      const isHit = e.key === "Enter" || e.key === " " || e.code === "Space";
      if (!isHit) return;
      const ph = phaseRef.current;
      if (ph === "name" || ph === "count") {
        // Too soon: say so, and carry on with the countdown. It is not the hit.
        e.preventDefault();
        if (e.repeat) return;
        sound.buzz();
        setFalseStart((n) => n + 1);
        window.clearTimeout(falseTimer.current);
        falseTimer.current = window.setTimeout(() => setFalseStart(0), 1000);
        return;
      }
      if (ph !== "ready") return;
      e.preventDefault();
      if (!e.repeat) void hit(e.timeStamp);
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

  // Idle: every so often, a ghost puck replays one of today's highlights.
  useEffect(() => {
    if (phase !== "attract") return;
    const id = window.setInterval(async () => {
      const list = highlights.current;
      if (phaseRef.current !== "attract" || !list.length) return;
      const h = list[replayIdx.current % list.length];
      replayIdx.current += 1;
      const run = ++replayRun.current;
      const stale = () => replayRun.current !== run;
      setReplay(h);
      ghostY.set(reduced ? stepY(h.steps) : stepY(0));
      void animate(ghostO, 0.5, { duration: 0.3 });
      if (!reduced) await animate(ghostY, stepY(h.steps), { type: "spring", stiffness: 60, damping: 13 });
      await sleep(REPLAY_HOLD_MS);
      if (stale()) return;
      setReplay(null);
      void animate(ghostO, 0, { duration: 0.5 });
    }, REPLAY_EVERY_MS);
    return () => {
      window.clearInterval(id);
      stopReplay();
    };
  }, [phase, reduced, ghostY, ghostO, stopReplay]);

  // Idle: the announcer calls people over, at most once every two minutes.
  useEffect(() => {
    if (phase !== "attract") return;
    const id = window.setInterval(async () => {
      if (phaseRef.current !== "attract" || Date.now() - lastAttractVoice.current < ATTRACT_VOICE_EVERY_MS) return;
      const before = lastAttractVoice.current;
      lastAttractVoice.current = Date.now();
      // If nothing could be heard (sound still locked, muted, voice off), try again at the next check.
      if (!(await sound.say("attract")) && phaseRef.current === "attract") lastAttractVoice.current = before;
    }, 10000);
    return () => window.clearInterval(id);
  }, [phase]);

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
  // During the swing the camera is on the tower, so the name steps aside until the result.
  const showName = player && (phase === "ready" || phase === "result" || (phase === "swing" && reduced));

  return (
    <Stage>
      <motion.div style={{ position: "absolute", inset: 0, transformOrigin: "0 0", x: camX, y: camTop, scale: camS }}>
      <motion.div animate={shake} style={{ position: "absolute", inset: 0 }}>
        <Tower
          puckY={puckY}
          lit={lit}
          bulbs={burst && phase !== "attract" && player?.steps === 9 && (phase === "swing" || phase === "result") ? "party" : phase === "attract" ? "chase" : "steady"}
          ring={ring}
          ready={phase === "ready"}
          reduced={reduced}
        />

        {/* Replay: a ghost of an earlier swing */}
        <motion.img
          src={tile}
          alt=""
          draggable={false}
          style={{ position: "absolute", left: CX - PUCK / 2, top: -PUCK / 2, y: ghostY, opacity: ghostO, width: PUCK, height: PUCK, borderRadius: 18, pointerEvents: "none" }}
        />
        <AnimatePresence>
          {replay && phase === "attract" && (
            <motion.div
              key={replay.caption}
              initial={{ opacity: 0, x: reduced ? 0 : 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              transition={{ type: "spring", stiffness: 90, damping: 18, delay: reduced ? 0 : 0.5 }}
              style={{ position: "absolute", left: 1150, top: Math.min(Math.max(stepY(replay.steps) - 50, 400), 800), width: 460 }}
            >
              <div style={{ fontSize: 18, fontWeight: 600, letterSpacing: 4, textTransform: "uppercase", color: ST.dim }}>Replay</div>
              <div style={{ fontSize: 40, fontWeight: 800, lineHeight: 1.08, letterSpacing: -0.5, marginTop: 10 }}>{replay.caption}</div>
            </motion.div>
          )}
        </AnimatePresence>

        {phase === "attract" && <AttractPanel best={best} fastest={fastest} race={race} reduced={reduced} />}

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

        <AnimatePresence>{phase === "result" && player && <ResultTag key="tag" player={player} reaction={reaction} reduced={reduced} />}</AnimatePresence>
        {!reduced && <WoolConfetti burst={burst} />}
      </motion.div>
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
            <AnimatePresence>
              {falseStart > 0 && (
                <motion.div
                  key={falseStart}
                  role="status"
                  initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 1.4 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ type: "spring", stiffness: 380, damping: 20 }}
                  style={{ position: "absolute", left: 0, right: 0, bottom: 90, textAlign: "center", fontSize: 96, fontWeight: 900, letterSpacing: -2, lineHeight: 1 }}
                >
                  False start.
                </motion.div>
              )}
            </AnimatePresence>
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
          <div style={{ position: "absolute", right: 70, bottom: 100, display: "flex", alignItems: "center", gap: 24 }}>
            <div style={{ textAlign: "right", fontSize: 22, color: ST.dim, lineHeight: 1.4 }}>
              <div style={{ color: ST.cream, fontWeight: 800 }}>Scan for control</div>
              <div>Or enter this pairing code</div>
              <div style={{ fontSize: 42, fontWeight: 800, color: ST.cream, letterSpacing: 5 }}>{room}</div>
              {muted ? <div>Sound off</div> : voiceOff && <div>Voice off</div>}
            </div>
            <div style={{ background: "#FFFFFF", padding: 8, borderRadius: 5, lineHeight: 0 }}>
              <QRCodeSVG aria-label="Scan to open Strength Test control" value={`${window.location.origin}/admin/striker/control?room=${room}`} size={240} marginSize={4} level="M" fgColor="#000000" bgColor="#FFFFFF" />
            </div>
          </div>
        </>
      )}
    </Stage>
  );
};

export default StrikerDisplay;
