import { expect, test } from "bun:test";
import { buildHighlights, bestScore, formatReaction, isNewFastest, topFastest, validReaction, voiceForResult } from "./highlights";

const row = (first_name, steps, swung_at, reaction_ms, staff_email) => ({ first_name, steps, swung_at: `2026-12-18T${swung_at}:00Z`, reaction_ms, staff_email });
const time = (iso) => iso.slice(11, 16);

test("a reaction shows in seconds to two places", () => {
  expect(formatReaction(410)).toBe("0.41s");
  expect(formatReaction(1234)).toBe("1.23s");
});

test("a hit within 120ms of Hit it! is a guess and is not timed", () => {
  expect(validReaction(119)).toBe(false);
  expect(validReaction(120)).toBe(true);
  expect(validReaction(null)).toBe(false);
});

test("fastest hand is the top three, quickest first, one entry per person", () => {
  const rows = [
    row("Priya", 2, "10:00", 310, "p@x"), row("Priya", 3, "10:30", 290, "p@x"), row("Dev", 9, "10:42", 450, "d@x"),
    row("Sam", 0, "11:00", 80, "s@x"), row("Ayesha", 6, "11:05", 400, "a@x"), row("Jo", 1, "11:10", 600, "j@x"), row("Kim", 1, "11:20", null, "k@x"),
  ];
  expect(topFastest(rows)).toEqual([{ firstName: "Priya", ms: 290 }, { firstName: "Ayesha", ms: 400 }, { firstName: "Dev", ms: 450 }]);
});

test("a new fastest hand must beat an earlier time", () => {
  expect(isNewFastest(300, [])).toBe(false);
  expect(isNewFastest(300, [{ firstName: "Priya", ms: 310 }])).toBe(true);
  expect(isNewFastest(310, [{ firstName: "Priya", ms: 310 }])).toBe(false);
  expect(isNewFastest(50, [{ firstName: "Priya", ms: 310 }])).toBe(false);
});

test("score to beat is the highest step count, earliest first on a tie", () => {
  expect(bestScore([row("Ayesha", 6, "11:05", 400), row("Jo", 6, "09:00", 500), row("Sam", 2, "08:00", 300)])).toEqual({ firstName: "Jo", steps: 6 });
  expect(bestScore([])).toBe(null);
});

test("replays rotate through best score, fastest hand and each bell ringer, first names only", () => {
  const rows = [row("Ayesha", 6, "11:05", 400, "a@x"), row("Priya", 2, "10:00", 310, "p@x")];
  expect(buildHighlights(rows, time)).toEqual([
    { kind: "best", firstName: "Ayesha", steps: 6, caption: "Ayesha reached 6 of 9 at 11:05" },
    { kind: "fastest", firstName: "Priya", steps: 2, caption: "Priya, 0.31s, fastest hand so far" },
  ]);
  const withBells = [...rows, row("Dev", 9, "10:42", 450, "d@x"), row("Dev", 9, "12:00", 500, "d@x"), row("Mo", 9, "12:10", null, "m@x")];
  expect(buildHighlights(withBells, time).map((h) => h.caption)).toEqual([
    "Priya, 0.31s, fastest hand so far", "Dev rang the bell at 10:42", "Mo rang the bell at 12:10",
  ]);
  expect(JSON.stringify(buildHighlights(withBells, time))).not.toContain("@");
});

test("no swings, or only untimed swings at the bottom, means no replay", () => {
  expect(buildHighlights([], time)).toEqual([]);
  expect(buildHighlights([row("Sam", 0, "09:00", null)], time)).toEqual([]);
});

test("the announcer line follows the result", () => {
  expect(voiceForResult({ steps: 9, toNext: 0, level: "Leader" })).toBe("leader");
  expect(voiceForResult({ steps: 8, toNext: 1, level: "Practitioner" })).toBe("close");
  expect(voiceForResult({ steps: 3, toNext: 1, level: "Explorer" })).toBe("close");
  expect(voiceForResult({ steps: 1, toNext: 3, level: "Explorer" })).toBe("low");
  expect(voiceForResult({ steps: 5, toNext: 4, level: "Practitioner" })).toBe("mid");
});
