"use server"

import { seedInboxStarterPresets } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { workspaceActionClient as workspaceAuthorizedActionClient } from "@/lib/safe-action"

export const seedInboxPresetsAction = workspaceAuthorizedActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .action(
    async ({ bindArgsParsedInputs: [workspaceId], ctx }) =>
      await seedInboxStarterPresets({ workspaceId, userId: ctx.user.id }),
  )
