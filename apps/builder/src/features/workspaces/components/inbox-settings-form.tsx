"use client"
import {
  buildVietQrUrl,
  type DEFAULT_WORKSPACE_INBOX_SETTINGS,
  VIETQR_BANKS,
} from "@chatbotx.io/business/inbox-helpers"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@chatbotx.io/ui/components/ui/avatar"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { Switch } from "@chatbotx.io/ui/components/ui/switch"
import Image from "next/image"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { StarterPresetsButton } from "../../conversations/starter-presets"
import { updateInboxSettingsAction } from "../actions/inbox-settings.action"

type Settings = typeof DEFAULT_WORKSPACE_INBOX_SETTINGS
export function InboxSettingsForm({
  workspaceId,
  initialSettings,
  members,
}: {
  workspaceId: string
  initialSettings: Settings
  members: { id: string; name: string; image?: string | null }[]
}) {
  const t = useTranslations("inboxPass2")
  const [settings, setSettings] = useState(initialSettings)
  const [busy, setBusy] = useState(false)
  const qr = settings.vietQr
  const assign = settings.autoAssign
  function updateQr(patch: Partial<Settings["vietQr"]>) {
    setSettings((s) => ({ ...s, vietQr: { ...s.vietQr, ...patch } }))
  }
  function updateAssign(patch: Partial<Settings["autoAssign"]>) {
    setSettings((s) => ({ ...s, autoAssign: { ...s.autoAssign, ...patch } }))
  }
  const preview =
    qr.enabled && qr.bankBin && qr.accountNumber
      ? buildVietQrUrl({ ...qr, addInfo: qr.notePrefix, amount: 10_000 })
      : null
  return (
    <form
      className="mx-auto max-w-3xl space-y-4 p-4"
      onSubmit={async (event) => {
        event.preventDefault()
        if (busy) {
          return
        }
        setBusy(true)
        try {
          const result = await updateInboxSettingsAction.bind(
            null,
            workspaceId,
          )(settings)
          if (!result?.data) {
            throw new Error("Inbox action failed")
          }
          toast.success(t("saved"))
        } catch {
          toast.error(t("error"))
        } finally {
          setBusy(false)
        }
      }}
    >
      <section className="rounded-xl border border-slate-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <StarterPresetsButton full workspaceId={workspaceId} />
      </section>
      <fieldset
        className="space-y-4 rounded-xl border border-slate-200/80 p-4 dark:border-zinc-700"
        disabled={busy}
      >
        <legend className="px-2 font-semibold">{t("autoAssign")}</legend>
        <label
          className="flex items-center justify-between gap-3"
          htmlFor="auto-assign-enabled"
        >
          <span>{t("enabled")}</span>
          <Switch
            checked={assign.enabled}
            id="auto-assign-enabled"
            onCheckedChange={(enabled) => updateAssign({ enabled })}
          />
        </label>
        <div className="grid gap-2 sm:grid-cols-2">
          {members.map((member) => (
            <label
              className="flex min-w-0 items-center gap-2 rounded-lg border p-2"
              htmlFor={`assign-member-${member.id}`}
              key={member.id}
            >
              <input
                checked={assign.agentUserIds.includes(member.id)}
                id={`assign-member-${member.id}`}
                onChange={(event) =>
                  updateAssign({
                    agentUserIds: event.target.checked
                      ? [...assign.agentUserIds, member.id]
                      : assign.agentUserIds.filter((id) => id !== member.id),
                  })
                }
                type="checkbox"
              />
              <Avatar className="size-7">
                <AvatarImage
                  alt={member.name}
                  src={member.image ?? undefined}
                />
                <AvatarFallback>{member.name.slice(0, 1)}</AvatarFallback>
              </Avatar>
              <span className="truncate text-sm">{member.name}</span>
            </label>
          ))}
        </div>
        {(["onlyOnline", "keepPreviousAssignee"] as const).map((key) => (
          <label
            className="flex items-center justify-between gap-3 text-sm"
            htmlFor={key}
            key={key}
          >
            <span>{t(key)}</span>
            <Switch
              checked={assign[key]}
              id={key}
              onCheckedChange={(value) => updateAssign({ [key]: value })}
            />
          </label>
        ))}
      </fieldset>
      <fieldset
        className="space-y-4 rounded-xl border border-slate-200/80 p-4 dark:border-zinc-700"
        disabled={busy}
      >
        <legend className="px-2 font-semibold">{t("bankAndOrders")}</legend>
        <label
          className="flex items-center justify-between gap-3"
          htmlFor="vietqr-enabled"
        >
          <span>{t("vietQrEnabled")}</span>
          <Switch
            checked={qr.enabled}
            id="vietqr-enabled"
            onCheckedChange={(enabled) => updateQr({ enabled })}
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span>{t("bank")}</span>
          <select
            className="h-9 w-full rounded-md border bg-background px-3"
            onChange={(event) => {
              const bank = VIETQR_BANKS.find(
                (b) => b.bin === event.target.value,
              )
              updateQr({
                bankBin: bank?.bin ?? "",
                bankShortName: bank?.shortName ?? "",
              })
            }}
            value={qr.bankBin}
          >
            <option value="">{t("chooseBank")}</option>
            {VIETQR_BANKS.map((bank) => (
              <option key={bank.bin} value={bank.bin}>
                {bank.name}
              </option>
            ))}
          </select>
        </label>
        {(
          ["accountNumber", "accountName", "notePrefix", "autoTagName"] as const
        ).map((key) => (
          <label className="block space-y-1 text-sm" htmlFor={key} key={key}>
            <span>{t(key)}</span>
            <Input
              id={key}
              maxLength={
                {
                  accountNumber: 50,
                  autoTagName: 100,
                  accountName: 200,
                  notePrefix: 200,
                }[key]
              }
              onChange={(event) => updateQr({ [key]: event.target.value })}
              value={qr[key]}
            />
          </label>
        ))}
        <label className="block space-y-1 text-sm">
          <span>{t("template")}</span>
          <select
            className="h-9 w-full rounded-md border bg-background px-3"
            onChange={(event) =>
              updateQr({
                template: event.target.value as Settings["vietQr"]["template"],
              })
            }
            value={qr.template}
          >
            {(["compact2", "compact", "qr_only", "print"] as const).map(
              (template) => (
                <option key={template} value={template}>
                  {t(template)}
                </option>
              ),
            )}
          </select>
        </label>
        <label
          className="flex items-center justify-between gap-3 text-sm"
          htmlFor="auto-tag"
        >
          <span>{t("autoTagOnOrder")}</span>
          <Switch
            checked={qr.autoTagOnOrder}
            id="auto-tag"
            onCheckedChange={(value) => updateQr({ autoTagOnOrder: value })}
          />
        </label>
        {preview && (
          <Image
            alt={t("qrPreview")}
            className="mx-auto max-w-full rounded-lg border"
            height={280}
            src={preview}
            unoptimized
            width={240}
          />
        )}
      </fieldset>
      <fieldset
        className="space-y-3 rounded-xl border border-slate-200/80 p-4 dark:border-zinc-700"
        disabled={busy}
      >
        <legend className="px-2 font-semibold">{t("facebookComments")}</legend>
        {(["off", "phone_only", "all"] as const).map((mode) => (
          <label
            className="flex gap-3 rounded-lg border p-3 text-sm"
            key={mode}
          >
            <input
              checked={settings.facebookComments.autoHideMode === mode}
              name="autoHideMode"
              onChange={() =>
                setSettings((s) => ({
                  ...s,
                  facebookComments: { autoHideMode: mode },
                }))
              }
              type="radio"
              value={mode}
            />
            <span>{t(mode)}</span>
          </label>
        ))}
      </fieldset>
      <div className="sticky bottom-0 flex justify-end border-t bg-background/95 p-3">
        <Button disabled={busy} type="submit">
          {t(busy ? "saving" : "save")}
        </Button>
      </div>
    </form>
  )
}
