"use server"

import { savedReplyService } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { workspaceActionClient } from "@/lib/safe-action"
import { createSavedReplyRequest } from "../schema/mutation"

export const createSavedReplyAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .inputSchema(createSavedReplyRequest)
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) =>
    savedReplyService.create(workspaceId, parsedInput),
  )
