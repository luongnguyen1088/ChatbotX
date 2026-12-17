"use client"
import { useTranslations } from "next-intl"
import { useRef, useState } from "react"
import { toast } from "sonner"
import { useChatStore } from "@/features/chat/store/chat-store-provider"
import { updateContactTagAction } from "@/features/contacts/actions/update-contact-tag.action"
import { CreateTagDialog } from "../create-tag-dialog"
import { useTagStore } from "../provider/tag-store-context"
import { getTagColor } from "../utils/tag-colors"

export function QuickTagBar({ workspaceId }: { workspaceId: string }) {
  const t = useTranslations("inboxUpgrade")
  const { conversations, activeConversationId, updateContact } = useChatStore(
    (state) => state,
  )
  const tags = useTagStore((state) => state.tags)
  const refreshTags = useTagStore((state) => state.getAllActiveTags)
  const contact = conversations.find(
    (conversation) => conversation.id === activeConversationId,
  )?.contact
  const lock = useRef(false)
  const [pending, setPending] = useState(false)
  if (!contact) {
    return null
  }
  const selected = contact.tags ?? []
  async function toggle(tag: (typeof tags)[number]) {
    if (!contact || lock.current) {
      return
    }
    lock.current = true
    setPending(true)
    const previous = contact.tags ?? []
    const next = previous.some((item) => item.id === tag.id)
      ? previous.filter((item) => item.id !== tag.id)
      : [...previous, tag]
    updateContact(contact.id, { tags: next })
    try {
      const result = await updateContactTagAction.bind(
        null,
        workspaceId,
      )({ contactId: contact.id, tags: next.map((item) => item.name) })
      if (!result?.data || result.serverError || result.validationErrors) {
        throw new Error(result?.serverError || t("tagError"))
      }
      updateContact(contact.id, { tags: result.data })
    } catch {
      updateContact(contact.id, { tags: previous })
      toast.error(t("tagError"))
    } finally {
      lock.current = false
      setPending(false)
    }
  }
  return (
    <fieldset
      aria-label={t("quickTags")}
      className="flex flex-wrap items-center gap-1 border-t bg-background px-3 py-2"
    >
      {[...tags]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((tag) => {
          const active = selected.some((item) => item.id === tag.id)
          return (
            <button
              aria-pressed={active}
              className="h-6 max-w-32 truncate rounded border border-transparent px-2 text-xs disabled:opacity-60 aria-pressed:border-current aria-pressed:font-semibold"
              disabled={pending}
              key={tag.id}
              onClick={() => toggle(tag)}
              style={getTagColor(tag.name, tag.color)}
              type="button"
            >
              {active && <span aria-hidden="true">✓ </span>}
              {tag.name}
            </button>
          )
        })}
      <CreateTagDialog
        folderId={null}
        onCreated={() => {
          refreshTags()
        }}
        workspaceId={workspaceId}
      />
    </fieldset>
  )
}
