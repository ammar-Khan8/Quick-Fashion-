-- 1. Ensure phone column exists on public.users
ALTER TABLE public.users
ADD COLUMN IF NOT EXISTS phone TEXT;

-- 2. Create user_addresses table
CREATE TABLE IF NOT EXISTS public.user_addresses (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address_line1 TEXT NOT NULL,
  address_line2 TEXT,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'India',
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Enforce at most one default address per user
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_addresses_one_default
ON public.user_addresses (user_id)
WHERE is_default = TRUE;
