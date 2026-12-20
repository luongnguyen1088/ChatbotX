"use client"
import type {
  listQuickBroadcasts,
  previewQuickBroadcastAudience,
} from "@chatbotx.io/business"
import { Badge } from "@chatbotx.io/ui/components/ui/badge"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@chatbotx.io/ui/components/ui/dialog"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { Textarea } from "@chatbotx.io/ui/components/ui/textarea"
import Image from "next/image"
import { useTranslations } from "next-intl"
import { useEffect, useRef, useState } from "react"
import type { Choice } from "@/features/tag-followups/components/followup-rule-dialog"
import { MediaPicker } from "@/features/tag-followups/components/media-picker"
import { listQuickBroadcastsAction } from "../actions/list-quick-broadcasts.action"
import { previewQuickBroadcastAction } from "../actions/preview-quick-broadcast.action"
import { sendQuickBroadcastAction } from "../actions/send-quick-broadcast.action"

const CONTACT_NAME_PATTERN = /\{\{contact\.name\}\}/g
export type QuickBroadcastClientProps = {
  workspaceId: string
  tags: Choice[]
  inboxes: Choice[]
  broadcasts: Awaited<ReturnType<typeof listQuickBroadcasts>>
}
export function QuickBroadcastClient({
  workspaceId,
  tags,
  inboxes,
  broadcasts,
}: QuickBroadcastClientProps) {
  const t = useTranslations("quickBroadcast")
  const [form, setForm] = useState({
    name: "",
    messageText: "",
    inboxIds: [] as string[],
    includeTagIds: [] as string[],
    excludeTagIds: [] as string[],
    imageUrls: [] as string[],
  })
  const [preview, setPreview] = useState<Awaited<
    ReturnType<typeof previewQuickBroadcastAudience>
  > | null>(null)
  const [previewBusy, setPreviewBusy] = useState(true)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [history, setHistory] = useState(broadcasts)
  const [sent, setSent] = useState(false)
  const request = useRef(0)
  const { inboxIds, includeTagIds, excludeTagIds } = form
  useEffect(() => {
    let active = true
    const version = ++request.current
    setPreviewBusy(true)
    setPreview(null)
    setConfirm(false)
    const timer = setTimeout(async () => {
      try {
        const result = await previewQuickBroadcastAction.bind(
          null,
          workspaceId,
        )({ inboxIds, includeTagIds, excludeTagIds })
        if (active && version === request.current) {
          if (result?.data) {
            setPreview(result.data)
            setError(false)
          } else {
            setError(true)
          }
        }
      } catch {
        if (active) {
          setError(true)
        }
      } finally {
        if (active && version === request.current) {
          setPreviewBusy(false)
        }
      }
    }, 400)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [workspaceId, inboxIds, includeTagIds, excludeTagIds])
  const refresh = async () => {
    try {
      const result = await listQuickBroadcastsAction.bind(null, workspaceId)()
      if (result?.data) {
        setHistory(result.data)
      } else {
        setError(true)
      }
    } catch {
      setError(true)
    }
  }
  const send = async () => {
    if (!preview || previewBusy || busy) {
      return
    }
    setBusy(true)
    setError(false)
    try {
      const result = await sendQuickBroadcastAction.bind(
        null,
        workspaceId,
      )(form)
      if (result?.data) {
        setConfirm(false)
        setSent(true)
        await refresh()
      } else {
        setError(true)
      }
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  const select = (
    key: "inboxIds" | "includeTagIds" | "excludeTagIds",
    id: string,
    checked: boolean,
  ) => {
    setSent(false)
    setForm({
      ...form,
      [key]: checked
        ? [...form[key], id]
        : form[key].filter((item) => item !== id),
    })
  }
  const valid =
    form.name.trim().length > 0 &&
    form.messageText.trim().length > 0 &&
    Boolean(preview?.totalCount) &&
    !previewBusy &&
    !busy &&
    !sent
  return (
    <main className="space-y-6 bg-slate-50 p-4 md:p-6">
      <h1 className="font-semibold text-2xl">{t("title")}</h1>
      {error && <p role="alert">{t("error")}</p>}
      {sent && <p role="status">{t("success")}</p>}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="space-y-4 rounded border bg-white p-5">
          <label className="block" htmlFor="quick-broadcast-name">
            {t("name")}
            <Input
              id="quick-broadcast-name"
              maxLength={120}
              onChange={(event) => {
                setSent(false)
                setForm({ ...form, name: event.target.value })
              }}
              value={form.name}
            />
          </label>
          <fieldset>
            <legend>{t("inboxes")}</legend>
            <div className="my-2 flex gap-2">
              <Button
                onClick={() => {
                  setSent(false)
                  setForm({ ...form, inboxIds: inboxes.map((item) => item.id) })
                }}
                size="sm"
                variant="outline"
              >
                {t("selectAll")}
              </Button>
              <Button
                onClick={() => {
                  setSent(false)
                  setForm({ ...form, inboxIds: [] })
                }}
                size="sm"
                variant="outline"
              >
                {t("clear")}
              </Button>
            </div>
            <p className="text-muted-foreground text-sm">{t("allPermitted")}</p>
            {inboxes.map((inbox) => (
              <label className="mr-3 inline-flex gap-2" key={inbox.id}>
                <input
                  checked={form.inboxIds.includes(inbox.id)}
                  onChange={(event) =>
                    select("inboxIds", inbox.id, event.target.checked)
                  }
                  type="checkbox"
                />
                {inbox.name}
              </label>
            ))}
          </fieldset>
          {(["includeTagIds", "excludeTagIds"] as const).map((key) => (
            <fieldset key={key}>
              <legend>{t(key)}</legend>
              {key === "excludeTagIds" && (
                <p className="text-muted-foreground text-sm">
                  {t("excludeHint")}
                </p>
              )}
              {tags.map((tag) => (
                <label
                  className="mr-3 inline-flex gap-2 rounded border p-2"
                  key={tag.id}
                >
                  <input
                    checked={form[key].includes(tag.id)}
                    onChange={(event) =>
                      select(key, tag.id, event.target.checked)
                    }
                    type="checkbox"
                  />
                  {tag.name}
                </label>
              ))}
            </fieldset>
          ))}
          <label className="block" htmlFor="quick-broadcast-message">
            {t("message")}
            <Textarea
              id="quick-broadcast-message"
              maxLength={2000}
              onChange={(event) => {
                setSent(false)
                setForm({ ...form, messageText: event.target.value })
              }}
              rows={6}
              value={form.messageText}
            />
          </label>
          <div className="flex items-center justify-between">
            <Button
              onClick={() => {
                setSent(false)
                setForm({
                  ...form,
                  messageText: `${form.messageText}{{contact.name}}`.slice(
                    0,
                    2000,
                  ),
                })
              }}
              size="sm"
              variant="outline"
            >
              {t("insertName")}
            </Button>
            <span>{t("characters", { count: form.messageText.length })}</span>
          </div>
          <MediaPicker
            max={4}
            onChange={(imageUrls) => {
              setSent(false)
              setForm({ ...form, imageUrls })
            }}
            value={form.imageUrls}
            workspaceId={workspaceId}
          />
        </section>
        <aside className="space-y-4 rounded border bg-white p-5 lg:sticky lg:top-4">
          <h2 className="font-medium">{t("preview")}</h2>
          <Badge className="bg-[#059669]">{t("safeWindow")}</Badge>
          <div aria-live="polite">
            <p className="font-semibold text-4xl">
              {previewBusy ? t("loading") : (preview?.totalCount ?? 0)}
            </p>
            <p className="text-muted-foreground text-sm">{t("eligible")}</p>
          </div>
          {preview?.inboxBreakdown.map((item) => (
            <p className="flex justify-between" key={item.inboxId}>
              <span>{item.inboxName}</span>
              <span>{item.count}</span>
            </p>
          ))}
          <p className="text-muted-foreground text-sm">
            {preview?.sampleContacts
              .slice(0, 5)
              .map((contact) => contact.name)
              .join(", ")}
          </p>
          <h3>{t("messagePreview")}</h3>
          <div className="whitespace-pre-wrap rounded-2xl bg-blue-600 p-4 text-white">
            {form.messageText.replace(
              CONTACT_NAME_PATTERN,
              preview?.sampleContacts[0]?.name ?? t("sampleName"),
            )}
            <div className="flex flex-wrap gap-2">
              {form.imageUrls.map((url) => (
                <Image
                  alt={t("image")}
                  className="h-20 w-20 rounded object-cover"
                  height={96}
                  key={url}
                  src={url}
                  unoptimized
                  width={96}
                />
              ))}
            </div>
          </div>
          <Button
            className="w-full bg-blue-600 hover:bg-blue-700"
            disabled={!valid}
            onClick={() => setConfirm(true)}
          >
            {t("send")}
          </Button>
        </aside>
      </div>
      <section className="overflow-x-auto rounded border bg-white p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2>{t("history")}</h2>
          <Button onClick={refresh} variant="outline">
            {t("refresh")}
          </Button>
        </div>
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              {["name", "statusLabel", "progress", "failed", "createdAt"].map(
                (key) => (
                  <th className="p-2" key={key}>
                    {t(key)}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {history.map((item) => (
              <tr className="border-t" key={item.id}>
                <td className="p-2">{item.name}</td>
                <td className="p-2">
                  <Badge variant="outline">{t(`status.${item.status}`)}</Badge>
                </td>
                <td className="p-2">
                  <progress
                    aria-label={t("progress")}
                    max={Math.max(item.totalRecipients, 1)}
                    value={item.sentCount}
                  />
                  <p>
                    {item.sentCount} / {item.totalRecipients}
                  </p>
                </td>
                <td className="p-2">{item.failedCount}</td>
                <td className="p-2">
                  {new Date(item.createdAt).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {history.length === 0 && <p>{t("empty")}</p>}
      </section>
      <Dialog
        onOpenChange={(open) => {
          if (!busy) {
            setConfirm(open)
          }
        }}
        open={confirm}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("confirmTitle")}</DialogTitle>
            <DialogDescription>
              {t("confirmDescription", { count: preview?.totalCount ?? 0 })}
            </DialogDescription>
          </DialogHeader>
          <Button disabled={!valid} onClick={send}>
            {t("confirmSend")}
          </Button>
        </DialogContent>
      </Dialog>
    </main>
  )
}
