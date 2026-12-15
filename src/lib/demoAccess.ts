// Demo allowlist — these emails get full read access to all platform content
// (GatedRoute bypass, auto-unlock Practitioner & Leader, skip prerequisite checklist)
// WITHOUT any admin rights. Admin remains gated by the server-side is_admin() RPC.

import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { isPresenterEmail, useDemoModeState } from "@/lib/demoMode";

export const DEMO_EMAILS: readonly string[] = [
  "g.hopkinson@bradfordcollege.ac.uk",
  "t.lythgow@bradfordcollege.ac.uk",
  "t.younis@bradfordcollege.ac.uk",
  "s.oconnell@bradfordcollege.ac.uk",
  "a.longden@bradfordcollege.ac.uk",
  "h.sajid2@bradfordcollege.ac.uk",
  "t.sajid@bradfordcollege.ac.uk",
  "m.hindle@bradfordcollege.ac.uk",
  "p.richardson@bradfordcollege.ac.uk",
  "j.adamson@bradfordcollege.ac.uk",
  "d.rauf2@bradfordcollege.ac.uk",
  "m.worthington@bradfordcollege.ac.uk",
  "r.yamin3@bradfordcollege.ac.uk",
  "m.jinar@bradfordcollege.ac.uk",
  "j.greenwood4@bradfordcollege.ac.uk",
  "m.parkin@bradfordcollege.ac.uk",
  "a.kaviel@bradfordcollege.ac.uk",
  "d.wardman@bradfordcollege.ac.uk",
  "a.kaur@bradfordcollege.ac.uk",
  "b.elliott@bradfordcollege.ac.uk",
  "c.naylor@bradfordcollege.ac.uk",
];

export const isDemoEmail = (email?: string | null): boolean => {
  if (!email) return false;
  return DEMO_EMAILS.includes(email.trim().toLowerCase());
};

/** Reactively reports whether the current authenticated user is a demo account. */
export const useIsDemoUser = (): boolean => {
  const [isDemo, setIsDemo] = useState(false);
  const [currentEmail, setCurrentEmail] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      setIsDemo(isDemoEmail(data.session?.user.email));
      setCurrentEmail(data.session?.user.email ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsDemo(isDemoEmail(session?.user.email));
      setCurrentEmail(session?.user.email ?? null);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  // While a presenter has sample-learner demo mode on, behave like a normal
  // learner (gates, prerequisites and welcome modal all apply) so the demo is real.
  const demoModeOn = useDemoModeState().on;
  return isDemo && !(demoModeOn && isPresenterEmail(currentEmail));
};
