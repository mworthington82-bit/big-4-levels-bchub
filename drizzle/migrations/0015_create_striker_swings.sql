CREATE TABLE public.striker_swings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_email text NOT NULL,
  first_name text NOT NULL,
  steps integer NOT NULL,
  level text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  swung_at timestamptz
);
CREATE INDEX striker_swings_sent_at_idx ON public.striker_swings (sent_at DESC);
GRANT SELECT, INSERT, UPDATE ON public.striker_swings TO authenticated;
GRANT ALL ON public.striker_swings TO service_role;
ALTER TABLE public.striker_swings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins view swings" ON public.striker_swings FOR SELECT TO authenticated USING ((select public.is_admin()));
CREATE POLICY "Admins add swings" ON public.striker_swings FOR INSERT TO authenticated WITH CHECK ((select public.is_admin()));
CREATE POLICY "Admins update swings" ON public.striker_swings FOR UPDATE TO authenticated USING ((select public.is_admin())) WITH CHECK ((select public.is_admin()));