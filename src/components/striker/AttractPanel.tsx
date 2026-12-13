import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { scoreToBeat } from "@/lib/striker/copy";
import type { DeptScore } from "@/lib/striker/lookup";
import { ST } from "@/lib/striker/theme";

const label = { fontSize: 18, fontWeight: 600, letterSpacing: 4, textTransform: "uppercase" as const, color: ST.dim };

/** Idle side panel: the score to beat and the department race take turns. */
const AttractPanel = ({ best, race, reduced }: { best: { firstName: string; steps: number } | null; race: DeptScore[]; reduced: boolean }) => {
  const [view, setView] = useState(0);
  const views = race.length ? 2 : 1;
  useEffect(() => {
    if (views < 2) return;
    const id = window.setInterval(() => setView((v) => (v + 1) % views), 9000);
    return () => window.clearInterval(id);
  }, [views]);
  const s = scoreToBeat(best);
  const showRace = views === 2 && view === 1;

  return (
    <div style={{ position: "absolute", left: 90, top: 400, width: 470 }}>
      <AnimatePresence mode="wait">
        <motion.div
          key={showRace ? "race" : "score"}
          initial={{ opacity: 0, y: reduced ? 0 : 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: reduced ? 0 : -24 }}
          transition={{ type: "spring", stiffness: 90, damping: 18 }}
        >
          {showRace ? (
            <>
              <div style={label}>Department race</div>
              <div style={{ marginTop: 26, display: "grid", gap: 22 }}>
                {race.map((d) => (
                  <div key={d.department}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 16, alignItems: "baseline" }}>
                      <div style={{ fontSize: 24, fontWeight: 600, lineHeight: 1.15 }}>{d.department}</div>
                      <div style={{ fontSize: 26, fontWeight: 800, color: ST.orange }}>{d.avg.toFixed(1)}</div>
                    </div>
                    <div style={{ height: 6, background: ST.faint, marginTop: 8 }}>
                      <div style={{ height: 6, width: `${(d.avg / 9) * 100}%`, background: ST.orange }} />
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ fontSize: 18, color: ST.dim, marginTop: 22 }}>Average steps out of 9</div>
            </>
          ) : (
            <>
              <div style={label}>Score to beat</div>
              <div style={{ fontSize: 76, fontWeight: 900, lineHeight: 0.98, letterSpacing: -2, marginTop: 22 }}>{s.headline}</div>
              <div style={{ fontSize: 40, fontWeight: 800, color: ST.orange, marginTop: 22 }}>{s.detail}</div>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};

export default AttractPanel;
