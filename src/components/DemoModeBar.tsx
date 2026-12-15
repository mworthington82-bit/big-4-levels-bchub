import { useEffect, useRef } from "react";
import { FlaskConical, LogOut } from "lucide-react";
import {
  DEMO_SCENARIOS,
  setDemoMode,
  setDemoScenario,
  useDemoModeState,
  usePresenterEmail,
  type DemoScenarioId,
} from "@/lib/demoMode";

/**
 * Presenter-only demo toggle. Invisible to everyone except the named presenter.
 *  - Off: a small floating "Demo mode" button (bottom-left) to go in.
 *  - On:  a bright full-width bar across the top of every page, with the scenario
 *         picker and an unmissable "Exit demo" button.
 */
const DemoModeBar = () => {
  const presenter = usePresenterEmail();
  const { on, scenario } = useDemoModeState();
  const barRef = useRef<HTMLDivElement>(null);
  const showing = !!presenter && on;

  // Tell the sticky page header how tall the bar is so the two never overlap.
  useEffect(() => {
    const root = document.documentElement;
    const el = barRef.current;
    if (!showing || !el) {
      root.style.removeProperty("--demo-bar-h");
      return;
    }
    const sync = () => root.style.setProperty("--demo-bar-h", `${el.offsetHeight}px`);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => { ro.disconnect(); root.style.removeProperty("--demo-bar-h"); };
  }, [showing]);

  if (!presenter) return null;

  if (!on) {
    return (
      <button
        type="button"
        onClick={() => setDemoMode(true)}
        className="fixed bottom-5 left-5 z-[70] inline-flex min-h-11 items-center gap-2 rounded-[4px] border-2 border-dashed border-b4-strong bg-card px-4 py-2 text-sm font-bold text-b4-strong shadow-card transition hover:bg-b4-wash focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b4-strong focus-visible:ring-offset-2"
        aria-label="Start demo mode"
      >
        <FlaskConical className="h-4 w-4" aria-hidden="true" />
        Demo mode
      </button>
    );
  }

  return (
    <div
      ref={barRef}
      role="status"
      className="sticky top-0 z-[70] flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b-2 border-black/30 bg-amber-400 px-4 py-2 text-sm font-semibold text-black shadow-md"
    >
      <span className="inline-flex items-center gap-2 font-extrabold uppercase tracking-wide">
        <FlaskConical className="h-4 w-4" aria-hidden="true" />
        Demo mode
      </span>
      <span className="hidden md:inline font-medium">
        Sample progress only. Your real record is untouched and nothing here is saved.
      </span>
      <label className="inline-flex items-center gap-2">
        <span className="sr-only">Sample learner</span>
        <select
          value={scenario}
          onChange={(e) => setDemoScenario(e.target.value as DemoScenarioId)}
          className="min-h-9 rounded-[4px] border border-black/40 bg-white px-2 text-sm font-semibold text-black"
          title={DEMO_SCENARIOS[scenario].blurb}
        >
          {Object.values(DEMO_SCENARIOS).map((s) => (
            <option key={s.id} value={s.id}>{s.label}</option>
          ))}
        </select>
      </label>
      <button
        type="button"
        onClick={() => {
          // Wipe all demo state, then reload so nothing sample (quiz answers,
          // on-screen requests, cached data) is left behind in the live view.
          setDemoMode(false);
          window.location.reload();
        }}
        className="inline-flex min-h-9 items-center gap-2 rounded-[4px] bg-black px-4 py-1.5 text-sm font-bold text-white transition hover:bg-black/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2"
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        Exit demo
      </button>
    </div>
  );
};

export default DemoModeBar;
