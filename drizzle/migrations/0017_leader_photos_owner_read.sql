DROP POLICY IF EXISTS "Leader photos owner, admin or published card read" ON storage.objects;
CREATE POLICY "Leader photos owner or admin read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'leader-photos'
    AND ((select auth.uid())::text = (storage.foldername(name))[1] OR (select public.is_admin()))
  );