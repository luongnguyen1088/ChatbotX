ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "pinnedAt" timestamp(6) with time zone;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "Conversation_workspaceId_pinnedAt_idx" ON "Conversation" ("workspaceId", "pinnedAt" DESC NULLS LAST) WHERE "pinnedAt" IS NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "WorkspaceMediaAsset" (
  "id" bigint PRIMARY KEY NOT NULL,
  "createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
  "updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
  "workspaceId" bigint NOT NULL,
  "name" text NOT NULL,
  "category" text DEFAULT 'general' NOT NULL,
  "url" text NOT NULL,
  "mimeType" text NOT NULL,
  "size" integer DEFAULT 0 NOT NULL,
  "createdByUserId" bigint
);
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'WorkspaceMediaAsset_workspaceId_Workspace_id_fkey' AND conrelid = '"WorkspaceMediaAsset"'::regclass) THEN
    ALTER TABLE "WorkspaceMediaAsset" ADD CONSTRAINT "WorkspaceMediaAsset_workspaceId_Workspace_id_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'WorkspaceMediaAsset_createdByUserId_User_id_fkey' AND conrelid = '"WorkspaceMediaAsset"'::regclass) THEN
    ALTER TABLE "WorkspaceMediaAsset" ADD CONSTRAINT "WorkspaceMediaAsset_createdByUserId_User_id_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "WorkspaceMediaAsset_workspaceId_category_idx" ON "WorkspaceMediaAsset" ("workspaceId", "category");
