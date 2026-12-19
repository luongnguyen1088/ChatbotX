import {
  integrationSmartSalesService,
  smartSalesConfigSchema,
} from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
import { workspaceAuthorizedMidddleware } from "@/middlewares/auth"
import { authorizedAPI } from "@/orpc"

const workspace = z.object({ workspaceId: zodBigintAsString() })
const scoped = authorizedAPI
  .input(workspace)
  .use(workspaceAuthorizedMidddleware, (input) => input.workspaceId)
export const integrationSmartSalesAPIs = {
  getIntegrationStatus: scoped.handler(({ input }) =>
    integrationSmartSalesService.getPublicStatus(input.workspaceId),
  ),
  save: authorizedAPI
    .input(workspace.extend({ config: smartSalesConfigSchema }))
    .use(workspaceAuthorizedMidddleware, (input) => input.workspaceId)
    .handler(async ({ input, context }) => {
      await integrationSmartSalesService.assertAdmin(
        input.workspaceId,
        context.user.id,
      )
      return integrationSmartSalesService.upsertConfig(
        input.workspaceId,
        input.config,
      )
    }),
  test: authorizedAPI
    .input(workspace.extend({ baseUrl: z.url(), apiToken: z.string() }))
    .use(workspaceAuthorizedMidddleware, (input) => input.workspaceId)
    .handler(({ input }) =>
      integrationSmartSalesService.testSavedConnection(
        input.workspaceId,
        input,
      ),
    ),
  revealWebhookSecret: scoped.handler(async ({ input, context }) => {
    await integrationSmartSalesService.assertAdmin(
      input.workspaceId,
      context.user.id,
    )
    return integrationSmartSalesService.revealWebhookSecret(input.workspaceId)
  }),
  rotateWebhookSecret: scoped.handler(async ({ input, context }) => {
    await integrationSmartSalesService.assertAdmin(
      input.workspaceId,
      context.user.id,
    )
    return integrationSmartSalesService.rotateWebhookSecret(input.workspaceId)
  }),
  disconnect: scoped.handler(async ({ input, context }) => {
    await integrationSmartSalesService.assertAdmin(
      input.workspaceId,
      context.user.id,
    )
    return integrationSmartSalesService.disconnect(input.workspaceId)
  }),
  catalog: authorizedAPI
    .input(
      workspace.extend({
        warehouseId: z.string().optional(),
        query: z.string().max(200).optional(),
        productIds: z.array(z.string().min(1)).min(1).max(100).optional(),
      }),
    )
    .use(workspaceAuthorizedMidddleware, (input) => input.workspaceId)
    .handler(({ input }) =>
      integrationSmartSalesService.fetchCatalog(input.workspaceId, input),
    ),
  customerOrders: authorizedAPI
    .input(workspace.extend({ phone: z.string().min(1).max(40) }))
    .use(workspaceAuthorizedMidddleware, (input) => input.workspaceId)
    .handler(({ input }) =>
      integrationSmartSalesService.fetchCustomerOrdersFromSsm(
        input.workspaceId,
        input.phone,
      ),
    ),
}
