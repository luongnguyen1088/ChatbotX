import {
  createInboxOrderSchema,
  inboxOrderService,
} from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
import { workspaceAuthorizedMidddleware } from "@/middlewares/auth"
import { authorizedAPI } from "@/orpc"

function publicOrder<T extends { syncPayload: unknown }>(order: T) {
  const { syncPayload: _payload, ...resource } = order
  return {
    ...resource,
    sellerName:
      (order.syncPayload as { sellerName?: string | null } | null)
        ?.sellerName ?? null,
  }
}
function publicSync<
  T extends Awaited<ReturnType<typeof inboxOrderService.retryOrderSync>>,
>(result: Promise<T>) {
  return result.then((value) => ({ ...value, order: publicOrder(value.order) }))
}
const workspace = z.object({ workspaceId: zodBigintAsString() })
const order = workspace.extend({ orderId: zodBigintAsString() })
export const inboxOrdersAPIs = {
  list: authorizedAPI
    .input(workspace.extend({ contactId: zodBigintAsString() }))
    .use(workspaceAuthorizedMidddleware, (i) => i.workspaceId)
    .handler(({ input }) =>
      inboxOrderService
        .listContactOrders(input.workspaceId, input.contactId)
        .then((rows) => rows.map(publicOrder)),
    ),
  create: authorizedAPI
    .input(
      workspace.extend({
        contactId: zodBigintAsString(),
        conversationId: zodBigintAsString().optional(),
        input: createInboxOrderSchema,
      }),
    )
    .use(workspaceAuthorizedMidddleware, (i) => i.workspaceId)
    .handler(({ input, context }) =>
      publicSync(
        inboxOrderService.createOrderFromInbox({
          ...input,
          userId: context.user.id,
          sellerName: context.user.name,
          sellerEmail: context.user.email,
        }),
      ),
    ),
  retry: authorizedAPI
    .input(order)
    .use(workspaceAuthorizedMidddleware, (i) => i.workspaceId)
    .handler(({ input }) =>
      publicSync(
        inboxOrderService.retryOrderSync(input.workspaceId, input.orderId),
      ),
    ),
  cancel: authorizedAPI
    .input(order.extend({ reason: z.string().max(2000).optional() }))
    .use(workspaceAuthorizedMidddleware, (i) => i.workspaceId)
    .handler(({ input }) =>
      inboxOrderService
        .cancelInboxOrder(input.workspaceId, input.orderId, input.reason)
        .then(publicOrder),
    ),
}
