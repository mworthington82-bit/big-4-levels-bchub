// Big 4 Strength Test: where the puck lands. Pure and read-only.
// Built on the Journey card builders so the tower always agrees with My Journey:
// MS Teams and MS Forms are one step, attended-but-pending is not done.
import {
  buildExplorerCards,
  buildPractitionerCards,
  countCompleteOrEvidenced,
  type LevelKey,
  type StaffProfile,
} from "../journey";

export const EXPLORER_STEPS = 4;
export const TOTAL_STEPS = 9;

export interface StrikerProgress {
  steps: number;
  level: LevelKey;
  toNext: number;
  nextLevel: LevelKey | null;
}

export const strikerProgress = (
  profile: StaffProfile,
  completedIds: string[],
  effectiveLevel: LevelKey,
): StrikerProgress => {
  if (effectiveLevel === "Leader") {
    return { steps: TOTAL_STEPS, level: "Leader", toNext: 0, nextLevel: null };
  }
  // Staff placed straight at Practitioner count the Explorer steps as done.
  const explorer =
    effectiveLevel === "Practitioner"
      ? EXPLORER_STEPS
      : countCompleteOrEvidenced(buildExplorerCards(profile, completedIds));
  // Practitioner steps only count once Explorer is finished, as on My Journey.
  const practitioner =
    explorer === EXPLORER_STEPS ? countCompleteOrEvidenced(buildPractitionerCards(profile, completedIds)) : 0;
  const steps = explorer + practitioner;
  if (steps >= TOTAL_STEPS) return { steps: TOTAL_STEPS, level: "Leader", toNext: 0, nextLevel: null };
  if (steps >= EXPLORER_STEPS) {
    return { steps, level: "Practitioner", toNext: TOTAL_STEPS - steps, nextLevel: "Leader" };
  }
  return { steps, level: "Explorer", toNext: EXPLORER_STEPS - steps, nextLevel: "Practitioner" };
};
