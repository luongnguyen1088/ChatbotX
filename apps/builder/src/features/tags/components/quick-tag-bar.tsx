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
      className="flex shrink-0 items-center gap-1 overflow-x-auto border-slate-200/80 border-t bg-white px-3 py-1.5 dark:border-zinc-800 dark:bg-zinc-900"
    >
      {[...tags]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((tag, index) => {
          const active = selected.some((item) => item.id === tag.id)
          return (
            <button
              aria-pressed={active}
              className="h-6 max-w-32 shrink-0 truncate rounded-full border border-transparent px-2 text-xs disabled:opacity-60 aria-pressed:border-current aria-pressed:font-semibold aria-pressed:ring-1 aria-pressed:ring-current"
              disabled={pending}
              key={tag.id}
              onClick={() => toggle(tag)}
              style={getTagColor(tag.name, tag.color)}
              type="button"
            >
              {active && <span aria-hidden="true">✓ </span>}
              {tag.name}
              {index < 9 && (
                <kbd className="ml-1 text-[10px] opacity-70">{index + 1}</kbd>
              )}
            </button>
          )
        })}
      <CreateTagDialog
        compact
        folderId={null}
        onCreated={() => {
          refreshTags()
        }}
        workspaceId={workspaceId}
      />
    </fieldset>
  )
}
