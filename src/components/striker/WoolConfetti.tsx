import { useMemo } from "react";
import { motion } from "framer-motion";
import { ST } from "@/lib/striker/theme";

/** Leaders only: scraps of orange and cream wool thrown from the bell. */
const WoolConfetti = ({ burst }: { burst: number }) => {
  const bits = useMemo(
    () =>
      Array.from({ length: 54 }, (_, i) => {
        const angle = Math.random() * Math.PI * 2;
        const reach = 260 + Math.random() * 620;
        return {
          id: `${burst}-${i}`,
          dx: Math.cos(angle) * reach,
          up: -(140 + Math.random() * 330),
          fall: 500 + Math.random() * 500,
          rot: (Math.random() - 0.5) * 900,
          w: 7 + Math.random() * 5,
          h: 22 + Math.random() * 30,
          color: i % 3 === 0 ? ST.cream : ST.orange,
          delay: Math.random() * 0.12,
        };
      }),
    [burst],
  );
  if (!burst) return null;
  return (
    <div style={{ position: "absolute", left: 960, top: 390, pointerEvents: "none" }}>
      {bits.map((b) => (
        <motion.div
          key={b.id}
          initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
          animate={{ x: b.dx, y: [0, b.up, b.fall], rotate: b.rot, opacity: [1, 1, 0] }}
          transition={{ duration: 2.6, delay: b.delay, ease: "easeOut", y: { duration: 2.6, delay: b.delay, times: [0, 0.3, 1], ease: ["easeOut", "easeIn"] } }}
          style={{ position: "absolute", width: b.w, height: b.h, borderRadius: b.w, background: b.color }}
        />
      ))}
    </div>
  );
};

export default WoolConfetti;
