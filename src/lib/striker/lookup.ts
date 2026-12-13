// Reads for the Strength Test. Nothing here changes staff records or progression;
// the only writes are to the admin-only striker_swings log.
import { supabase } from "@/integrations/supabase/client";
import { isDoneCompletion } from "@/lib/moduleDone";
import { deriveEffectiveLevel } from "@/lib/progression";
import type { Player } from "./channel";
import { bestScore, buildHighlights, topFastest, type Fastest, type Highlight, type SwingRow } from "./highlights";
import { strikerProgress } from "./progress";

export type StaffRow = Record<string, any>;

const TOOLS = ["teams", "forms", "canva", "edpuzzle", "copilot"];
export const STAFF_COLS = [
  "email", "name", "department", "assigned_level", "practitioner_unlocked", "leader_unlocked",
  ...TOOLS.flatMap((t) => [`${t}_explorer_evidenced`, `${t}_practitioner_evidenced`]),
].join(",");

const db = supabase as any;

const fetchAll = async (table: string, cols: string, order: string): Promise<any[]> => {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select(cols).order(order).range(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
};

export const fetchAllStaff = (): Promise<StaffRow[]> => fetchAll("staff_profiles", STAFF_COLS, "email");

export const usernameOf = (email: string) => (email ?? "").split("@")[0].toLowerCase();

export const firstNameOf = (row: StaffRow): string => {
  let first = (row.name ?? "").trim().split(/\s+/)[0] ?? "";
  if (!first) {
    const part = usernameOf(row.email).split(".")[0];
    first = part.length > 1 ? part : "Colleague";
  }
  if (first === first.toLowerCase() || first === first.toUpperCase()) {
    first = first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
  }
  return first;
};

const todayStart = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
};

const doneIds = (rows: any[]) => rows.filter(isDoneCompletion).map((c) => c.module_id as string);

/** Works out a person's place on the tower and logs that they were sent up. */
export const preparePlayer = async (row: StaffRow): Promise<Player> => {
  const email = String(row.email).toLowerCase();
  const { data: comps, error } = await db
    .from("module_completions")
    .select("module_id,completed_via,quiz_passed")
    .ilike("staff_email", email);
  if (error) throw error;
  const progress = strikerProgress(row, doneIds(comps ?? []), deriveEffectiveLevel(row as any));
  const firstName = firstNameOf(row);

  const { data: prev } = await db
    .from("striker_swings")
    .select("steps")
    .eq("staff_email", email)
    .not("swung_at", "is", null)
    .gte("sent_at", todayStart())
    .order("sent_at", { ascending: false })
    .limit(1);
  const last = prev?.[0]?.steps;
  const plus = typeof last === "number" && progress.steps > last ? progress.steps - last : 0;

  const { data: logged } = await db
    .from("striker_swings")
    .insert({ staff_email: email, first_name: firstName, steps: progress.steps, level: progress.level })
    .select("id")
    .single();

  return { firstName, ...progress, plus, swingId: logged?.id ?? null };
};

/** Records that the button was hit, and how quickly (null when it was too early to time). */
export const markSwung = async (id: string | null, reactionMs: number | null = null) => {
  if (!id) return;
  await db.from("striker_swings").update({ swung_at: new Date().toISOString(), reaction_ms: reactionMs }).eq("id", id);
};

/** Exactly one match on the username (the part before @), or a full email. */
export const findByUsername = async (raw: string): Promise<StaffRow | null> => {
  const u = raw.trim().toLowerCase();
  if (!u) return null;
  const { data } = await db.from("staff_profiles").select(STAFF_COLS).ilike("email", u.includes("@") ? u : `${u}@%`).limit(2);
  return data?.length === 1 ? data[0] : null;
};

export interface Today { best: { firstName: string; steps: number } | null; fastest: Fastest[]; highlights: Highlight[] }

/** Today's swings since the last reset, boiled down to first names for the big screen. */
export const loadToday = async (resetAt: string | null): Promise<Today> => {
  const start = todayStart();
  const since = resetAt && resetAt > start ? resetAt : start;
  const { data, error } = await db
    .from("striker_swings")
    .select("first_name,steps,swung_at,reaction_ms,staff_email")
    .gte("swung_at", since)
    .order("swung_at", { ascending: true })
    .limit(1000);
  if (error) throw error;
  const rows = (data ?? []) as SwingRow[];
  return { best: bestScore(rows), fastest: topFastest(rows), highlights: buildHighlights(rows) };
};

export interface DeptScore { department: string; avg: number }

/** Average steps per department. Totals only; small and LDI/test groups are left out. */
export const departmentRace = async (): Promise<DeptScore[]> => {
  const [staff, comps, ldi] = await Promise.all([
    fetchAllStaff(),
    fetchAll("module_completions", "staff_email,module_id,completed_via,quiz_passed", "id"),
    db.from("ldi_team_emails").select("email"),
  ]);
  const ldiEmails = new Set<string>(((ldi.data as any[]) ?? []).map((r) => String(r.email).toLowerCase()));
  const byEmail = new Map<string, any[]>();
  for (const c of comps) {
    const k = String(c.staff_email).toLowerCase();
    if (!byEmail.has(k)) byEmail.set(k, []);
    byEmail.get(k)!.push(c);
  }
  const totals = new Map<string, { sum: number; n: number }>();
  for (const s of staff) {
    const email = String(s.email).toLowerCase();
    const dept = (s.department ?? "").trim();
    if (!dept || /^(ldi|test department)$/i.test(dept) || ldiEmails.has(email)) continue;
    const steps = strikerProgress(s, doneIds(byEmail.get(email) ?? []), deriveEffectiveLevel(s as any)).steps;
    const t = totals.get(dept) ?? { sum: 0, n: 0 };
    t.sum += steps;
    t.n += 1;
    totals.set(dept, t);
  }
  return [...totals.entries()]
    .filter(([, t]) => t.n >= 5)
    .map(([department, t]) => ({ department, avg: t.sum / t.n }))
    .sort((a, b) => b.avg - a.avg)
    .slice(0, 5);
};
