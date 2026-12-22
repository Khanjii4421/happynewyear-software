-- New Year Gift Portal 2027 - Migration 002
-- Private physical gift handover tracking, message-only employee flow, and updated settings.
-- Safe to run multiple times (idempotent).

-- 1. Make gift_claim_id nullable on public_messages and enforce 1 message per employee
ALTER TABLE public.public_messages
  ALTER COLUMN gift_claim_id DROP NOT NULL;

ALTER TABLE public.public_messages
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_public_messages_employee_id'
  ) THEN
    ALTER TABLE public.public_messages
      ADD CONSTRAINT uq_public_messages_employee_id UNIQUE (employee_id);
  END IF;
END $$;

-- 2. Add optional private gift_price column to gifts
ALTER TABLE public.gifts
  ADD COLUMN IF NOT EXISTS gift_price TEXT NOT NULL DEFAULT '';

-- 3. Create gift_handovers table (Admin-only physical gift tracking)
CREATE TABLE IF NOT EXISTS public.gift_handovers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL UNIQUE REFERENCES public.employees(id) ON DELETE CASCADE,
  gift_id UUID REFERENCES public.gifts(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned', 'ready_for_handover', 'handed_over')),
  handed_over_at TIMESTAMPTZ,
  handed_over_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  notes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gift_handovers_status ON public.gift_handovers(status);

ALTER TABLE public.gift_handovers ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'gift_handovers'
      AND policyname = 'Admins can manage gift_handovers'
  ) THEN
    CREATE POLICY "Admins can manage gift_handovers"
      ON public.gift_handovers FOR ALL
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;
END $$;

-- Backfill gift_handovers for any existing employees
INSERT INTO public.gift_handovers (employee_id, gift_id, status)
SELECT e.id, g.id, 'assigned'
FROM public.employees e
LEFT JOIN public.gifts g ON g.employee_id = e.id
ON CONFLICT (employee_id) DO NOTHING;

-- 4. Extend company_settings for the redesigned message-first portal
ALTER TABLE public.company_settings
  ADD COLUMN IF NOT EXISTS celebration_heading TEXT NOT NULL DEFAULT 'A Little Celebration, A Big Thank You!',
  ADD COLUMN IF NOT EXISTS celebration_description TEXT NOT NULL DEFAULT 'Your presence makes our team special. Share a New Year wish with us!',
  ADD COLUMN IF NOT EXISTS message_wall_subtitle TEXT NOT NULL DEFAULT 'Different people. One team. Countless memories.',
  ADD COLUMN IF NOT EXISTS enable_handover_sound BOOLEAN NOT NULL DEFAULT FALSE;

-- Update legacy default texts if untouched
UPDATE public.company_settings
SET
  gift_section_heading = CASE WHEN gift_section_heading = 'Your Personalized Gift' THEN 'A Little Celebration, A Big Thank You!' ELSE gift_section_heading END,
  claim_form_heading = CASE WHEN claim_form_heading = 'Claim Your Gift' THEN 'Leave Your New Year Message' ELSE claim_form_heading END,
  claim_button_text = CASE WHEN claim_button_text = 'CLAIM MY GIFT' THEN 'SUBMIT MY MESSAGE' ELSE claim_button_text END,
  success_screen_message = CASE
    WHEN success_screen_message = 'Thank you for being part of our team. Wishing you happiness, success, and unforgettable moments in 2027.'
      THEN 'Thank you for being part of our team. May 2027 bring happiness, success and unforgettable memories!'
    ELSE success_screen_message
  END,
  message_wall_heading = CASE WHEN message_wall_heading = 'New Year Wishes & Reflections' THEN 'Our New Year Messages' ELSE message_wall_heading END
WHERE id = 1;

-- 5. Private storage bucket for gift images (Admin-only access)
INSERT INTO storage.buckets (id, name, public)
VALUES ('gift-assets', 'gift-assets', false)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Admins can view gift assets'
  ) THEN
    CREATE POLICY "Admins can view gift assets"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'gift-assets' AND public.is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Admins can upload gift assets'
  ) THEN
    CREATE POLICY "Admins can upload gift assets"
      ON storage.objects FOR INSERT
      WITH CHECK (bucket_id = 'gift-assets' AND public.is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Admins can update gift assets'
  ) THEN
    CREATE POLICY "Admins can update gift assets"
      ON storage.objects FOR UPDATE
      USING (bucket_id = 'gift-assets' AND public.is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Admins can delete gift assets'
      THEN
    CREATE POLICY "Admins can delete gift assets"
      ON storage.objects FOR DELETE
      USING (bucket_id = 'gift-assets' AND public.is_admin());
  END IF;
END $$;

-- 6. Ensure public_messages is part of Realtime publication
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'public_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.public_messages;
  END IF;
END $$;
