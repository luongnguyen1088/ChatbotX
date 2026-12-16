CREATE TABLE "IntegrationSmartSales" (
	"id" bigint PRIMARY KEY,
	"createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"workspaceId" bigint NOT NULL,
	"baseUrl" text NOT NULL,
	"apiToken" text NOT NULL,
	"defaultWarehouseId" text,
	"defaultWarehouseName" text,
	"storeName" text,
	"autoSyncContact" boolean DEFAULT true NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "InboxOrder" (
	"id" bigint PRIMARY KEY,
	"createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"workspaceId" bigint NOT NULL,
	"contactId" bigint NOT NULL,
	"conversationId" bigint,
	"channelType" text,
	"idempotencyKey" text NOT NULL,
	"externalOrderId" text,
	"externalOrderCode" text,
	"warehouseId" text NOT NULL,
	"warehouseName" text,
	"customerName" text NOT NULL,
	"customerPhone" text NOT NULL,
	"customerAddress" text,
	"items" jsonb NOT NULL,
	"subtotal" double precision NOT NULL,
	"shippingFee" integer DEFAULT 0 NOT NULL,
	"discount" integer DEFAULT 0 NOT NULL,
	"prepaid" integer DEFAULT 0 NOT NULL,
	"total" integer NOT NULL,
	"codAmount" integer NOT NULL,
	"note" text,
	"status" text NOT NULL,
	"syncError" text,
	"createdByUserId" bigint,
	"syncedAt" timestamp(6) with time zone,
	"cancelledAt" timestamp(6) with time zone,
	"syncPayload" jsonb NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "IntegrationSmartSales_workspaceId_key" ON "IntegrationSmartSales" ("workspaceId");--> statement-breakpoint
CREATE UNIQUE INDEX "InboxOrder_idempotencyKey_key" ON "InboxOrder" ("idempotencyKey");--> statement-breakpoint
CREATE INDEX "InboxOrder_workspaceId_contactId_idx" ON "InboxOrder" ("workspaceId","contactId");--> statement-breakpoint
ALTER TABLE "IntegrationSmartSales" ADD CONSTRAINT "IntegrationSmartSales_workspaceId_Workspace_id_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "InboxOrder" ADD CONSTRAINT "InboxOrder_workspaceId_Workspace_id_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "InboxOrder" ADD CONSTRAINT "InboxOrder_contactId_Contact_id_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "InboxOrder" ADD CONSTRAINT "InboxOrder_conversationId_Conversation_id_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE SET NULL;