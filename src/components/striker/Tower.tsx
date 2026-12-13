import { useEffect, useState } from "react";
import { motion, useAnimationControls, useTransform, type MotionValue } from "framer-motion";
import towerArt from "@/assets/striker/tower.asset.json";
import headboardArt from "@/assets/striker/headboard.asset.json";
import bellArt from "@/assets/striker/bell.asset.json";
import tile from "@/assets/big4-tile.png";
import { ST } from "@/lib/striker/theme";

export const STEPS = 9;
export const CX = 960;
export const Y_BASE = 970;
export const Y_TOP = 514;
const STEP_PX = (Y_BASE - Y_TOP) / STEPS;
export const stepY = (s: number) => Y_BASE - s * STEP_PX;
export const yToStep = (y: number) => (Y_BASE - y) / STEP_PX;

export const PUCK = 76;
const HB = { left: 580, top: 6, w: 760, h: 321 };

const Bulb = ({ x, y, size, on }: { x: number; y: number; size: number; on: boolean }) => (
  <div
    style={{
      position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: "50%",
      background: on ? "#FFE3AE" : "#5B3B21",
      border: `${Math.max(2, size / 12)}px solid #170E07`,
      boxShadow: on ? `0 0 ${size * 0.7}px ${size * 0.18}px rgba(255,160,50,0.7)` : "inset 0 -3px 0 rgba(0,0,0,0.35)",
      transition: "background 90ms linear, box-shadow 90ms linear",
    }}
  />
);

const HEAD_BULBS = Array.from({ length: 9 }, (_, i) => {
  const u = -0.9 + (i * 1.8) / 8;
  return {
    x: HB.left + HB.w * (0.5 + u * 0.47),
    y: HB.top + HB.h * (0.06 + (0.262 * (1 - Math.cos(Math.PI * Math.abs(u)))) / 2),
  };
});

const LABELS: { s: number; text: string; major?: boolean; sub?: string }[] = [
  { s: 9, text: "Leader", major: true, sub: "Screen'd unlocked" },
  { s: 7, text: "Nearly there" },
  { s: 4, text: "Practitioner", major: true },
  { s: 2, text: "Warming up" },
  { s: 0, text: "Explorer", major: true },
];

interface Props {
  puckY: MotionValue<number>;
  /** How many steps of tower bulbs are lit. */
  lit: number;
  /** Headboard bulbs: chasing (idle), steady, or flashing for a rung bell. */
  bulbs: "chase" | "steady" | "party";
  /** Increment to ring the bell. */
  ring: number;
  ready: boolean;
  reduced: boolean;
}

const Tower = ({ puckY, lit, bulbs, ring, ready, reduced }: Props) => {
  const [tick, setTick] = useState(0);
  const bellCtl = useAnimationControls();
  const puckTop = useTransform(puckY, (v) => v - PUCK / 2);

  useEffect(() => {
    if (reduced || bulbs === "steady") return;
    const id = window.setInterval(() => setTick((t) => t + 1), bulbs === "party" ? 120 : 230);
    return () => window.clearInterval(id);
  }, [bulbs, reduced]);

  useEffect(() => {
    if (ring > 0 && !reduced) {
      void bellCtl.start({ rotate: [0, -16, 13, -10, 7, -4, 2, 0], transition: { duration: 1.1, ease: "easeOut" } });
    }
  }, [ring, reduced, bellCtl]);

  const headOn = (i: number) => {
    if (reduced || bulbs === "steady") return true;
    if (bulbs === "party") return (i + tick) % 2 === 0;
    return (i + tick) % 3 !== 0;
  };

  return (
    <>
      {/* Scale labels */}
      {LABELS.map((l) => (
        <div key={l.text} style={{ position: "absolute", right: 1920 - 786, top: stepY(l.s) - 24, height: 48, display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ textAlign: "right", lineHeight: 1 }}>
            <div
              style={{
                fontSize: l.major ? 36 : 22, fontWeight: l.major ? 800 : 400,
                color: l.major ? ST.orange : ST.dim, letterSpacing: l.major ? -0.5 : 0,
              }}
            >
              {l.text}
            </div>
            {l.sub && <div style={{ fontSize: 18, color: ST.dim, marginTop: 6 }}>{l.sub}</div>}
          </div>
          <div style={{ width: l.major ? 22 : 12, height: l.major ? 4 : 2, background: l.major ? ST.orange : ST.dim }} />
        </div>
      ))}

      {/* Knitted shaft */}
      <div style={{ position: "absolute", left: CX - 130, top: 300, width: 260, height: 716, overflow: "hidden", borderRadius: 8, boxShadow: "0 30px 60px rgba(0,0,0,0.45)" }}>
        <img src={towerArt.url} alt="" style={{ width: 260, display: "block" }} draggable={false} />
      </div>

      {/* Tower bulbs */}
      {Array.from({ length: STEPS }, (_, i) => i + 1).map((s) => (
        <div key={s}>
          <Bulb x={CX - 152} y={stepY(s)} size={18} on={s <= lit} />
          <Bulb x={CX + 152} y={stepY(s)} size={18} on={s <= lit} />
        </div>
      ))}

      {/* Bell */}
      <motion.img
        src={bellArt.url}
        alt=""
        animate={bellCtl}
        draggable={false}
        style={{ position: "absolute", left: CX - 58, top: 318, width: 116, transformOrigin: "50% 12%", filter: "drop-shadow(0 8px 10px rgba(0,0,0,0.5))" }}
      />

      {/* Puck */}
      <motion.img
        src={tile}
        alt=""
        draggable={false}
        style={{
          position: "absolute", left: CX - PUCK / 2, top: 0, y: puckTop, width: PUCK, height: PUCK,
          borderRadius: 18, boxShadow: "0 8px 14px rgba(0,0,0,0.5)",
        }}
      />

      {/* Strike pad */}
      <div style={{ position: "absolute", left: CX - 200, top: 1010, width: 400, height: 70, background: ST.wood, borderTop: `8px solid ${ST.orange}`, borderRadius: "10px 10px 0 0", display: "flex", alignItems: "center", justifyContent: "center" }}>
        {ready && (
          <motion.div
            animate={reduced ? undefined : { scale: [1, 1.12, 1] }}
            transition={{ duration: 0.7, repeat: Infinity, ease: "easeInOut" }}
            style={{ fontSize: 40, fontWeight: 900, color: ST.cream, letterSpacing: -0.5 }}
          >
            Hit it!
          </motion.div>
        )}
      </div>

      {/* Headboard */}
      <img src={headboardArt.url} alt="" draggable={false} style={{ position: "absolute", left: HB.left, top: HB.top, width: HB.w, height: HB.h, filter: "drop-shadow(0 14px 18px rgba(0,0,0,0.5))" }} />
      <div style={{ position: "absolute", left: HB.left, top: HB.top + HB.h * 0.4, width: HB.w, height: HB.h * 0.45, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 76, fontWeight: 900, color: ST.cream, letterSpacing: -1.5 }}>
        Test your Big 4
      </div>
      {HEAD_BULBS.map((b, i) => (
        <Bulb key={i} x={b.x} y={b.y} size={40} on={headOn(i)} />
      ))}
    </>
  );
};

export default Tower;
