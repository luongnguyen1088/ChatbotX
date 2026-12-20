"use client"

import type { ChannelType } from "@chatbotx.io/database/partials"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@chatbotx.io/ui/components/ui/alert-dialog"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Form } from "@chatbotx.io/ui/components/ui/form"
import { Textarea } from "@chatbotx.io/ui/components/ui/textarea"
import { createId } from "@chatbotx.io/utils"
import { zodResolver } from "@hookform/resolvers/zod"
import { useHookFormAction } from "@next-safe-action/adapter-react-hook-form/hooks"
import {
  LockIcon,
  PaperclipIcon,
  ReplyIcon,
  SendHorizonalIcon,
  XIcon,
} from "lucide-react"
import Image from "next/image"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { Controller, useWatch } from "react-hook-form"
import { toast } from "sonner"
import { disableBotAction } from "@/features/conversations/actions/disable-bot.action"
import { useAssignmentCollision } from "@/features/conversations/assignment-collision"
import {
  BOT_DISABLE_DURATION_MS,
  isConversationActive,
} from "@/features/conversations/utils/bot-state"
import { InboxIcon } from "@/features/inboxes/components/inbox-icon"
import { useInboxOptionsByChannel } from "@/features/inboxes/provider/inbox-hook"
import { MediaLibraryPopover } from "@/features/media-library/media-library-popover"
import { QuickRepliesPopover } from "@/features/saved-replies/quick-replies-popover"
import { authClient } from "@/lib/auth/auth-client"
import { useChatStore } from "../../chat/store/chat-store-provider"
import { createMessageAction } from "../actions/create-message.action"
import { createMessageRequest } from "../schema/mutation"
import { FileUploadPreview } from "./file-upload"
import { InputMenu } from "./input-menu"
import { ProductQuickSend } from "./product-quick-send"
import { SmartReplyPopover } from "./smart-reply-popover"

const CHANNEL_WINDOW_SECONDS: Record<ChannelType, number> = {
  omnichannel: 0,
  webchat: 0,
  messenger: 24 * 60 * 60,
  whatsapp: 24 * 60 * 60,
  zalo: 0,
  smtp: 0,
  telegram: 0,
  instagram: 24 * 60 * 60,
  tiktok: 0,
}

const MESSENGER_HUMAN_AGENT_WINDOW_SECONDS = 7 * 24 * 60 * 60

export const MessageInput = () => {
  const [dragging, setDragging] = useState(false)
  const [savedReplyOpenRequest, setSavedReplyOpenRequest] = useState(0)
  const t = useTranslations()
  const session = authClient.useSession()
  const inboxOptions = useInboxOptionsByChannel()

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileUploadRef = useRef<HTMLInputElement>(null)

  const {
    composerMode,
    setComposerMode,
    appendMessage,
    activeConversationId,
    conversations,
    updateConversation,
    replyToMessage,
    setReplyToMessage,
    messages,
  } = useChatStore((state) => state)

  const lastContactComment = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i]
      if (
        m.messageType === "incoming" &&
        m.type === "comment" &&
        m.deletedAt == null &&
        m.id
      ) {
        return m
      }
    }
    return null
  }, [messages])

  // Memoize active conversation to prevent unnecessary re-renders
  const conversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [conversations, activeConversationId],
  )

  const collision = useAssignmentCollision(
    conversation,
    session.data?.user.id,
    "send",
  )

  const { execute: disableBot } = useAction(
    disableBotAction.bind(null, conversation?.workspaceId ?? ""),
    {
      onSuccess: () => {
        if (conversation) {
          updateConversation(conversation.id, {
            botEnabled: false,
            botResumeAt: new Date(Date.now() + BOT_DISABLE_DURATION_MS),
          })
        }
      },
      onError: ({ error }) => {
        if (error.serverError) {
          toast.error(error.serverError)
        }
      },
    },
  )

  const { form, handleSubmitWithAction, resetFormAndAction } =
    useHookFormAction(
      createMessageAction.bind(
        null,
        conversation?.workspaceId ?? "",
        conversation?.id ?? "",
      ),
      zodResolver(createMessageRequest),
      {
        actionProps: {
          onExecute: ({ input }: { input: unknown }) => {
            // try to push raw message to store
            if (
              typeof input === "object" &&
              input !== null &&
              "text" in input &&
              input.text
            ) {
              const typedInput = input as {
                text: string
                clientId: string
                isInternalNote?: boolean
              }
              appendMessage({
                text: typedInput.text,
                id: createId(),
                createdAt: new Date(),
                updatedAt: new Date(),
                workspaceId: conversation?.workspaceId ?? "",
                sourceId: null,
                contactInboxId: "",
                conversationId: conversation?.id ?? "",
                contentAttributes: typedInput.isInternalNote
                  ? {
                      internalNote: true,
                      authorName: session.data?.user.name ?? "",
                    }
                  : null,
                messageType: typedInput.isInternalNote
                  ? "activity"
                  : "outgoing",
                contentType: "text",
                senderType: "user",
                senderId: session?.data?.user.id ?? null,
                clientId: typedInput.clientId,
                deletedAt: null,
                type: "message",
                parentId: null,
                attributes: null,
              })
            }

            form.reset()
            textareaRef.current?.focus()
          },
          onError: () => toast.error(t("inboxPass2.error")),
          onSuccess: ({ data }) => {
            if (composerMode === "internal_note") {
              toast.success(t("inboxPass2.noteSaved"))
            }
            if (conversation && data?.assignment) {
              updateConversation(conversation.id, data.assignment)
            }
            if (
              composerMode === "reply" &&
              conversation &&
              isConversationActive(conversation)
            ) {
              disableBot({ ids: [conversation.id] })
            }
            setReplyToMessage(null)
            textareaRef.current?.focus()
            resetFormAndAction()
            form.setValue("clientId", createId())
          },
        },
        formProps: {
          defaultValues: {
            text: "",
            files: [],
            clientId: createId(),
            replyToMessageId: undefined,
            replyToMessageCreatedAt: undefined,
          },
        },
        errorMapProps: {},
      },
    )

  // biome-ignore lint/correctness/useExhaustiveDependencies: Clear the draft and queued images when the selected conversation changes.
  useEffect(() => {
    form.reset({
      text: "",
      files: [],
      externalAttachments: [],
      clientId: createId(),
    })
  }, [form, activeConversationId])
  useEffect(() => {
    if (composerMode === "internal_note") {
      textareaRef.current?.focus()
      form.unregister("files")
      form.unregister("externalAttachments")
    }
    form.setValue("isInternalNote", composerMode === "internal_note", {
      shouldValidate: true,
    })
  }, [form, composerMode])

  // Sync replyToMessage store state → form field and focus input
  useEffect(() => {
    form.setValue("replyToMessageId", replyToMessage?.id ?? undefined)
    form.setValue(
      "replyToMessageCreatedAt",
      replyToMessage?.createdAt ?? undefined,
    )
    if (replyToMessage) {
      textareaRef.current?.focus()
    }
  }, [form, replyToMessage])

  // Memoize emoji selection handler
  const setContent = useCallback(
    (value: string, insert = false) => {
      const element = textareaRef.current
      if (!element) {
        return
      }

      if (!insert) {
        form.setValue("text", value, {
          shouldValidate: true,
        })
        return
      }

      const text = element.value
      const before = text.slice(0, element.selectionStart)
      const after = text.slice(element.selectionStart)

      form.setValue("text", `${before}${value}${after}`, {
        shouldValidate: true,
      })
    },
    [form],
  )

  // Memoize attachment click handler
  const onClickAttachment = useCallback(() => {
    if (fileUploadRef.current) {
      // biome-ignore lint/suspicious/noExplicitAny: wip
      ;(fileUploadRef.current as any).openFileDialog() // Trigger the file dialog
    }
  }, [])

  const sendMessage = useCallback(() => {
    form.setValue("isInternalNote", composerMode === "internal_note")
    if (composerMode === "internal_note") {
      form.unregister("files")
      form.unregister("externalAttachments")
      form.setValue("replyToMessageId", undefined)
      form.setValue("replyToMessageCreatedAt", undefined)
      handleSubmitWithAction()
      return
    }
    if (!replyToMessage && lastContactComment) {
      form.setValue("replyToMessageId", lastContactComment.id)
      form.setValue(
        "replyToMessageCreatedAt",
        lastContactComment.createdAt ?? undefined,
      )
    }
    collision.guard(() => {
      handleSubmitWithAction()
    })
  }, [
    composerMode,
    replyToMessage,
    lastContactComment,
    form,
    handleSubmitWithAction,
    collision,
  ])

  // Memoize keyboard handler
  const onKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.nativeEvent.isComposing || e.key === "Process") {
        return
      }
      if (e.key === "Enter" && e.shiftKey === false) {
        e.preventDefault()
        sendMessage()
      }
    },
    [sendMessage],
  )

  const isInstagramPostComment =
    conversation?.contactInboxes[0]?.channel === "instagram" &&
    conversation?.sourceId != null

  const [isHumanAgentUnlocked, setIsHumanAgentUnlocked] = useState(false)

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset unlock state when conversation changes
  useEffect(() => {
    setIsHumanAgentUnlocked(false)
  }, [activeConversationId])

  const channel = conversation?.contactInboxes[0]?.channel

  // Parse lastIncomingMessageAt into a numeric timestamp once. Using a scalar
  // as a memo dependency is more stable than the whole contactInboxes array.
  // Returns null if the field is absent or not a valid date (NaN guard).
  const lastIncomingTs = useMemo(() => {
    const raw = conversation?.contactInboxes[0]?.lastIncomingMessageAt
    if (!raw) {
      return null
    }
    const ts = new Date(raw).getTime()
    return Number.isFinite(ts) ? ts : null
  }, [conversation?.contactInboxes])

  // clockTick is a counter that exists solely to invalidate the window-expiry
  // memos below. Because Date.now() is called inside useMemo and captured at
  // render time, the memos would never detect expiry on their own. We schedule
  // a single setTimeout to fire at the next window boundary; when it fires,
  // clockTick increments, causing the memos to recompute with the current time.
  const [clockTick, setClockTick] = useState(0)

  // biome-ignore lint/correctness/useExhaustiveDependencies: clockTick is the invalidation trigger
  useEffect(() => {
    if (!(lastIncomingTs && channel)) {
      return
    }
    // Collect all upcoming window boundaries for this channel/contact pair.
    const windowSeconds = CHANNEL_WINDOW_SECONDS[channel as ChannelType]
    const deadlines: number[] = []
    if (windowSeconds) {
      deadlines.push(lastIncomingTs + windowSeconds * 1000)
    }
    if (
      channel === "messenger" ||
      (channel === "instagram" && !isInstagramPostComment)
    ) {
      deadlines.push(
        lastIncomingTs + MESSENGER_HUMAN_AGENT_WINDOW_SECONDS * 1000,
      )
    }
    // Schedule a timeout for the nearest future boundary. When it fires,
    // clockTick increments and the effect re-runs to schedule the next one.
    const next = deadlines.filter((d) => d > Date.now()).sort()[0]
    if (!next) {
      return
    }
    const timeout = setTimeout(
      () => setClockTick((t) => t + 1),
      next - Date.now(),
    )
    return () => clearTimeout(timeout)
  }, [lastIncomingTs, channel, isInstagramPostComment, clockTick])

  // biome-ignore lint/correctness/useExhaustiveDependencies: clockTick forces recompute at window boundary
  const isWindowExpired = useMemo(() => {
    if (!(lastIncomingTs && channel)) {
      return false
    }
    const windowSeconds = CHANNEL_WINDOW_SECONDS[channel as ChannelType]
    if (!windowSeconds) {
      return false
    }
    return Date.now() - lastIncomingTs > windowSeconds * 1000
  }, [channel, lastIncomingTs, clockTick])

  const isMessengerWindowClosed = useMemo(
    () =>
      (channel === "messenger" ||
        (channel === "instagram" && !isInstagramPostComment)) &&
      isWindowExpired,
    [channel, isInstagramPostComment, isWindowExpired],
  )

  // biome-ignore lint/correctness/useExhaustiveDependencies: clockTick forces recompute at window boundary
  const isMessengerHumanAgentWindowExpired = useMemo(() => {
    const isMetaDm =
      channel === "messenger" ||
      (channel === "instagram" && !isInstagramPostComment)
    if (!(isMetaDm && lastIncomingTs)) {
      return false
    }
    return (
      Date.now() - lastIncomingTs > MESSENGER_HUMAN_AGENT_WINDOW_SECONDS * 1000
    )
  }, [channel, lastIncomingTs, isInstagramPostComment, clockTick])

  const isWhatsappWindowClosed = useMemo(
    () => channel === "whatsapp" && isWindowExpired,
    [channel, isWindowExpired],
  )

  // Check if files are attached
  const files = useWatch({
    control: form.control,
    name: "files",
  })
  const hasFiles = Array.isArray(files) && files.length > 0
  const previewFiles = useRef(files)
  useEffect(() => {
    for (const file of previewFiles.current ?? []) {
      if (
        !files?.includes(file) &&
        "preview" in file &&
        typeof file.preview === "string"
      ) {
        URL.revokeObjectURL(file.preview)
      }
    }
    previewFiles.current = files
  }, [files])
  useEffect(
    () => () => {
      for (const file of previewFiles.current ?? []) {
        if ("preview" in file && typeof file.preview === "string") {
          URL.revokeObjectURL(file.preview)
        }
      }
    },
    [],
  )

  function appendImages(images: File[]) {
    const valid = images.filter(
      (file) => file.type.startsWith("image/") && file.size <= 5_000_000,
    )
    if (valid.length !== images.length) {
      toast.error(t("inboxUpgrade.imageTooLarge"))
    }
    if (!valid.length) {
      return
    }
    const added = Math.min(
      valid.length,
      Math.max(0, 10 - (form.getValues("files") ?? []).length),
    )
    if (added > 0) {
      toast.success(t("inboxWave3a.imagesAdded", { count: added }))
    } else {
      toast.error(t("inboxWave3a.fileLimit"))
    }
    form.setValue(
      "files",
      [
        ...(form.getValues("files") ?? []),
        ...valid
          .slice(0, Math.max(0, 10 - (form.getValues("files") ?? []).length))
          .map((file) =>
            Object.assign(file, { preview: URL.createObjectURL(file) }),
          ),
      ],
      { shouldValidate: true },
    )
  }

  // Early return if no active conversation
  if (!activeConversationId) {
    return null
  }

  const composerTabs = (
    <div className="flex gap-1 border-slate-200/80 border-b px-2 pb-2">
      {(["reply", "internal_note"] as const).map((mode) => (
        <Button
          aria-pressed={composerMode === mode}
          key={mode}
          onClick={() => {
            setComposerMode(mode)
            textareaRef.current?.focus()
          }}
          size="sm"
          type="button"
          variant={composerMode === mode ? "secondary" : "ghost"}
        >
          {t(mode === "reply" ? "inboxPass2.reply" : "inboxPass2.internalNote")}
        </Button>
      ))}
    </div>
  )

  if (composerMode === "reply" && isMessengerHumanAgentWindowExpired) {
    return (
      <div className="m-2 shrink-0 rounded-xl border bg-white pt-2 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 dark:bg-zinc-900">
        {composerTabs}
        <div className="flex flex-col items-center justify-center gap-3 px-4 py-6 text-center">
          <p className="text-muted-foreground text-sm">
            {t("messages.humanAgentWindowExpired")}
          </p>
        </div>
      </div>
    )
  }

  if (
    composerMode === "reply" &&
    isMessengerWindowClosed &&
    !isHumanAgentUnlocked
  ) {
    return (
      <div className="m-2 shrink-0 rounded-xl border bg-white pt-2 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 dark:bg-zinc-900">
        {composerTabs}
        <div className="flex flex-col items-center justify-center gap-3 px-4 py-6 text-center">
          <p className="text-muted-foreground text-sm">
            {t("messages.messagingWindowClosed")}
          </p>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button size="sm" variant="outline">
                {t("messages.sendHumanAgentTag")}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("messages.warning")}</AlertDialogTitle>
                <AlertDialogDescription>
                  {t("messages.humanAgentWarningDescription")}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t("actions.cancel")}</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => setIsHumanAgentUnlocked(true)}
                >
                  {t("actions.continue")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    )
  }

  if (composerMode === "reply" && isWhatsappWindowClosed) {
    return (
      <div className="m-2 shrink-0 rounded-xl border bg-white pt-2 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 dark:bg-zinc-900">
        {composerTabs}
        <div className="flex flex-col items-center justify-center gap-3 px-4 py-6 text-center">
          <p className="text-muted-foreground text-sm">
            {t("messages.messagingWindowClosed")}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div
      className={`m-2 min-w-0 shrink-0 rounded-xl border bg-white pt-2 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 dark:bg-zinc-900 ${composerMode === "internal_note" ? "border-amber-300 bg-amber-50/50 dark:border-amber-800 dark:bg-amber-950/20" : "border-slate-200/80"}`}
    >
      {composerTabs}
      {composerMode === "internal_note" && (
        <p className="flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 p-2 text-amber-950 text-xs dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-100">
          <LockIcon className="size-3" />
          {t("inboxPass2.noteHint")}
        </p>
      )}
      {collision.banner}
      <Form {...form}>
        {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: The accessible composer form accepts file drops in addition to the file picker. */}
        <form
          aria-label={t("inboxUpgrade.messageForm")}
          className="relative flex w-full min-w-0 flex-col"
          onDragLeave={(event) => {
            if (
              !event.currentTarget.contains(event.relatedTarget as Node | null)
            ) {
              setDragging(false)
            }
            event.currentTarget.classList.remove("ring-2", "ring-blue-500")
          }}
          onDragOver={(event) => {
            if (composerMode === "reply" && !isInstagramPostComment) {
              event.preventDefault()
              setDragging(true)
              event.currentTarget.classList.add("ring-2", "ring-blue-500")
            }
          }}
          onDrop={(event) => {
            setDragging(false)
            event.preventDefault()
            event.currentTarget.classList.remove("ring-2", "ring-blue-500")
            if (composerMode === "reply" && !isInstagramPostComment) {
              appendImages(Array.from(event.dataTransfer.files))
            }
          }}
          onSubmit={(e) => {
            e.preventDefault()
            sendMessage()
          }}
        >
          {dragging && (
            <div
              className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-lg border-2 border-blue-500 border-dashed bg-blue-50/95 p-4 text-center text-blue-900 text-sm dark:bg-blue-950/95 dark:text-blue-100"
              role="status"
            >
              {t("inboxPass2.dropImages")}
            </div>
          )}
          {composerMode === "reply" && replyToMessage && (
            <div className="mx-2.5 mb-1 flex items-start gap-2 rounded-lg border-primary bg-muted px-3 py-2 text-sm">
              <ReplyIcon className="mt-0.5 size-3.5 shrink-0 text-primary" />
              <span className="flex-1 truncate text-muted-foreground">
                {replyToMessage.text || t("messages.facebookComment")}
              </span>
              <Button
                aria-label={t("inboxUpgrade.clearReply")}
                className="size-4 shrink-0 p-0"
                onClick={() => setReplyToMessage(null)}
                size="sm"
                type="button"
                variant="ghost"
              >
                <XIcon className="size-4" />
              </Button>
            </div>
          )}
          <div className="mb-1 w-full px-2.5 py-1">
            <Controller
              control={form.control}
              name="text"
              render={({ field }) => (
                <QuickRepliesPopover
                  inputValue={field.value ?? ""}
                  onQuickSend={(text, attachments) => {
                    if (
                      composerMode === "internal_note" ||
                      (isInstagramPostComment && attachments.length)
                    ) {
                      return
                    }
                    setContent(text)
                    form.setValue("externalAttachments", attachments, {
                      shouldValidate: true,
                    })
                    sendMessage()
                  }}
                  onSelect={(text, attachments) => {
                    if (isInstagramPostComment && attachments?.length) {
                      toast.error(t("inboxPass2.error"))
                      return
                    }
                    setContent(text)
                    form.setValue("externalAttachments", attachments ?? [], {
                      shouldValidate: true,
                    })
                  }}
                  openRequest={savedReplyOpenRequest}
                >
                  <Textarea
                    aria-label={t("inboxUpgrade.typeMessage")}
                    autoComplete="off"
                    className="h-16 resize-none border-0 px-1.5 py-1 shadow-none focus:ring-0 focus-visible:ring-0 dark:bg-neutral-900"
                    data-inbox-composer="true"
                    placeholder={t("inboxUpgrade.messagePlaceholder")}
                    {...field}
                    onKeyDown={onKeyDown}
                    onPaste={(event) => {
                      if (isInstagramPostComment || composerMode !== "reply") {
                        return
                      }
                      const fromItems = Array.from(
                        event.clipboardData.items ?? [],
                      )
                        .filter((item) => item.type.startsWith("image/"))
                        .flatMap((item) => {
                          const file = item.getAsFile()
                          return file ? [file] : []
                        })
                      const images = fromItems.length
                        ? fromItems
                        : Array.from(event.clipboardData.files ?? []).filter(
                            (file) => file.type.startsWith("image/"),
                          )
                      if (images.length && composerMode === "reply") {
                        event.preventDefault()
                        appendImages(images)
                      }
                    }}
                    ref={textareaRef}
                  />
                </QuickRepliesPopover>
              )}
            />
          </div>
          {!!form.watch("externalAttachments")?.length && (
            <div className="flex flex-wrap gap-1 px-3">
              {form.watch("externalAttachments")?.map((attachment, index) => (
                <Button
                  key={attachment.url}
                  onClick={() =>
                    form.setValue(
                      "externalAttachments",
                      form
                        .getValues("externalAttachments")
                        ?.filter((_, i) => i !== index),
                      { shouldValidate: true },
                    )
                  }
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  <Image
                    alt={attachment.name ?? t("inboxPass2.images")}
                    className="size-7 rounded object-cover"
                    height={28}
                    src={attachment.url}
                    unoptimized
                    width={28}
                  />
                  {t("inboxPass2.removeImage")} {index + 1}
                </Button>
              ))}
            </div>
          )}
          {composerMode === "reply" && !isInstagramPostComment && (
            <div className="px-2">
              <FileUploadPreview maxFiles={10} ref={fileUploadRef} />
            </div>
          )}
          <div className="flex w-full items-center pl-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-1 text-muted-foreground text-xs">
              <InboxIcon
                channel={
                  (conversation?.contactInboxes[0]?.channel ??
                    "webchat") as ChannelType
                }
                showLabel={false}
              />
              <span className="truncate">
                {t("inboxUpgrade.replyFrom", {
                  pageName:
                    inboxOptions.find(
                      (option) =>
                        option.value ===
                        conversation?.contactInboxes[0]?.inboxId,
                    )?.label ??
                    channel ??
                    "",
                })}
              </span>
              {conversation?.sourceId && (
                <span className="rounded bg-amber-100 px-1 text-amber-900">
                  {t("inboxUpgrade.comment")}
                </span>
              )}
            </div>

            <div className="message-toolbar flex min-w-0 flex-wrap items-center gap-1">
              <button
                aria-label={t("inboxUpgrade.savedReplyShortcut")}
                className="rounded px-2 py-1 text-muted-foreground text-xs"
                onClick={() => {
                  setSavedReplyOpenRequest((value) => value + 1)
                  textareaRef.current?.focus()
                }}
                title={t("inboxUpgrade.savedReplyShortcut")}
                type="button"
              >
                /
              </button>
              <SmartReplyPopover
                conversationId={activeConversationId}
                disabled={composerMode !== "reply"}
                key={`suggestions:${activeConversationId}`}
                onInsert={(text) => {
                  setContent(text)
                  textareaRef.current?.focus()
                }}
                workspaceId={conversation?.workspaceId ?? ""}
              />
              <MediaLibraryPopover
                disabled={composerMode !== "reply" || isInstagramPostComment}
                key={`media:${activeConversationId}`}
                onSendImages={(urls) => {
                  let sending: Promise<boolean> | undefined
                  collision.guard(() => {
                    sending = (async () => {
                      try {
                        const result = await createMessageAction.bind(
                          null,
                          conversation?.workspaceId ?? "",
                          activeConversationId,
                        )({ externalAttachments: urls.map((url) => ({ url })) })
                        if (!result?.data) {
                          throw new Error("Send failed")
                        }
                        if (conversation && result.data.assignment) {
                          updateConversation(
                            conversation.id,
                            result.data.assignment,
                          )
                        }
                        if (
                          conversation &&
                          isConversationActive(conversation)
                        ) {
                          disableBot({ ids: [conversation.id] })
                        }
                        return true
                      } catch {
                        toast.error(t("inboxWave3a.error"))
                        return false
                      }
                    })()
                  })
                  return sending ?? false
                }}
                workspaceId={conversation?.workspaceId ?? ""}
              />
              <ProductQuickSend
                disabled={
                  composerMode === "internal_note" || isInstagramPostComment
                }
                onSend={(text, imageUrl) => {
                  collision.guard(async () => {
                    const result = await createMessageAction.bind(
                      null,
                      conversation?.workspaceId ?? "",
                      activeConversationId,
                    )({
                      text,
                      ...(imageUrl
                        ? { externalAttachments: [{ url: imageUrl }] }
                        : {}),
                    })
                    if (
                      !result ||
                      result.serverError ||
                      result.validationErrors
                    ) {
                      toast.error(t("inboxPass2.error"))
                    }
                  })
                }}
                workspaceId={conversation?.workspaceId ?? ""}
              />
              {!hasFiles && (
                <InputMenu
                  onSavedReply={(text, attachments) => {
                    setContent(text)
                    if (composerMode === "reply" && !isInstagramPostComment) {
                      form.setValue("externalAttachments", attachments ?? [], {
                        shouldValidate: true,
                      })
                    }
                  }}
                  setContent={setContent}
                />
              )}
              {composerMode === "reply" && !isInstagramPostComment && (
                <Button
                  aria-label={t("inboxUpgrade.attachFile")}
                  className="px-2 py-1.5 [&_svg]:size-5"
                  onClick={onClickAttachment}
                  type="button"
                  variant="ghost"
                >
                  <PaperclipIcon aria-hidden="true" />
                </Button>
              )}
              <Button
                aria-label={t(
                  composerMode === "internal_note"
                    ? "inboxPass2.saveNote"
                    : "inboxUpgrade.sendMessage",
                )}
                className="m-1 bg-blue-600 px-3 py-1.5 text-white hover:bg-blue-700 [&_svg]:size-5"
                disabled={
                  !form.formState.isValid || form.formState.isSubmitting
                }
                title={t(
                  composerMode === "internal_note"
                    ? "inboxPass2.saveNote"
                    : "inboxUpgrade.sendMessage",
                )}
                type="submit"
                variant="default"
              >
                {composerMode === "internal_note" ? (
                  <>
                    <LockIcon className="size-4" />
                    <span className="text-xs">{t("inboxPass2.saveNote")}</span>
                  </>
                ) : (
                  <SendHorizonalIcon
                    aria-hidden="true"
                    height="32px"
                    width="32px"
                  />
                )}
              </Button>
            </div>
          </div>
        </form>
      </Form>
    </div>
  )
}
