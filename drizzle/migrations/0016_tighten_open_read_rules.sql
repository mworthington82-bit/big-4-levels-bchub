-- modules
DROP POLICY IF EXISTS "Authenticated can read modules" ON public.modules;
CREATE POLICY "Read published modules or admin" ON public.modules
  FOR SELECT TO authenticated
  USING (is_published = true OR (select public.is_admin()));

-- quiz_questions
DROP POLICY IF EXISTS "Authenticated can read quiz_questions" ON public.quiz_questions;
CREATE POLICY "Read questions of published modules or admin" ON public.quiz_questions
  FOR SELECT TO authenticated
  USING (
    module_id IN (SELECT m.module_id FROM public.modules m WHERE m.is_published = true)
    OR (select public.is_admin())
  );

-- training_bookings
DROP POLICY IF EXISTS "Anyone authenticated can view bookings" ON public.training_bookings;
CREATE POLICY "Read visible bookings or admin" ON public.training_bookings
  FOR SELECT TO authenticated
  USING (is_visible = true OR (select public.is_admin()));

-- reflections (anonymous wall: college staff only)
DROP POLICY IF EXISTS "Signed-in staff view reflections" ON public.reflections;
CREATE POLICY "College staff view reflections" ON public.reflections
  FOR SELECT TO authenticated
  USING (
    (select lower(coalesce(auth.jwt() ->> 'email', ''))) LIKE '%@bradfordcollege.ac.uk'
    OR (select public.is_admin())
  );

-- leader_evidence
DROP POLICY IF EXISTS "Authenticated read leader evidence (non-PII via view)" ON public.leader_evidence;
CREATE POLICY "Owner, leaders and admins read leader evidence" ON public.leader_evidence
  FOR SELECT TO authenticated
  USING (
    user_id = (select auth.uid())
    OR (select public.is_leader())
    OR (select public.is_admin())
  );

-- immersive_sessions
DROP POLICY IF EXISTS "Authenticated read immersive sessions (non-PII via view)" ON public.immersive_sessions;
CREATE POLICY "Owner, leaders and admins read immersive sessions" ON public.immersive_sessions
  FOR SELECT TO authenticated
  USING (
    user_id = (select auth.uid())
    OR (select public.is_leader())
    OR (select public.is_admin())
  );

-- evidence_comments
DROP POLICY IF EXISTS "Authenticated users can view comments" ON public.evidence_comments;
CREATE POLICY "Owner, leaders and admins read comments" ON public.evidence_comments
  FOR SELECT TO authenticated
  USING (
    user_id = (select auth.uid())
    OR (select public.is_leader())
    OR (select public.is_admin())
  );

-- leader_card_reactions
DROP POLICY IF EXISTS "Signed-in read reactions" ON public.leader_card_reactions;
CREATE POLICY "Own reactions or admin read" ON public.leader_card_reactions
  FOR SELECT TO authenticated
  USING (
    lower(staff_email) = (select lower(coalesce(auth.jwt() ->> 'email', '')))
    OR (select public.is_admin())
  );

-- storage: leader-photos
DROP POLICY IF EXISTS "Leader photos signed-in read" ON storage.objects;
CREATE POLICY "Leader photos owner, admin or published card read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'leader-photos'
    AND (
      (storage.foldername(name))[1] = (select auth.uid())::text
      OR (select public.is_admin())
      OR name IN (SELECT c.photo_url FROM public.leader_cards c WHERE c.published = true AND c.photo_url IS NOT NULL)
    )
  );