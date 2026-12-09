// Shared, pure monthly email logic used by the admin page and the monthly-emails edge function.
import { buildExplorerCards, buildPractitionerCards, isDone, normaliseLevel, type ModuleCardSpec, type StaffProfile } from "./journeyCore.ts";
import { isDoneCompletion } from "./moduleDoneCore.ts";

export const MONTHLY_EMAIL_STAFF_COLS = "email,name,user_id,assigned_level,practitioner_unlocked,leader_unlocked,teams_explorer_evidenced,forms_explorer_evidenced,canva_explorer_evidenced,edpuzzle_explorer_evidenced,copilot_explorer_evidenced,teams_practitioner_evidenced,forms_practitioner_evidenced,canva_practitioner_evidenced,edpuzzle_practitioner_evidenced,copilot_practitioner_evidenced";
export const emailTypeCounts = (rows: { EmailType: string }[]) => { const m: Record<string, number> = {}; rows.forEach((r) => { m[r.EmailType] = (m[r.EmailType] ?? 0) + 1; }); return m; };

export interface EmailModule { module_id: string; estimated_minutes: number; email_benefit: string | null }
export interface EmailFocus { month: string; topic: string; dates_text: string | null; booking_link: string | null; recordings_link?: string | null }
export interface EmailCompletion { staff_email: string; module_id: string; quiz_passed: boolean | null; completed_via?: string | null }
export interface EmailShare { staff_email: string; tool: string; approved: boolean; declared_at?: string | null }
export interface EmailLeaderCard { staff_email: string; created_at?: string | null }
export interface EmailEvent { staff_email: string; event: string; occurred_at: string }
export interface EmailRow { Email: string; FirstName: string; EmailType: string; Subject: string; BodyHtml: string }
export const EMAIL_HEADERS: (keyof EmailRow)[] = ["Email", "FirstName", "EmailType", "Subject", "BodyHtml"];

/** How long a Leader is congratulated for after sign-off; after that they get no monthly email. */
export const LEADER_CONGRATS_DAYS = 31;
const LEADER_TOOLS = ["teams", "forms", "canva", "edpuzzle", "copilot", "immersive"];
const LEADER_TOOL_NAME: Record<string, string> = { teams: "MS Teams", forms: "MS Forms", canva: "Canva", edpuzzle: "Edpuzzle", copilot: "Microsoft Copilot", immersive: "Immersive Room" };
const DAY = 86_400_000;

export const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const p = (html: string) => `<p>${html}</p>`;

export function formatMinutes(min: number) {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `about ${m} minutes`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `about ${h} hr ${r} mins` : `about ${h} hr`;
}

export const firstName = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0] || "there";

const effectiveLevel = (s: StaffProfile) => s.leader_unlocked ? "Leader" : s.practitioner_unlocked ? "Practitioner" : normaliseLevel(s.assigned_level);

const CLOSING = [
  p("If you have any questions or run into any issues, please get in touch at immersive@bradfordcollege.ac.uk or m.worthington@bradfordcollege.ac.uk."),
  p("Best wishes,<br>The LDI team"),
];

export function focusLine(focus: EmailFocus | null) {
  if (!focus) return "Every module can be done online, at a time that suits you, so you can work through them at your own pace. Webinar dates are always advertised in advance on the Go Digital Teams channel, and sessions are recorded.";
  const intro = `This month's focus is ${escapeHtml(focus.topic)}.`;
  const recordings = focus.recordings_link?.trim();
  if (!focus.dates_text?.trim()) {
    if (recordings) return `${intro} If you missed the webinars, you can <a href="${escapeHtml(recordings)}">watch the recordings</a>, then complete the knowledge check and reflection on the platform to sign off the module. New webinar dates are always advertised in advance on the Go Digital Teams channel.`;
    return `${intro} Every module can be done online, at a time that suits you. New webinar dates are always advertised in advance on the Go Digital Teams channel.`;
  }
  const book = focus.booking_link ? `<a href="${escapeHtml(focus.booking_link)}">Book through the platform</a>` : "Book through the platform";
  const recorded = recordings ? `<a href="${escapeHtml(recordings)}">Sessions are recorded</a>` : "Sessions are recorded";
  return `${intro} Webinars run on ${escapeHtml(focus.dates_text)}, and attending counts towards your modules. ${book}. ${recorded}, and new dates are always advertised in advance on the Go Digital Teams channel.`;
}

export function buildEmailRows(input: {
  staff: any[]; completions: EmailCompletion[]; shares: EmailShare[]; cards?: EmailLeaderCard[]; events: EmailEvent[]; modules: EmailModule[]; focus: EmailFocus | null; now?: number;
}): EmailRow[] {
  const now = input.now ?? Date.now();
  const mod = new Map(input.modules.map((m) => [m.module_id, m]));
  const done = new Map<string, string[]>(), pending = new Map<string, string[]>();
  for (const c of input.completions) {
    const e = c.staff_email.toLowerCase();
    const target = isDoneCompletion(c) ? done : c.quiz_passed === false ? pending : null;
    if (target) (target.get(e) ?? target.set(e, []).get(e)!).push(c.module_id);
  }
  const shared = new Map<string, Set<string>>();
  // Leader sign-off follows tags_earned (b4-leader): six approved shares plus a Leader card,
  // dated by the latest of those shares and the card.
  const latest = new Map<string, number>(), hasCard = new Set<string>();
  const stamp = (e: string, at?: string | null) => { const t = at ? new Date(at).getTime() : NaN; if (!Number.isNaN(t)) latest.set(e, Math.max(latest.get(e) ?? 0, t)); };
  for (const s of input.shares) if (s.approved && LEADER_TOOLS.includes(s.tool)) { const e = s.staff_email.toLowerCase(); (shared.get(e) ?? shared.set(e, new Set()).get(e)!).add(s.tool); stamp(e, s.declared_at); }
  for (const c of input.cards ?? []) { const e = c.staff_email.toLowerCase(); hasCard.add(e); stamp(e, c.created_at); }
  const recent = new Map<string, EmailEvent>();
  for (const ev of input.events) {
    if (ev.event !== "explorer_complete" && ev.event !== "practitioner_complete") continue;
    if (now - new Date(ev.occurred_at).getTime() > 31 * DAY) continue;
    const e = ev.staff_email.toLowerCase(), cur = recent.get(e);
    if (!cur || cur.occurred_at < ev.occurred_at) recent.set(e, ev);
  }

  const partDone = (s: StaffProfile, d: string[], id: string) => d.includes(id) || (s as any)[`${id}_evidenced`] === true;
  const next = (s: StaffProfile, d: string[], card: ModuleCardSpec) => {
    const parts = card.partIds.filter((id) => !partDone(s, d, id));
    const ids = parts.length ? parts : card.partIds;
    return { name: card.name, time: formatMinutes(ids.reduce((t, id) => t + (mod.get(id)?.estimated_minutes ?? 0), 0)), benefit: escapeHtml(mod.get(ids[0])?.email_benefit ?? "") };
  };

  const rows: EmailRow[] = [];
  for (const raw of input.staff) {
    const s = raw as StaffProfile;
    const email = (s.email ?? "").trim();
    if (!email || !s.assigned_level) continue;
    const e = email.toLowerCase();
    const fn = firstName(s.name);
    const hi = p(`Hi ${escapeHtml(fn)},`);
    const d = done.get(e) ?? [];
    const level = effectiveLevel(s);
    const cards = level === "Practitioner" ? buildPractitionerCards(s, d, undefined, pending.get(e) ?? []) : buildExplorerCards(s, d, undefined, pending.get(e) ?? []);
    const total = cards.length, x = cards.filter((c) => isDone(c.status)).length;
    const outstanding = cards.filter((c) => !isDone(c.status));
    const tools = shared.get(e) ?? new Set<string>();
    const nextTool = LEADER_TOOLS.find((t) => !tools.has(t));

    if (!(raw as { user_id?: string | null }).user_id) {
      let step: string;
      if (level === "Leader") step = "Your self-assessment places you at Leader level. Your first step is to share an example of one of the tools on the Big 4 Padlet.";
      else {
        const n = outstanding[0] ? next(s, d, outstanding[0]) : null;
        const covered = x > 0 ? ` and has already covered ${x} of the ${total} modules` : "";
        step = `Your self-assessment places you at ${level} level${covered}.` + (n ? ` Your first step is ${escapeHtml(n.name)}, ${n.time}, which shows you how to ${n.benefit}.` : "");
      }
      rows.push({ Email: email, FirstName: fn, EmailType: "welcome", Subject: "Your Big 4 journey is ready", BodyHtml: [hi,
        p("The Big 4 is the college's digital teaching programme, covering MS Teams, MS Forms, Copilot, Canva and Edpuzzle. Each module is short and practical, and focuses on tools that save time and help learners take part."),
        p(step), p('Every module you complete adds a new tag to your Bradford ThreadWorks collection, and every level you move up adds a level tag and a Big 4 pin badge. You can see your tags on your <a href="https://bradfordthreadworks.online/">Bradford ThreadWorks profile</a>.'),
        p("Your journey is at bradfordbig4.online. Sign in with your college account to get started."), ...CLOSING].join("") });
      continue;
    }

    let type: string, subject: string, para: string;
    const ev = recent.get(e);
    const finished = (completed: "Explorer" | "Practitioner") => {
      type = "level_finished"; subject = `You've completed Big 4 ${completed}`;
      if (completed === "Practitioner") para = "Congratulations on completing Practitioner. Your badge is on its way. Leader is now open: your first step is to share an example of one of the tools on the Big 4 Padlet.";
      else {
        const pc = buildPractitionerCards(s, d).find((c) => !isDone(c.status));
        const n = pc ? next(s, d, pc) : null;
        para = `Congratulations on completing Explorer. Your badge is on its way. Practitioner is now open` + (n ? `, starting with ${escapeHtml(n.name)}, which shows you how to ${n.benefit}.` : ".");
      }
    };
    if (level === "Leader" && !nextTool && hasCard.has(e)) {
      // Congratulated once: only while the sign-off is recent, then no monthly email at all.
      const signedOff = latest.get(e);
      if (signedOff === undefined || now - signedOff > LEADER_CONGRATS_DAYS * DAY) continue;
      type = "leader_complete"; subject = "Congratulations, you've completed your Big 4 journey";
      para = "Congratulations, you've completed your Big 4 journey. You've shared all six tools and you're now a Big 4 Leader. Thank you for the practice you've shared. Colleagues can find your examples on the Big 4 Leaders board.";
    }
    else if (level === "Leader" && !nextTool) { type = "leader_sharing"; subject = "Your Big 4 update"; para = "Thank you for sharing all six tools. The last step to be signed off as a Big 4 Leader is to add your 'one thing I'd try' card on the platform."; }
    else if (level === "Leader") { type = "leader_sharing"; subject = "Your Big 4 update"; para = `Thank you for leading the way. You'll be signed off as a Big 4 Leader once you've shared all six tools on Padlet and added your 'one thing I'd try' card on the platform. Your next tool to share is ${LEADER_TOOL_NAME[nextTool!]}. Colleagues find real classroom examples the most useful.`; }
    else if (ev) finished(ev.event === "practitioner_complete" ? "Practitioner" : "Explorer");
    else if (outstanding.length === 0) finished(level);
    else {
      const waiting = outstanding.find((c) => c.status === "attended_pending");
      const n = next(s, d, waiting ?? outstanding[0]);
      subject = `Your Big 4 next step: ${n.name}`;
      if (waiting) { type = "check_waiting"; para = `Thank you for attending the ${escapeHtml(n.name)} session. There's one quick step left: the knowledge check takes about 5 minutes, signs the module off and adds the ${escapeHtml(n.name)} tag to your <a href="https://bradfordthreadworks.online/">Bradford ThreadWorks profile</a>. That puts you at ${x + 1} of ${total} for ${level}.`; }
      else if (outstanding.length === 1) { type = "one_away"; para = `You're one module away from your ${level} badge. ${escapeHtml(n.name)} takes ${n.time} and shows you how to ${n.benefit}.`; }
      else { type = "modules_to_go"; para = `You've completed ${x} of ${total} at ${level} level. Next up is ${escapeHtml(n.name)}, ${n.time}, which shows you how to ${n.benefit}.`; }
    }
    const body = [hi, p(para!), p(focusLine(input.focus))];
    if (type! !== "leader_complete") body.push(p('Every module you complete adds a new tag to your Bradford ThreadWorks collection, and every level you move up adds a level tag and a Big 4 pin badge.' + (type === "check_waiting" ? "" : ' You can see your tags on your <a href="https://bradfordthreadworks.online/">Bradford ThreadWorks profile</a>.')));
    body.push(p("Your journey is at bradfordbig4.online. Sign in with your college account and your next step will be the first thing you see."), ...CLOSING);
    rows.push({ Email: email, FirstName: fn, EmailType: `monthly:${type!}`, Subject: subject!, BodyHtml: body.join("") });
  }
  return rows;
}

