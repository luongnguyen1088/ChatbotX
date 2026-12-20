ALTER TABLE "Product"
  ADD COLUMN IF NOT EXISTS "vendor" text,
  ADD COLUMN IF NOT EXISTS "category" text,
  ADD COLUMN IF NOT EXISTS "subcategory" text,
  ADD COLUMN IF NOT EXISTS "rank" integer DEFAULT 10 NOT NULL,
  ADD COLUMN IF NOT EXISTS "isActive" boolean DEFAULT true NOT NULL,
  ADD COLUMN IF NOT EXISTS "isSearchable" boolean DEFAULT true NOT NULL,
  ADD COLUMN IF NOT EXISTS "allowSpecialRequest" boolean DEFAULT false NOT NULL,
  ADD COLUMN IF NOT EXISTS "isAddonOnly" boolean DEFAULT false NOT NULL;
