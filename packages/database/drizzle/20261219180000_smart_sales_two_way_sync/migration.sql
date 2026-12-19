ALTER TABLE "IntegrationSmartSales" ADD COLUMN "webhookSecret" text;
--> statement-breakpoint
ALTER TABLE "Product" ADD COLUMN "externalSource" text, ADD COLUMN "externalProductId" text, ADD COLUMN "warehouseStocks" jsonb;
--> statement-breakpoint
CREATE UNIQUE INDEX "Product_workspaceId_externalSource_externalProductId_key" ON "Product" ("workspaceId", "externalSource", "externalProductId");
--> statement-breakpoint
ALTER TABLE "InboxOrder" ADD COLUMN "externalStatus" text, ADD COLUMN "reconciliationStatus" text, ADD COLUMN "shippingStatus" text, ADD COLUMN "source" text, ADD COLUMN "orderMetadata" jsonb;
--> statement-breakpoint
CREATE UNIQUE INDEX "InboxOrder_workspaceId_externalOrderId_key" ON "InboxOrder" ("workspaceId", "externalOrderId");
--> statement-breakpoint
CREATE TABLE "SmartSalesWebhookEvent" (
 "id" bigint PRIMARY KEY NOT NULL,
 "createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
 "updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
 "workspaceId" bigint NOT NULL REFERENCES "Workspace" ("id") ON DELETE CASCADE,
 "eventId" text NOT NULL,
 "eventType" text NOT NULL,
 "status" text NOT NULL,
 "error" text,
 "processedAt" timestamp(6) with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX "SmartSalesWebhookEvent_workspaceId_eventId_key" ON "SmartSalesWebhookEvent" ("workspaceId", "eventId");
