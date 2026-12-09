ALTER TABLE public.monthly_email_focus ADD COLUMN recordings_link text;
ALTER TABLE public.monthly_email_focus ALTER COLUMN dates_text DROP NOT NULL;