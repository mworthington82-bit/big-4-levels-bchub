import { useEffect, useState, type ReactNode } from "react";
import { ST } from "@/lib/striker/theme";

export const STAGE_W = 1920;
export const STAGE_H = 1080;

/** A fixed 1920x1080 stage scaled to fit any screen, letterboxed. */
const Stage = ({ children }: { children: ReactNode }) => {
  const [scale, setScale] = useState(1);
  const [canFullscreen, setCanFullscreen] = useState(true);

  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H));
    const onFs = () => setCanFullscreen(!document.fullscreenElement);
    fit();
    window.addEventListener("resize", fit);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      window.removeEventListener("resize", fit);
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, []);

  return (
    <div style={{ position: "fixed", inset: 0, background: ST.letterbox, overflow: "hidden", fontFamily: ST.font }}>
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: STAGE_W,
          height: STAGE_H,
          marginLeft: -STAGE_W / 2,
          marginTop: -STAGE_H / 2,
          transform: `scale(${scale})`,
          background: ST.ground,
          color: ST.cream,
          overflow: "hidden",
        }}
      >
        {children}
      </div>
      {canFullscreen && (
        <button
          type="button"
          onClick={() => {
            setCanFullscreen(false);
            void document.documentElement.requestFullscreen?.().catch(() => setCanFullscreen(true));
          }}
          style={{
            position: "fixed", right: 16, bottom: 16, padding: "10px 16px", borderRadius: 8,
            background: ST.cream, color: ST.ink, fontWeight: 800, fontSize: 14, border: 0, cursor: "pointer",
          }}
        >
          Go fullscreen
        </button>
      )}
    </div>
  );
};

export default Stage;
