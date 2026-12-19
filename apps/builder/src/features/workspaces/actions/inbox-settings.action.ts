"use server"

import {
  getWorkspaceInboxSettings,
  updateWorkspaceInboxSettings,
  workspaceInboxSettingsSchema,
} from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { workspaceActionClient } from "@/lib/safe-action"

export const getInboxSettingsAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .action(({ bindArgsParsedInputs: [workspaceId] }) =>
    getWorkspaceInboxSettings(workspaceId),
  )

export const updateInboxSettingsAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString()])
  .inputSchema(workspaceInboxSettingsSchema)
  .action(({ bindArgsParsedInputs: [workspaceId], parsedInput }) =>
    updateWorkspaceInboxSettings(workspaceId, parsedInput),
  )
