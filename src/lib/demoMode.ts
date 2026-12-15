// Demo mode — a presenter-only, UI-only overlay.
//
// Lets a named presenter (see DEMO_PRESENTER_EMAILS) flip her real account into a
// "sample learner" view with some modules done and some still to do, so she can
// show staff how the platform works. Nothing is written to the database: the real
// staff_profiles / module_completions rows are left alone and are what she sees
// again the moment she exits. While on, writes that would touch her real record
// are blocked (see isDemoModeActive() guards).

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";

/** Who may see the demo-mode toggle. Deliberately smaller than DEMO_EMAILS. */
export const DEMO_PRESENTER_EMAILS: readonly string[] = ["s.oconnell@bradfordcollege.ac.uk"];

export const isPresenterEmail = (email?: string | null): boolean =>
  !!email && DEMO_PRESENTER_EMAILS.includes(email.trim().toLowerCase());

export type DemoScenarioId = "halfway" | "practitioner";

export interface DemoScenario {
  id: DemoScenarioId;
  label: string;
  blurb: string;
  assigned_level: "Explorer" | "Practitioner";
  practitioner_unlocked: boolean;
  explorer_complete: boolean;
  /** module_ids that are fully done (signed off). */
  completed: string[];
  /** Online knowledge check submitted, waiting for LDI sign-off. */
  review: string[];
  /** Attended in person, knowledge check still to do. */
  attended: string[];
}

export const DEMO_SCENARIOS: Record<DemoScenarioId, DemoScenario> = {
  halfway: {
    id: "halfway",
    label: "Explorer – halfway",
    blurb: "Two modules done, one awaiting sign-off, one still to start",
    assigned_level: "Explorer",
    practitioner_unlocked: false,
    explorer_complete: false,
    completed: ["teams_explorer", "forms_explorer", "canva_explorer"],
    review: ["edpuzzle_explorer"],
    attended: [],
  },
  practitioner: {
    id: "practitioner",
    label: "Practitioner – just started",
    blurb: "Explorer finished, Practitioner under way with one still to attend",
    assigned_level: "Practitioner",
    practitioner_unlocked: true,
    explorer_complete: true,
    completed: [
      "teams_explorer", "forms_explorer", "canva_explorer", "edpuzzle_explorer", "copilot_explorer",
      "teams_practitioner", "forms_practitioner",
    ],
    review: ["canva_practitioner"],
    attended: ["edpuzzle_practitioner"],
  },
};

// ── tiny external store (localStorage-backed so a refresh keeps the mode) ──
const KEY = "b4_demo_mode";
type Stored = { on: boolean; scenario: DemoScenarioId; immersiveRequested: boolean };
const DEFAULT_SCENARIO: DemoScenarioId = "halfway";
const FRESH: Stored = { on: false, scenario: DEFAULT_SCENARIO, immersiveRequested: false };
const read = (): Stored => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const v = JSON.parse(raw);
      return {
        on: v.on === true,
        scenario: v.scenario in DEMO_SCENARIOS ? v.scenario : DEFAULT_SCENARIO,
        immersiveRequested: v.immersiveRequested === true,
      };
    }
  } catch { /* ignore */ }
  return { ...FRESH };
};

let current: Stored = read();
const listeners = new Set<() => void>();
const set = (next: Stored) => {
  current = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const snapshot = () => current;

/**
 * Turning demo mode on starts from a clean sample. Turning it off wipes every
 * piece of demo state (scenario back to the default, sample "requested" flags
 * cleared), so each demo begins from the same starting point.
 */
export const setDemoMode = (on: boolean) =>
  set(on ? { ...FRESH, on: true } : { ...FRESH });
/** Switching scenario also clears sample actions taken in the previous one. */
export const setDemoScenario = (scenario: DemoScenarioId) =>
  set({ ...FRESH, scenario, on: true });
/** Sample "I've asked for the Immersive Room" — on-screen only, reset on exit. */
export const setDemoImmersiveRequested = () => set({ ...current, immersiveRequested: true });
export const useDemoModeState = (): Stored => useSyncExternalStore(subscribe, snapshot, snapshot);

/** Non-hook check for write guards. Only true if a presenter has turned it on. */
export const isDemoModeActive = (): boolean => current.on;

/** Signed-in presenter email, or null. */
export const usePresenterEmail = (): string | null => {
  const [email, setEmail] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      const e = data.session?.user.email ?? null;
      if (!cancelled) setEmail(isPresenterEmail(e) ? e : null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_ev, session) => {
      const e = session?.user.email ?? null;
      setEmail(isPresenterEmail(e) ? e : null);
    });
    return () => { cancelled = true; sub.subscription.unsubscribe(); };
  }, []);
  return email;
};

/** True only when a presenter is signed in AND has demo mode switched on. */
export const useDemoModeOn = (): boolean => {
  const { on } = useDemoModeState();
  const presenter = usePresenterEmail();
  return on && !!presenter;
};

/** Sample staff_profiles row for a scenario (keeps the real name/department). */
export const buildDemoProfile = (sc: DemoScenario, email: string, base?: any) => {
  const flags: Record<string, boolean> = {};
  for (const id of sc.completed) flags[`${id}_evidenced`] = true;
  return {
    email,
    name: base?.name ?? "Sample Learner",
    department: base?.department ?? null,
    data_uploaded_at: base?.data_uploaded_at ?? null,
    onboarding_shown: true,
    leader_unlocked: false,
    practitioner_complete: false,
    teams_explorer_evidenced: false, forms_explorer_evidenced: false, canva_explorer_evidenced: false,
    edpuzzle_explorer_evidenced: false, copilot_explorer_evidenced: false,
    teams_practitioner_evidenced: false, forms_practitioner_evidenced: false, canva_practitioner_evidenced: false,
    edpuzzle_practitioner_evidenced: false, copilot_practitioner_evidenced: false,
    ...flags,
    assigned_level: sc.assigned_level,
    practitioner_unlocked: sc.practitioner_unlocked,
    explorer_complete: sc.explorer_complete,
    explorer_evidenced_count: sc.completed.filter((i) => i.endsWith("_explorer")).length,
    practitioner_evidenced_count: sc.completed.filter((i) => i.endsWith("_practitioner")).length,
  };
};

/**
 * Sample data for pages that read the database directly. Returns null unless a
 * presenter has demo mode on. `base` supplies the real name/department.
 */
export const useDemoSample = (email: string | null, base?: any) => {
  const { on, scenario, immersiveRequested } = useDemoModeState();
  return useMemo(() => {
    if (!on || !isPresenterEmail(email)) return null;
    const sc = DEMO_SCENARIOS[scenario];
    return {
      profile: buildDemoProfile(sc, email!, base),
      immersiveDone: sc.completed.includes("immersive_practitioner"),
      immersiveRequested,
    };
  }, [on, scenario, immersiveRequested, email, base]);
};

// ── overlay applied by useStaffProfile ──
export const useDemoOverlay = <S extends { profile: any; completedModuleIds: string[]; completions: any[]; attendedPendingIds: string[]; reviewPendingIds: string[]; attendanceClaimIds: string[]; notFound: boolean; error: boolean; loading: boolean; email: string | null }>(
  real: S,
): S => {
  const { on, scenario } = useDemoModeState();
  return useMemo(() => {
    if (!on || !isPresenterEmail(real.email)) return real;
    const sc = DEMO_SCENARIOS[scenario];
    const profile = buildDemoProfile(sc, real.email!, real.profile);
    return {
      ...real,
      profile,
      loading: false,
      notFound: false,
      error: false,
      completedModuleIds: sc.completed,
      completions: sc.completed.map((moduleId) => ({ moduleId, via: "quiz" as const })),
      attendedPendingIds: sc.attended,
      reviewPendingIds: sc.review,
      attendanceClaimIds: [],
    };
  }, [real, on, scenario]);
};
