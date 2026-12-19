"use client"
import { useRouter, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { useEffect, useRef } from "react"
import { toast } from "sonner"
import { updateContactTagAction } from "@/features/contacts/actions/update-contact-tag.action"
import { useTagStore } from "@/features/tags/provider/tag-store-context"
import { useChatStore } from "../store/chat-store-provider"

const tagShortcutPattern = /^[1-9]$/

export function useInboxShortcuts(workspaceId: string) {
  const state = useChatStore((store) => store)
  const tags = useTagStore((store) => store.tags)
  const router = useRouter()
  const params = useSearchParams()
  const t = useTranslations("inboxUpgrade")
  const lock = useRef(false)
  useEffect(() => {
    async function onKeyDown(event: KeyboardEvent) {
      if (event.isComposing || event.key === "Process" || event.repeat) {
        return
      }
      const key = event.key.toLowerCase()
      if ((event.ctrlKey || event.metaKey) && key === "k") {
        event.preventDefault()
        document
          .querySelector<HTMLInputElement>('[data-inbox-search="true"]')
          ?.focus()
        return
      }
      if (!event.altKey || event.ctrlKey || event.metaKey) {
        return
      }
      if (key === "o") {
        event.preventDefault()
        state.setRightPanelOpen(true)
        state.setRightPanelTab("create")
      } else if (key === "]") {
        event.preventDefault()
        state.toggleRightPanel()
      } else if (key === "arrowdown" || key === "arrowup") {
        event.preventDefault()
        const index = state.conversations.findIndex(
          (item) => item.id === state.activeConversationId,
        )
        const next = state.conversations[index + (key === "arrowdown" ? 1 : -1)]
        if (next) {
          const query = new URLSearchParams(params.toString())
          query.set("conversationId", next.id)
          router.replace(`?${query.toString()}`)
          state.setActiveConversationId(next.id)
        }
      } else if (tagShortcutPattern.test(key)) {
        const tag = [...tags].sort((a, b) => a.name.localeCompare(b.name))[
          Number(key) - 1
        ]
        const contact = state.conversations.find(
          (item) => item.id === state.activeConversationId,
        )?.contact
        if (!(tag && contact) || lock.current) {
          return
        }
        event.preventDefault()
        lock.current = true
        const previous = contact.tags ?? []
        const next = previous.some((item) => item.id === tag.id)
          ? previous.filter((item) => item.id !== tag.id)
          : [...previous, tag]
        state.updateContact(contact.id, { tags: next })
        try {
          const result = await updateContactTagAction.bind(
            null,
            workspaceId,
          )({ contactId: contact.id, tags: next.map((item) => item.name) })
          if (!result?.data || result.serverError || result.validationErrors) {
            throw new Error("Unable to update contact")
          }
          state.updateContact(contact.id, { tags: result.data })
        } catch {
          state.updateContact(contact.id, { tags: previous })
          toast.error(t("tagError"))
        } finally {
          lock.current = false
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [state, tags, router, params, workspaceId, t])
}
