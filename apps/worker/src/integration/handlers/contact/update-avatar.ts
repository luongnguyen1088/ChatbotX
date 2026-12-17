import { contactInboxService, contactService } from "@chatbotx.io/business"
import type { IntegrationJobUpdateContactAvatar } from "@chatbotx.io/worker-config"
import { logger } from "../../../lib/logger"
import {
  allIntegrations,
  resolveIntegrationContextFromContactInbox,
} from "../../../services/integrations"

/**
 * Mirror a contact's channel avatar URL to our object storage and persist the
 * resulting storage path on the Contact row.
 *
 * Dispatched per-contact after Coexist historical sync creates contacts from
 * `/me/conversations` participants (which carry only `id` + `name`, no
 * `profile_pic`). Idempotent: fills only missing fields so a re-run never
 * overwrites populated profile fields. Missing names are also backfilled.
 */
export const updateContactAvatar = async (
  data: IntegrationJobUpdateContactAvatar["data"],
): Promise<void> => {
  const { workspaceId, contactInboxId, sourceId } = data

  const contactInbox = await contactInboxService.findByUncached({
    where: { id: contactInboxId },
  })
  if (!contactInbox) {
    logger.warn({ contactInboxId }, "[update-avatar] ContactInbox not found")
    return
  }

  const contact = await contactService.findProfile({
    id: contactInbox.contactId,
    workspaceId,
  })
  if (!contact) {
    logger.warn(
      { contactId: contactInbox.contactId },
      "[update-avatar] Contact not found",
    )
    return
  }
  if (contact.avatar && (contact.firstName || contact.lastName)) {
    return
  }

  const integration = allIntegrations[contactInbox.channel]
  if (!integration) {
    return
  }

  try {
    const { ctx } = await resolveIntegrationContextFromContactInbox({
      workspaceId,
      contactInbox,
    })
    const profile = await integration.runChannelHandler(
      "contact",
      "getProfile",
      { ctx, data: { sourceId } },
    )
    const patch = {
      ...(!contact.avatar && profile?.avatar ? { avatar: profile.avatar } : {}),
      ...(!contact.firstName && profile?.firstName
        ? { firstName: profile.firstName }
        : {}),
      ...(!contact.lastName && profile?.lastName
        ? { lastName: profile.lastName }
        : {}),
    }
    if (Object.keys(patch).length) {
      await contactService.backfillProfile({
        id: contact.id,
        workspaceId,
        profile: patch,
      })
    }
  } catch (error) {
    logger.warn(
      { err: error, contactInboxId, sourceId, channel: contactInbox.channel },
      "[update-avatar] Profile backfill failed",
    )
    return
  }
}
