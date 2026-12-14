import { motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import tagArt from "@/assets/art/tags/kraft-tag-portrait.webp";
import type { Player } from "@/lib/striker/channel";
import { plusLine, resultLine, toNextLine } from "@/lib/striker/copy";
import { formatReaction } from "@/lib/striker/highlights";
import { ST } from "@/lib/striker/theme";

const W = 520;
const H = 865;
const WORD_SIZE: Record<string, number> = { Explorer: 96, Practitioner: 68, Leader: 124 };

/** The result, on a ThreadWorks kraft tag that swings in on its string. */
export interface Reaction {
  /** Milliseconds from "Hit it!" to the hit; null when the hit came too early to time. */
  ms: number | null;
  newFastest: boolean;
}

const ResultTag = ({ player, reaction, reduced }: { player: Player; reaction: Reaction | null; reduced: boolean }) => (
  <motion.div
    initial={reduced ? { opacity: 0 } : { rotate: -55, y: -500 }}
    animate={reduced ? { opacity: 1 } : { rotate: 0, y: 0 }}
    exit={reduced ? { opacity: 0 } : { rotate: 30, y: -1000 }}
    transition={reduced ? { duration: 0.3 } : { type: "spring", stiffness: 55, damping: 6.5, mass: 1.1 }}
    style={{ position: "absolute", left: 1340, top: -34, width: W, height: H, transformOrigin: "50% 0%", color: ST.ink }}
  >
    <img src={tagArt} alt="" draggable={false} style={{ position: "absolute", inset: 0, width: W, height: H, filter: "drop-shadow(0 18px 24px rgba(0,0,0,0.5))" }} />
    {player.plus > 0 && (
      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: 1, rotate: 10 }}
        transition={{ type: "spring", stiffness: 260, damping: 10, delay: 0.9 }}
        style={{ position: "absolute", right: -26, top: 250, width: 124, height: 124, borderRadius: "50%", background: ST.orange, color: ST.cream, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 58, fontWeight: 900 }}
      >
        +{player.plus}
      </motion.div>
    )}
    {reaction?.newFastest && (
      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: 1, rotate: -9 }}
        transition={{ type: "spring", stiffness: 240, damping: 9, delay: 1.2 }}
        style={{ position: "absolute", left: -44, top: 128, width: 138, height: 138, borderRadius: "50%", background: ST.cream, color: ST.ink, border: `5px solid ${ST.orange}`, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", fontSize: 25, fontWeight: 900, lineHeight: 1.02, boxShadow: "0 8px 14px rgba(0,0,0,0.4)" }}
      >
        New fastest hand
      </motion.div>
    )}
    <div style={{ position: "absolute", left: 50, right: 50, top: 318, bottom: 40, display: "flex", flexDirection: "column" }}>
      <div style={{ fontSize: 46, fontWeight: 800, lineHeight: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{player.firstName}</div>
      <div style={{ fontSize: WORD_SIZE[player.level] ?? 80, fontWeight: 900, lineHeight: 1, letterSpacing: -2.5, marginTop: 14, whiteSpace: "nowrap" }}>
        {player.level}
        <span style={{ color: ST.orange }}>.</span>
      </div>
      <div style={{ fontSize: 32, fontWeight: 800, marginTop: 18, lineHeight: 1.1 }}>{toNextLine(player)}</div>
      {reaction && (
        <div style={{ fontSize: 28, fontWeight: 800, marginTop: 8, lineHeight: 1.1 }}>
          {reaction.ms === null ? "Reaction too early to time" : `Reaction ${formatReaction(reaction.ms)}`}
        </div>
      )}
      <div style={{ fontSize: 25, marginTop: 10, lineHeight: 1.25, opacity: 0.85 }}>
        {player.plus > 0 ? `${plusLine(player.plus)}. ` : ""}
        {resultLine(player)}
      </div>
      <div style={{ marginTop: "auto", display: "flex", alignItems: "center", gap: 18 }}>
        <div style={{ background: "#FFFFFF", padding: 8, borderRadius: 6, lineHeight: 0 }}>
          <QRCodeSVG aria-label="Scan to open the Big 4 platform" value="https://bradfordbig4.online" size={160} marginSize={4} fgColor="#000000" bgColor="#FFFFFF" level="M" />
        </div>
        <div style={{ fontSize: 23, lineHeight: 1.2 }}>
          <div style={{ fontWeight: 800 }}>{player.level === "Leader" ? "Open the platform" : "Five-minute knowledge check"}</div>
          <div style={{ opacity: 0.8, marginTop: 4 }}>bradfordbig4.online</div>
        </div>
      </div>
    </div>
  </motion.div>
);

export default ResultTag;
