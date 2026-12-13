import { expect, test } from "bun:test";
import { strikerProgress } from "./progress";

const all = (suffix) =>
  Object.fromEntries(["teams", "forms", "canva", "edpuzzle", "copilot"].map((t) => [`${t}_${suffix}_evidenced`, true]));

test("a new Explorer starts at the bottom, four modules from Practitioner", () => {
  expect(strikerProgress({}, [], "Explorer")).toEqual({ steps: 0, level: "Explorer", toNext: 4, nextLevel: "Practitioner" });
});

test("MS Teams and MS Forms are one step, and only when both halves are done", () => {
  expect(strikerProgress({ teams_explorer_evidenced: true }, [], "Explorer").steps).toBe(0);
  expect(strikerProgress({ teams_explorer_evidenced: true, forms_explorer_evidenced: true }, [], "Explorer").steps).toBe(1);
  expect(strikerProgress({}, ["teams_explorer", "forms_explorer", "canva_explorer"], "Explorer").steps).toBe(2);
});

test("finishing Explorer puts the puck on Practitioner, five modules from Leader", () => {
  expect(strikerProgress(all("explorer"), [], "Explorer")).toEqual({ steps: 4, level: "Practitioner", toNext: 5, nextLevel: "Leader" });
});

test("staff placed straight at Practitioner count the Explorer steps as done", () => {
  const p = strikerProgress({ canva_practitioner_evidenced: true }, ["immersive_practitioner"], "Practitioner");
  expect(p).toEqual({ steps: 6, level: "Practitioner", toNext: 3, nextLevel: "Leader" });
});

test("one module from Leader reads as one to go", () => {
  expect(strikerProgress(all("practitioner"), [], "Practitioner")).toEqual({ steps: 8, level: "Practitioner", toNext: 1, nextLevel: "Leader" });
});

test("Leader, or every module done, is the top of the tower", () => {
  expect(strikerProgress({}, [], "Leader").steps).toBe(9);
  expect(strikerProgress({ ...all("explorer"), ...all("practitioner") }, ["immersive_practitioner"], "Explorer").level).toBe("Leader");
});

test("Practitioner modules do not lift an unfinished Explorer", () => {
  expect(strikerProgress({ canva_explorer_evidenced: true, ...all("practitioner") }, [], "Explorer").steps).toBe(1);
});
