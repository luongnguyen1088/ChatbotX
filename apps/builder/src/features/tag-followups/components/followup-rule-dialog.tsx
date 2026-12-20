"use client"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@chatbotx.io/ui/components/ui/dialog"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { Switch } from "@chatbotx.io/ui/components/ui/switch"
import { Textarea } from "@chatbotx.io/ui/components/ui/textarea"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { createFollowupRuleAction } from "../actions/create-followup-rule.action"
import { updateFollowupRuleAction } from "../actions/update-followup-rule.action"
import type { FollowupRuleInput } from "../schema"
import { MediaPicker } from "./media-picker"
export type Choice = { id: string; name: string }
export function FollowupRuleDialog({
  workspaceId,
  tags,
  inboxes,
  initial,
  onClose,
  onSaved,
  restricted = false,
}: {
  restricted?: boolean
  workspaceId: string
  tags: Choice[]
  inboxes: Choice[]
  initial: FollowupRuleInput & { id?: string }
  onClose: () => void
  onSaved: () => void
}) {
  const t = useTranslations("tagFollowups")
  const [form, setForm] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const save = async () => {
    setBusy(true)
    setError(false)
    try {
      const input = {
        ...form,
        inboxIds:
          restricted && !form.inboxIds?.length
            ? inboxes.map((inbox) => inbox.id)
            : form.inboxIds,
      }
      const result = form.id
        ? await updateFollowupRuleAction.bind(
            null,
            workspaceId,
          )({ ...input, id: form.id })
        : await createFollowupRuleAction.bind(null, workspaceId)(input)
      if (result?.data) {
        onSaved()
        onClose()
      } else {
        setError(true)
      }
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      onOpenChange={(open) => {
        if (!(open || busy)) {
          onClose()
        }
      }}
      open
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t(form.id ? "edit" : "create")}</DialogTitle>
          <DialogDescription>{t("safeWindow")}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            save()
          }}
        >
          <label className="block" htmlFor="tag-followups-name">
            {t("name")}
            <Input
              id="tag-followups-name"
              maxLength={120}
              onChange={(event) =>
                setForm({ ...form, name: event.target.value })
              }
              required
              value={form.name}
            />
          </label>
          <label className="block">
            {t("tag")}
            <select
              className="block w-full rounded border p-2"
              onChange={(event) =>
                setForm({ ...form, tagId: event.target.value })
              }
              required
              value={form.tagId}
            >
              <option value="">{t("chooseTag")}</option>
              {tags.map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {tag.name}
                </option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend>{t("inboxes")}</legend>
            <p className="text-muted-foreground text-sm">{t("allPermitted")}</p>
            {inboxes.map((inbox) => (
              <label className="mr-4 inline-flex gap-2" key={inbox.id}>
                <input
                  checked={form.inboxIds?.includes(inbox.id) ?? false}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      inboxIds: event.target.checked
                        ? [...(form.inboxIds ?? []), inbox.id]
                        : form.inboxIds?.filter((id) => id !== inbox.id),
                    })
                  }
                  type="checkbox"
                />
                {inbox.name}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>{t("delay")}</legend>
            <div className="flex flex-wrap gap-2">
              {[120, 360, 720, 1080, 1200].map((minutes) => (
                <Button
                  aria-pressed={form.delayMinutes === minutes}
                  key={minutes}
                  onClick={() => setForm({ ...form, delayMinutes: minutes })}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  {t("hours", { count: minutes / 60 })}
                </Button>
              ))}
            </div>
            <label htmlFor="tag-followups-minutes">
              {t("minutes")}
              <Input
                id="tag-followups-minutes"
                max={1380}
                min={30}
                onChange={(event) =>
                  setForm({ ...form, delayMinutes: Number(event.target.value) })
                }
                required
                type="number"
                value={form.delayMinutes}
              />
            </label>
          </fieldset>
          <label className="block" htmlFor="tag-followups-message">
            {t("message")}
            <Textarea
              id="tag-followups-message"
              maxLength={2000}
              onChange={(event) =>
                setForm({ ...form, messageText: event.target.value })
              }
              required
              rows={4}
              value={form.messageText}
            />
          </label>
          <Button
            onClick={() =>
              setForm({
                ...form,
                messageText: `${form.messageText}{{contact.name}}`.slice(
                  0,
                  2000,
                ),
              })
            }
            type="button"
            variant="outline"
          >
            {t("insertName")}
          </Button>
          <MediaPicker
            onChange={(urls) => setForm({ ...form, imageUrl: urls[0] ?? null })}
            value={form.imageUrl ? [form.imageUrl] : []}
            workspaceId={workspaceId}
          />
          <label
            className="flex items-center justify-between"
            htmlFor="tag-followups-stopOnOrder"
          >
            {t("stopOnOrder")}
            <Switch
              checked={form.stopOnOrder}
              id="tag-followups-stopOnOrder"
              onCheckedChange={(checked: boolean) =>
                setForm({ ...form, stopOnOrder: checked })
              }
            />
          </label>
          <label
            className="flex items-center justify-between"
            htmlFor="tag-followups-enabled"
          >
            {t("enabled")}
            <Switch
              checked={form.enabled}
              id="tag-followups-enabled"
              onCheckedChange={(checked: boolean) =>
                setForm({ ...form, enabled: checked })
              }
            />
          </label>
          {error && <p role="alert">{t("error")}</p>}
          <Button
            className="bg-blue-600 hover:bg-blue-700"
            disabled={busy}
            type="submit"
          >
            {t("save")}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
