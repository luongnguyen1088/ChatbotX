CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
ALTER TABLE "Conversation"
  ADD COLUMN IF NOT EXISTS "reminderAt" timestamp(6) with time zone,
  ADD COLUMN IF NOT EXISTS "reminderNote" text,
  ADD COLUMN IF NOT EXISTS "reminderUserId" bigint;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'Conversation_reminderUserId_User_id_fkey'
      AND conrelid = '"Conversation"'::regclass
  ) THEN
    ALTER TABLE "Conversation"
      ADD CONSTRAINT "Conversation_reminderUserId_User_id_fkey"
      FOREIGN KEY ("reminderUserId") REFERENCES "User"(id) ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "Conversation_workspaceId_reminderAt_idx"
  ON "Conversation" ("workspaceId", "reminderAt")
  WHERE "reminderAt" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "Message_text_trgm_idx"
  ON "Message" USING gin ("text" gin_trgm_ops)
  WHERE "text" IS NOT NULL;
