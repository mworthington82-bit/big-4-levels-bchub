import { expect, test } from "bun:test";
import { signOffPartIds, buildExplorerCards } from "./journey";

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
