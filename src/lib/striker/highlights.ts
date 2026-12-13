// Pure helpers for the Strength Test's reaction times and attract-mode replays.
// Everything here works on first names only.
import type { VoiceLine } from "./sound";

export interface SwingRow {
  first_name: string;
  steps: number;
  swung_at: string;
  reaction_ms: number | null;
  /** Used only to tell two people with the same first name apart; never shown. */
  staff_email?: string | null;
}

/** A hit sooner than this after "Hit it!" was a guess, not a reaction, so it is not timed. */
export const MIN_REACTION_MS = 120;
const MAX_REACTION_MS = 60000;

export const validReaction = (ms: number | null | undefined): ms is number =>
  typeof ms === "number" && ms >= MIN_REACTION_MS && ms <= MAX_REACTION_MS;

export const formatReaction = (ms: number) => `${(ms / 1000).toFixed(2)}s`;

export interface Fastest { firstName: string; ms: number }

const person = (r: SwingRow) => (r.staff_email || r.first_name).toLowerCase();
const timed = (rows: SwingRow[]) =>
  rows.filter((r) => validReaction(r.reaction_ms)).sort((a, b) => a.reaction_ms! - b.reaction_ms! || a.swung_at.localeCompare(b.swung_at));

/** The quickest hands, one entry per person. */
export const topFastest = (rows: SwingRow[], n = 3): Fastest[] => {
  const seen = new Set<string>();
  const out: Fastest[] = [];
  for (const r of timed(rows)) {
    if (seen.has(person(r))) continue;
    seen.add(person(r));
    out.push({ firstName: r.first_name, ms: r.reaction_ms! });
    if (out.length >= n) break;
  }
  return out;
};

/** A new record needs an earlier time to beat: the first swing of the day sets the mark quietly. */
export const isNewFastest = (ms: number | null, fastest: Fastest[]) =>
  validReaction(ms) && fastest.length > 0 && ms < fastest[0].ms;

export const bestScore = (rows: SwingRow[]): { firstName: string; steps: number } | null => {
  let best: SwingRow | null = null;
  for (const r of rows) {
    if (!best || r.steps > best.steps || (r.steps === best.steps && r.swung_at < best.swung_at)) best = r;
  }
  return best ? { firstName: best.first_name, steps: best.steps } : null;
};

export interface Highlight { kind: "best" | "fastest" | "bell"; firstName: string; steps: number; caption: string }

const ukTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

/** Today's replays, in the order they take turns: best score, fastest hand, then each bell ringer. */
export const buildHighlights = (rows: SwingRow[], timeOf: (iso: string) => string = ukTime): Highlight[] => {
  const out: Highlight[] = [];
  let best: SwingRow | null = null;
  for (const r of rows) {
    if (!best || r.steps > best.steps || (r.steps === best.steps && r.swung_at < best.swung_at)) best = r;
  }
  // A bell ringer gets the bell caption instead; nobody is replayed for sitting at the bottom.
  if (best && best.steps > 0 && best.steps < 9) {
    out.push({ kind: "best", firstName: best.first_name, steps: best.steps, caption: `${best.first_name} reached ${best.steps} of 9 at ${timeOf(best.swung_at)}` });
  }
  const quick = timed(rows)[0];
  if (quick) {
    out.push({ kind: "fastest", firstName: quick.first_name, steps: quick.steps, caption: `${quick.first_name}, ${formatReaction(quick.reaction_ms!)}, fastest hand so far` });
  }
  const rang = new Set<string>();
  for (const r of [...rows].sort((a, b) => a.swung_at.localeCompare(b.swung_at))) {
    if (r.steps < 9 || rang.has(person(r))) continue;
    rang.add(person(r));
    out.push({ kind: "bell", firstName: r.first_name, steps: 9, caption: `${r.first_name} rang the bell at ${timeOf(r.swung_at)}` });
  }
  return out;
};

/** Which announcer line follows a result. It never depends on who the person is. */
export const voiceForResult = (p: { steps: number; toNext: number; level: string }): VoiceLine => {
  if (p.level === "Leader" || p.steps >= 9) return "leader";
  if (p.toNext === 1 || p.steps === 8) return "close";
  return p.steps <= 2 ? "low" : "mid";
};
