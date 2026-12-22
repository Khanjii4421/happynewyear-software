# New Year Gift Portal 2027

A luxury-minimal, interactive New Year Gift Management Portal built with React, TypeScript, Tailwind CSS, GSAP, Supabase, and Vercel.

## 1. Database Setup (Supabase)

1. Create a new project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** in your Supabase dashboard.
3. Copy and run the entire contents of `supabase/migrations/001_initial_schema.sql`.
4. This creates all 8 tables (`admin_profiles`, `company_settings`, `employees`, `gifts`, `qr_tokens`, `scan_logs`, `gift_claims`, `public_messages`), Row Level Security (RLS) policies, Realtime publication for `public_messages`, and the `company-assets` storage bucket.

## 2. Admin Account Setup

1. In Supabase Dashboard, go to **Authentication → Users → Add User** and create your admin user (email + password).
2. Copy the new user's **UUID**.
3. Run the following SQL in the Supabase SQL Editor (replacing the UUID and email):
   ```sql
   INSERT INTO public.admin_profiles (user_id, email, full_name, role)
   VALUES ('YOUR_USER_UUID', 'admin@yourcompany.com', 'Admin Name', 'super_admin');
   ```
4. Sign in at `/admin/login`.

## 3. Environment Variables

Copy `.env.example` to `.env` for local development, and add the same variables in **Vercel Project Settings → Environment Variables**:

- `VITE_SUPABASE_URL`: Your Supabase Project URL
- `VITE_SUPABASE_ANON_KEY`: Your Supabase `anon` public key
- `SUPABASE_URL`: Your Supabase Project URL
- `SUPABASE_SERVICE_ROLE_KEY`: Your Supabase `service_role` key (server-side only; never prefix with `VITE_`)

## 4. Vercel Deployment

1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import the project in [vercel.com](https://vercel.com).
3. Add the 4 environment variables above.
4. Deploy. `vercel.json` automatically routes `/api/*` to serverless functions and all other routes to the React SPA.

## 5. QR Generation & Printing

1. Sign in to `/admin` and go to **Employees & Gifts** to add each employee and their assigned gift.
2. A unique, cryptographically random QR token is generated automatically for each employee.
3. Go to **QR Codes & Print** to:
   - Download individual high-resolution PNG QR codes.
   - Click **Download Print-Ready PDF** to export an A4 sheet with 6 standee cards per page.
   - Or click **Print Sheet** to print directly.

## 6. Mobile & Desktop Testing Checklist

- [ ] Scan a generated QR code on iOS Safari and Android Chrome (`/surprise/<token>`).
- [ ] Verify no horizontal scrolling on mobile viewports (375px+).
- [ ] Tap the 3D gift box and verify the GSAP unwrap animation, golden particles, and gift reveal.
- [ ] Test claim validation: entering a mismatched name is rejected; entering the assigned name succeeds once and blocks duplicate claims.
- [ ] Approve the submitted message in `/admin` → **Message Wall** and verify it appears in real time on `/wall`.
- [ ] Upload your company logo and customize headings/colors in `/admin` → **Portal Settings**.
