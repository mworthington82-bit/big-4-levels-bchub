import { expect, test } from "bun:test";
import ExcelJS from "exceljs";
import { buildEmailRows, emailsWorkbook, formatMinutes, focusLine } from "./monthlyEmails";
const modules = ["teams","forms","canva","edpuzzle","copilot"].flatMap((t) => [
  { module_id: `${t}_explorer`, estimated_minutes: 20, email_benefit: `${t} benefit` },
  { module_id: `${t}_practitioner`, estimated_minutes: 30, email_benefit: `${t} p benefit` }]).concat([{ module_id: "immersive_practitioner", estimated_minutes: 30, email_benefit: "imm" }]);
const st = (o = {}) => ({ email: "a@bradfordcollege.ac.uk", name: "Amy <B> Smith", user_id: "u", assigned_level: "Explorer", ...o });
const run = (staff, extra = {}) => buildEmailRows({ staff, completions: [], shares: [], events: [], modules, focus: null, now: Date.parse("2026-11-22"), ...extra });
const BADGE_LINE = 'Every module you complete adds a new tag to your Bradford ThreadWorks collection, and every level you move up adds a level tag and a Big 4 pin badge. You can see your tags on your <a href="https://bradfordthreadworks.online/">Bradford ThreadWorks profile</a>.';
test("times", () => { expect(formatMinutes(20)).toBe("about 20 minutes"); expect(formatMinutes(70)).toBe("about 1 hr 10 mins"); });
test("never logged in gets welcome, x=0 drops covered clause, name escaped", () => {
  const [r] = run([st({ user_id: null, name: "<Jo>" })]);
  expect(r.EmailType).toBe("welcome"); expect(r.Subject).toBe("Your Big 4 journey is ready");
  expect(r.BodyHtml).toContain("Hi &lt;Jo&gt;,"); expect(r.BodyHtml).not.toContain("already covered");
  expect(r.BodyHtml).toContain(BADGE_LINE);
  expect(run([st({ name: "" })])[0].FirstName).toBe("there");
});
test("priority: check_waiting, one_away, modules_to_go, level_finished, leader", () => {
  const cw = run([st()], { completions: [{ staff_email: "a@bradfordcollege.ac.uk", module_id: "canva_explorer", quiz_passed: false, completed_via: "in_person" }] })[0];
  expect(cw.EmailType).toBe("monthly:check_waiting");
  expect(cw.BodyHtml).toContain('Thank you for attending the Canva session.');
  expect(cw.BodyHtml).toContain('the knowledge check takes about 5 minutes, signs the module off and adds the Canva tag to your <a href="https://bradfordthreadworks.online/">Bradford ThreadWorks profile</a>. That puts you at');
  expect(cw.BodyHtml).toContain('<p>Every module you complete adds a new tag to your Bradford ThreadWorks collection, and every level you move up adds a level tag and a Big 4 pin badge.</p>');
  expect(cw.BodyHtml).not.toContain(BADGE_LINE);
  expect(cw.BodyHtml.split('href="https://bradfordthreadworks.online/"').length - 1).toBe(1);
  const r = run([st({ teams_explorer_evidenced: true, forms_explorer_evidenced: true, canva_explorer_evidenced: true, edpuzzle_explorer_evidenced: true })])[0];
  expect(r.EmailType).toBe("monthly:one_away"); expect(r.Subject).toBe("Your Big 4 next step: Microsoft Copilot");
  expect(r.BodyHtml).toContain(BADGE_LINE);
  expect(run([st()])[0].EmailType).toBe("monthly:modules_to_go");
  expect(run([st()])[0].BodyHtml).toContain(BADGE_LINE);
  expect(run([st({ practitioner_unlocked: true })], { events: [{ staff_email: "a@bradfordcollege.ac.uk", event: "explorer_complete", occurred_at: "2026-11-10" }] })[0].Subject).toBe("You've completed Big 4 Explorer");
  expect(run([st({ practitioner_unlocked: true })], { events: [{ staff_email: "a@bradfordcollege.ac.uk", event: "explorer_complete", occurred_at: "2026-11-10" }] })[0].BodyHtml).toContain(BADGE_LINE);
  const all = ["teams","forms","canva","edpuzzle","copilot","immersive"].map((tool) => ({ staff_email: "a@bradfordcollege.ac.uk", tool, approved: true, declared_at: "2026-10-01T10:00:00Z" }));
  expect(run([st({ leader_unlocked: true })], { shares: all.slice(0, 2) })[0].BodyHtml).toContain("<p>Thank you for leading the way. You'll be signed off as a Big 4 Leader once you've shared all six tools on Padlet and added your 'one thing I'd try' card on the platform. Your next tool to share is Canva. Colleagues find real classroom examples the most useful.</p>");
  expect(run([st({ leader_unlocked: true })], { shares: all.slice(0, 2) })[0].BodyHtml).toContain(BADGE_LINE);
});
test("Leader is signed off only with six approved shares and a card, and is congratulated once", () => {
  const A = "a@bradfordcollege.ac.uk", leader = [st({ leader_unlocked: true })];
  const all = ["teams","forms","canva","edpuzzle","copilot","immersive"].map((tool) => ({ staff_email: A, tool, approved: true, declared_at: "2026-10-01T10:00:00Z" }));
  const card = (created_at) => [{ staff_email: "A@bradfordcollege.ac.uk", created_at }];
  // Six shared, no card: card-only wording, still a sharing email.
  const noCard = run(leader, { shares: all })[0];
  expect(noCard.EmailType).toBe("monthly:leader_sharing");
  expect(noCard.BodyHtml).toContain("<p>Thank you for sharing all six tools. The last step to be signed off as a Big 4 Leader is to add your 'one thing I'd try' card on the platform.</p>");
  expect(noCard.BodyHtml).toContain(BADGE_LINE);
  // A card without all six approved shares is not a sign-off.
  const unapproved = all.map((s, i) => i === 5 ? { ...s, approved: false } : s);
  const five = run(leader, { shares: unapproved, cards: card("2026-11-20T10:00:00Z") })[0];
  expect(five.EmailType).toBe("monthly:leader_sharing"); expect(five.BodyHtml).toContain("Your next tool to share is Immersive Room.");
  // Signed off within the last 31 days (dated by the later of shares and card): congratulated.
  const lc = run(leader, { shares: all, cards: card("2026-10-22T00:00:00Z") })[0];
  expect(lc.EmailType).toBe("monthly:leader_complete");
  expect(lc.Subject).toBe("Congratulations, you've completed your Big 4 journey");
  expect(lc.BodyHtml).toContain("<p>Congratulations, you've completed your Big 4 journey. You've shared all six tools and you're now a Big 4 Leader. Thank you for the practice you've shared. Colleagues can find your examples on the Big 4 Leaders board.</p>");
  expect(lc.BodyHtml).not.toContain("pin badge"); expect(lc.BodyHtml).not.toContain("ThreadWorks");
  // Signed off more than 31 days ago: no monthly email at all.
  expect(run(leader, { shares: all, cards: card("2026-10-21T23:59:59Z") })).toEqual([]);
  // The date is the latest of shares and card, so a late share keeps it recent.
  const lateShare = all.map((s, i) => i === 0 ? { ...s, declared_at: "2026-11-15T09:00:00Z" } : s);
  expect(run(leader, { shares: lateShare, cards: card("2026-09-01T10:00:00Z") })[0].EmailType).toBe("monthly:leader_complete");
  const input = { staff: leader, completions: [], shares: all, cards: card("2026-11-01T10:00:00Z"), events: [], modules, focus: null, now: Date.parse("2026-11-22") };
  expect(coreBuild(input)).toEqual(buildEmailRows(input));
});
test("workbook has a table named Emails", async () => {
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await emailsWorkbook(run([st()])));
  expect(wb.worksheets[0].getTable("Emails")).toBeTruthy();
});
import { buildEmailRows as coreBuild } from "../../supabase/functions/_shared/monthlyEmailsCore.ts";
test("edge function path produces identical rows to admin path", () => {
  const input = { staff: [st({ user_id: null }), st({ email: "b@bradfordcollege.ac.uk" }), st({ email: "c@bradfordcollege.ac.uk", leader_unlocked: true })],
    completions: [{ staff_email: "b@bradfordcollege.ac.uk", module_id: "canva_explorer", quiz_passed: false, completed_via: "in_person" }],
    shares: [], events: [], modules, focus: { month: "December 2026", topic: "Edpuzzle", dates_text: "Tue 1 Dec", booking_link: "https://x" }, now: Date.parse("2026-11-22") };
  const a = buildEmailRows(input); expect(a.length).toBe(3); expect(coreBuild(input)).toEqual(a);
  expect(a[1].BodyHtml).toContain('This month\'s focus is Edpuzzle. Webinars run on Tue 1 Dec, and attending counts towards your modules. <a href="https://x">Book through the platform</a>. Sessions are recorded, and new dates are always advertised in advance on the Go Digital Teams channel.');
  expect(focusLine({ ...input.focus, booking_link: null })).toBe("This month's focus is Edpuzzle. Webinars run on Tue 1 Dec, and attending counts towards your modules. Book through the platform. Sessions are recorded, and new dates are always advertised in advance on the Go Digital Teams channel.");
  expect(focusLine(null)).toBe("Every module can be done online, at a time that suits you, so you can work through them at your own pace. Webinar dates are always advertised in advance on the Go Digital Teams channel, and sessions are recorded.");
  const noFocus = { ...input, focus: null };
  expect(coreBuild(noFocus)).toEqual(buildEmailRows(noFocus));
  expect(buildEmailRows(noFocus)[1].BodyHtml).toContain(focusLine(null));
});

const recordingFocus = { month: "December 2026", topic: "Edpuzzle", dates_text: null, booking_link: null, recordings_link: "https://example.org/recordings" };
test("focus with recordings but no dates offers recordings and platform sign-off", () => {
  const expected = 'This month\'s focus is Edpuzzle. If you missed the webinars, you can <a href="https://example.org/recordings">watch the recordings</a>, then complete the knowledge check and reflection on the platform to sign off the module. New webinar dates are always advertised in advance on the Go Digital Teams channel.';
  for (const dates_text of [null, "", "   "]) expect(focusLine({ ...recordingFocus, dates_text })).toBe(expected);
});
test("focus with neither dates nor recordings offers self-paced modules", () => {
  for (const recordings_link of [null, "", "   "]) expect(focusLine({ ...recordingFocus, recordings_link })).toBe("This month's focus is Edpuzzle. Every module can be done online, at a time that suits you. New webinar dates are always advertised in advance on the Go Digital Teams channel.");
});
test("dated focus links only the recorded sentence and retains booking behaviour", () => {
  expect(focusLine({ ...recordingFocus, dates_text: "Tue 1 Dec", booking_link: "https://example.org/book" })).toBe('This month\'s focus is Edpuzzle. Webinars run on Tue 1 Dec, and attending counts towards your modules. <a href="https://example.org/book">Book through the platform</a>. <a href="https://example.org/recordings">Sessions are recorded</a>, and new dates are always advertised in advance on the Go Digital Teams channel.');
});
test("focus escapes topic and recording link in both recording branches", () => {
  for (const dates_text of [null, "Tue 1 Dec"]) {
    const line = focusLine({ ...recordingFocus, dates_text, topic: 'Edpuzzle <Code> & "learning"', recordings_link: 'https://example.org/?a="x"&b=<y>\'z' });
    expect(line).toContain('Edpuzzle &lt;Code&gt; &amp; &quot;learning&quot;');
    expect(line).toContain('href="https://example.org/?a=&quot;x&quot;&amp;b=&lt;y&gt;&#39;z"');
  }
});
test("admin and edge email rows stay identical for every focus branch", () => {
  for (const focus of [null, recordingFocus, { ...recordingFocus, recordings_link: null }, { ...recordingFocus, dates_text: "Tue 1 Dec" }, { ...recordingFocus, dates_text: "Tue 1 Dec", recordings_link: null }]) {
    const input = { staff: [st()], completions: [], shares: [], events: [], modules, focus, now: Date.parse("2026-11-22") };
    const rows = buildEmailRows(input);
    expect(coreBuild(input)).toEqual(rows);
    expect(rows[0].BodyHtml).toContain(`<p>${focusLine(focus)}</p>`);
  }
});
