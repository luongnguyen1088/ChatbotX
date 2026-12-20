CREATE TABLE IF NOT EXISTS "TagFollowupRule" (
  "id" bigint PRIMARY KEY NOT NULL,
  "createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
  "updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
  "workspaceId" bigint NOT NULL,
  "tagId" bigint NOT NULL,
  "name" text NOT NULL,
  "inboxIds" jsonb,
  "delayMinutes" integer NOT NULL,
  "messageText" text NOT NULL,
  "imageUrl" text,
  "stopOnOrder" boolean DEFAULT true NOT NULL,
  "enabled" boolean DEFAULT true NOT NULL,
  "sentCount" integer DEFAULT 0 NOT NULL,
  "lastRunAt" timestamp(6) with time zone
);
--> statement-breakpoint
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TagFollowupRule_workspaceId_Workspace_id_fkey' AND conrelid = '"TagFollowupRule"'::regclass) THEN
 ALTER TABLE "TagFollowupRule" ADD CONSTRAINT "TagFollowupRule_workspaceId_Workspace_id_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
 END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TagFollowupRule_tagId_Tag_id_fkey' AND conrelid = '"TagFollowupRule"'::regclass) THEN
 ALTER TABLE "TagFollowupRule" ADD CONSTRAINT "TagFollowupRule_tagId_Tag_id_fkey" FOREIGN KEY ("tagId") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;
 END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "TagFollowupRule_workspaceId_enabled_idx" ON "TagFollowupRule" ("workspaceId", "enabled");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "TagFollowupRule_tagId_idx" ON "TagFollowupRule" ("tagId");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "TagFollowupDelivery" (
  "id" bigint PRIMARY KEY NOT NULL,
  "createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
  "updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
  "workspaceId" bigint NOT NULL,
  "ruleId" bigint NOT NULL,
  "conversationId" bigint NOT NULL,
  "contactId" bigint NOT NULL,
  "contactInboxId" bigint NOT NULL,
  "anchorIncomingAt" timestamp(6) with time zone NOT NULL,
  "status" text NOT NULL,
  "errorMessage" text,
  "sentAt" timestamp(6) with time zone
);
--> statement-breakpoint
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TagFollowupDelivery_workspaceId_Workspace_id_fkey' AND conrelid = '"TagFollowupDelivery"'::regclass) THEN
 ALTER TABLE "TagFollowupDelivery" ADD CONSTRAINT "TagFollowupDelivery_workspaceId_Workspace_id_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
 END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TagFollowupDelivery_ruleId_TagFollowupRule_id_fkey' AND conrelid = '"TagFollowupDelivery"'::regclass) THEN
 ALTER TABLE "TagFollowupDelivery" ADD CONSTRAINT "TagFollowupDelivery_ruleId_TagFollowupRule_id_fkey" FOREIGN KEY ("ruleId") REFERENCES "TagFollowupRule"("id") ON DELETE CASCADE ON UPDATE CASCADE;
 END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TagFollowupDelivery_conversationId_Conversation_id_fkey' AND conrelid = '"TagFollowupDelivery"'::regclass) THEN
 ALTER TABLE "TagFollowupDelivery" ADD CONSTRAINT "TagFollowupDelivery_conversationId_Conversation_id_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
 END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TagFollowupDelivery_contactId_Contact_id_fkey' AND conrelid = '"TagFollowupDelivery"'::regclass) THEN
 ALTER TABLE "TagFollowupDelivery" ADD CONSTRAINT "TagFollowupDelivery_contactId_Contact_id_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
 END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TagFollowupDelivery_contactInboxId_ContactInbox_id_fkey' AND conrelid = '"TagFollowupDelivery"'::regclass) THEN
 ALTER TABLE "TagFollowupDelivery" ADD CONSTRAINT "TagFollowupDelivery_contactInboxId_ContactInbox_id_fkey" FOREIGN KEY ("contactInboxId") REFERENCES "ContactInbox"("id") ON DELETE CASCADE ON UPDATE CASCADE;
 END IF;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "TagFollowupDelivery_rule_conv_anchor_key" ON "TagFollowupDelivery" ("ruleId", "conversationId", "anchorIncomingAt");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "TagFollowupDelivery_workspaceId_createdAt_idx" ON "TagFollowupDelivery" ("workspaceId", "createdAt" DESC);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "QuickBroadcast" (
  "id" bigint PRIMARY KEY NOT NULL,
  "createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
  "updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
  "workspaceId" bigint NOT NULL,
  "createdByUserId" bigint,
  "name" text NOT NULL,
  "inboxIds" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "includeTagIds" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "excludeTagIds" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "messageText" text NOT NULL,
  "imageUrls" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "status" text NOT NULL,
  "totalRecipients" integer DEFAULT 0 NOT NULL,
  "sentCount" integer DEFAULT 0 NOT NULL,
  "failedCount" integer DEFAULT 0 NOT NULL,
  "completedAt" timestamp(6) with time zone
);
--> statement-breakpoint
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'QuickBroadcast_workspaceId_Workspace_id_fkey' AND conrelid = '"QuickBroadcast"'::regclass) THEN
 ALTER TABLE "QuickBroadcast" ADD CONSTRAINT "QuickBroadcast_workspaceId_Workspace_id_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
 END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'QuickBroadcast_createdByUserId_User_id_fkey' AND conrelid = '"QuickBroadcast"'::regclass) THEN
 ALTER TABLE "QuickBroadcast" ADD CONSTRAINT "QuickBroadcast_createdByUserId_User_id_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
 END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "QuickBroadcast_workspaceId_createdAt_idx" ON "QuickBroadcast" ("workspaceId", "createdAt" DESC);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "QuickBroadcastRecipient" (
  "id" bigint PRIMARY KEY NOT NULL,
  "createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
  "updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
  "workspaceId" bigint NOT NULL,
  "quickBroadcastId" bigint NOT NULL,
  "conversationId" bigint NOT NULL,
  "contactId" bigint NOT NULL,
  "contactInboxId" bigint NOT NULL,
  "status" text NOT NULL,
  "errorMessage" text,
  "sentAt" timestamp(6) with time zone
);
--> statement-breakpoint
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'QuickBroadcastRecipient_workspaceId_Workspace_id_fkey' AND conrelid = '"QuickBroadcastRecipient"'::regclass) THEN
 ALTER TABLE "QuickBroadcastRecipient" ADD CONSTRAINT "QuickBroadcastRecipient_workspaceId_Workspace_id_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
 END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'QuickBroadcastRecipient_quickBroadcastId_QuickBroadcast_id_fkey' AND conrelid = '"QuickBroadcastRecipient"'::regclass) THEN
 ALTER TABLE "QuickBroadcastRecipient" ADD CONSTRAINT "QuickBroadcastRecipient_quickBroadcastId_QuickBroadcast_id_fkey" FOREIGN KEY ("quickBroadcastId") REFERENCES "QuickBroadcast"("id") ON DELETE CASCADE ON UPDATE CASCADE;
 END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'QuickBroadcastRecipient_conversationId_Conversation_id_fkey' AND conrelid = '"QuickBroadcastRecipient"'::regclass) THEN
 ALTER TABLE "QuickBroadcastRecipient" ADD CONSTRAINT "QuickBroadcastRecipient_conversationId_Conversation_id_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
 END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'QuickBroadcastRecipient_contactId_Contact_id_fkey' AND conrelid = '"QuickBroadcastRecipient"'::regclass) THEN
 ALTER TABLE "QuickBroadcastRecipient" ADD CONSTRAINT "QuickBroadcastRecipient_contactId_Contact_id_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
 END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'QuickBroadcastRecipient_contactInboxId_ContactInbox_id_fkey' AND conrelid = '"QuickBroadcastRecipient"'::regclass) THEN
 ALTER TABLE "QuickBroadcastRecipient" ADD CONSTRAINT "QuickBroadcastRecipient_contactInboxId_ContactInbox_id_fkey" FOREIGN KEY ("contactInboxId") REFERENCES "ContactInbox"("id") ON DELETE CASCADE ON UPDATE CASCADE;
 END IF;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "QuickBroadcastRecipient_broadcast_conv_key" ON "QuickBroadcastRecipient" ("quickBroadcastId", "conversationId");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "QuickBroadcastRecipient_broadcast_status_idx" ON "QuickBroadcastRecipient" ("quickBroadcastId", "status");
