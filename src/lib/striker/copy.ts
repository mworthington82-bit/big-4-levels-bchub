import type { Player } from "./channel";

const pick = (lines: string[], seed: string) => {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return lines[h % lines.length];
};

const plural = (n: number) => (n === 1 ? "1 module" : `${n} modules`);

export const toNextLine = (p: Player) =>
  p.nextLevel ? `${plural(p.toNext)} to ${p.nextLevel}` : "Screen'd unlocked";

export const resultLine = (p: Player) => {
  if (p.level === "Leader") return "Rang it. Screen'd is yours.";
  if (p.toNext === 1) return "One module away. Do it now and swing again.";
  if (p.steps === 8) return "So close the bell flinched.";
  if (p.level === "Practitioner") {
    return pick(["Screen'd can see you coming.", "Past halfway and climbing.", "The bell is starting to worry."], p.firstName);
  }
  if (p.steps === 0) return "The puck sat back down.";
  return pick(["Huge swing. Tiny modules.", "Good arm. The modules do the lifting.", "The puck sat back down."], p.firstName);
};

export const plusLine = (n: number) => `+${n} since your last swing`;

export const scoreToBeat = (best: { firstName: string; steps: number } | null) => {
  if (!best) return { headline: "Somebody has to go first.", detail: "No swings yet today" };
  if (best.steps >= 9) return { headline: `${best.firstName} rang the bell. Who's next?`, detail: "9 of 9" };
  return { headline: `Who's going to beat ${best.firstName}?`, detail: `${best.steps} of 9` };
};
