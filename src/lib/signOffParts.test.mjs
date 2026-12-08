import { expect, test } from "bun:test";
import { signOffPartIds, buildExplorerCards, modulesToSignOff } from "./journey";

test("MS Teams and MS Forms sign off together at the same level", () => {
  expect(signOffPartIds("teams_explorer")).toEqual(["teams_explorer", "forms_explorer"]);
  expect(signOffPartIds("forms_practitioner")).toEqual(["teams_practitioner", "forms_practitioner"]);
});

test("other modules sign off on their own", () => {
  expect(signOffPartIds("canva_explorer")).toEqual(["canva_explorer"]);
  expect(signOffPartIds("immersive_practitioner")).toEqual(["immersive_practitioner"]);
});

test("signing off the parts makes the Teams & Forms task done on My Journey", () => {
  const profile = { teams_explorer_evidenced: true, forms_explorer_evidenced: false };
  expect(buildExplorerCards(profile, [])[0].status).toBe("todo");
  expect(buildExplorerCards(profile, signOffPartIds("teams_explorer"))[0].status).toBe("completed");
});

test("catch-up signs off only modules with both parts recorded and not yet ticked off", () => {
  const quiz = ["teams_explorer", "canva_explorer", "copilot_explorer", "edpuzzle_explorer"];
  const reflection = ["teams_explorer", "canva_explorer", "edpuzzle_explorer"];
  const profile = { teams_explorer_evidenced: true, forms_explorer_evidenced: false, edpuzzle_explorer_evidenced: true };
  // Teams & Forms: only half ticked, so it still needs signing off. Copilot has no reflection. Edpuzzle is done.
  expect(modulesToSignOff(quiz, reflection, profile)).toEqual(["teams_explorer", "canva_explorer"]);
  expect(modulesToSignOff(quiz, [], profile)).toEqual([]);
});
