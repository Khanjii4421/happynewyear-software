-- New Year Gift Portal 2027 - Initial Schema & RLS
-- Run this in Supabase SQL Editor or via Supabase CLI

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Admin Profiles
CREATE TABLE IF NOT EXISTS public.admin_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'super_admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Company Settings (Singleton row id = 1)
CREATE TABLE IF NOT EXISTS public.company_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  company_name TEXT NOT NULL DEFAULT '',
  logo_url TEXT DEFAULT '',
  new_year_title TEXT NOT NULL DEFAULT 'HAPPY NEW YEAR 2027',
  welcome_heading TEXT NOT NULL DEFAULT 'A New Year. A New Beginning.',
  welcome_description TEXT NOT NULL DEFAULT 'A Special Surprise Awaits You!',
  default_greeting TEXT NOT NULL DEFAULT 'Wishing you happiness, growth, and unforgettable moments in 2027.',
  gift_section_heading TEXT NOT NULL DEFAULT 'Your Personalized Gift',
  claim_form_heading TEXT NOT NULL DEFAULT 'Claim Your Gift',
  claim_button_text TEXT NOT NULL DEFAULT 'CLAIM MY GIFT',
  success_screen_message TEXT NOT NULL DEFAULT 'Thank you for being part of our team. Wishing you happiness, success, and unforgettable moments in 2027.',
  footer_text TEXT NOT NULL DEFAULT 'New Year Celebration 2027',
  message_wall_heading TEXT NOT NULL DEFAULT 'New Year Wishes & Reflections',
  enable_animations BOOLEAN NOT NULL DEFAULT TRUE,
  enable_music BOOLEAN NOT NULL DEFAULT FALSE,
  music_url TEXT DEFAULT '',
  theme_primary TEXT NOT NULL DEFAULT '#111820',
  theme_background TEXT NOT NULL DEFAULT '#F7F5F0',
  theme_accent TEXT NOT NULL DEFAULT '#C6A66B',
  theme_surface TEXT NOT NULL DEFAULT '#E9E2D5',
  theme_sage TEXT NOT NULL DEFAULT '#A6B1A0',
  font_heading TEXT NOT NULL DEFAULT 'Cormorant Garamond',
  font_body TEXT NOT NULL DEFAULT 'Plus Jakarta Sans',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.company_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- 3. Employees
CREATE TABLE IF NOT EXISTS public.employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  designation TEXT NOT NULL,
  personalized_greeting TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_employees_designation ON public.employees(designation);

-- 4. Gifts (1-to-1 with Employee)
CREATE TABLE IF NOT EXISTS public.gifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL UNIQUE REFERENCES public.employees(id) ON DELETE CASCADE,
  gift_name TEXT NOT NULL,
  gift_description TEXT NOT NULL DEFAULT '',
  gift_image_url TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. QR Tokens (1-to-1 active token per Employee)
CREATE TABLE IF NOT EXISTS public.qr_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL UNIQUE REFERENCES public.employees(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  first_scanned_at TIMESTAMPTZ,
  last_scanned_at TIMESTAMPTZ,
  scan_count INTEGER NOT NULL DEFAULT 0,
  gift_revealed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qr_tokens_token ON public.qr_tokens(token);

-- 6. Scan Logs (Audit trail for repeated scans without duplicating employee/claim)
CREATE TABLE IF NOT EXISTS public.scan_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  qr_token_id UUID NOT NULL REFERENCES public.qr_tokens(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  user_agent TEXT DEFAULT '',
  ip_hash TEXT DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_scan_logs_employee ON public.scan_logs(employee_id, scanned_at DESC);

-- 7. Gift Claims (Strict 1-to-1 with Employee to prevent duplicate claims)
CREATE TABLE IF NOT EXISTS public.gift_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL UNIQUE REFERENCES public.employees(id) ON DELETE CASCADE,
  gift_id UUID NOT NULL REFERENCES public.gifts(id) ON DELETE CASCADE,
  qr_token_id UUID NOT NULL REFERENCES public.qr_tokens(id) ON DELETE CASCADE,
  claimed_name TEXT NOT NULL,
  message TEXT NOT NULL,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Public Messages (Moderated wall)
CREATE TABLE IF NOT EXISTS public.public_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gift_claim_id UUID NOT NULL UNIQUE REFERENCES public.gift_claims(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  employee_name TEXT NOT NULL,
  designation TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'hidden')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_public_messages_status_created ON public.public_messages(status, created_at DESC);

-- Helper function: check if current auth user is an admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_profiles WHERE user_id = auth.uid()
  );
$$;

-- Enable Row Level Security on all tables
ALTER TABLE public.admin_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scan_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gift_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_messages ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- company_settings: anyone can read, only admins can update
CREATE POLICY "Public can read company settings"
  ON public.company_settings FOR SELECT
  USING (true);

CREATE POLICY "Admins can manage company settings"
  ON public.company_settings FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- public_messages: anyone can read ONLY approved messages; admins can manage all
CREATE POLICY "Public can read approved messages"
  ON public.public_messages FOR SELECT
  USING (status = 'approved');

CREATE POLICY "Admins can manage all messages"
  ON public.public_messages FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- admin_profiles: admins can read their own profile
CREATE POLICY "Admins can read own profile"
  ON public.admin_profiles FOR SELECT
  USING (auth.uid() = user_id);

-- employees, gifts, qr_tokens, scan_logs, gift_claims: only admins (and service_role)
CREATE POLICY "Admins can manage employees"
  ON public.employees FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can manage gifts"
  ON public.gifts FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can manage qr_tokens"
  ON public.qr_tokens FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can read scan_logs"
  ON public.scan_logs FOR SELECT
  USING (public.is_admin());

CREATE POLICY "Admins can read gift_claims"
  ON public.gift_claims FOR SELECT
  USING (public.is_admin());

-- Enable Realtime for public_messages
ALTER PUBLICATION supabase_realtime ADD TABLE public.public_messages;

-- Storage bucket for company logo & gift images
INSERT INTO storage.buckets (id, name, public)
VALUES ('company-assets', 'company-assets', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public can view company assets"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'company-assets');

CREATE POLICY "Admins can upload company assets"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'company-assets' AND public.is_admin());

CREATE POLICY "Admins can update company assets"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'company-assets' AND public.is_admin());

CREATE POLICY "Admins can delete company assets"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'company-assets' AND public.is_admin());
