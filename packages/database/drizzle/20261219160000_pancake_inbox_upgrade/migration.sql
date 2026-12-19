ALTER TABLE "SavedReply" ADD COLUMN IF NOT EXISTS "category" text;
--> statement-breakpoint
ALTER TABLE "SavedReply" ADD COLUMN IF NOT EXISTS "attachments" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "Workspace" ADD COLUMN IF NOT EXISTS "inboxSettings" jsonb;
