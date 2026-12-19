"use client"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { client } from "@/lib/orpc/orpc"

type Warehouse = { id: string; name: string }
export function SmartSalesSettings({ workspaceId }: { workspaceId: string }) {
  const t = useTranslations("smartSales")
  const [webhookUrl, setWebhookUrl] = useState("")
  const [webhookSecret, setWebhookSecret] = useState<string | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [baseUrl, setBaseUrl] = useState("")
  const [apiToken, setApiToken] = useState("")
  const [warehouseId, setWarehouseId] = useState("")
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [storeName, setStoreName] = useState("")
  const [autoSyncContact, setAutoSyncContact] = useState(true)
  const [isActive, setActive] = useState(true)
  const [connected, setConnected] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    client.integrationSmartSalesAPIs
      .getIntegrationStatus({ workspaceId })
      .then((s) => {
        if (!live) {
          return
        }
        setWebhookUrl(`${window.location.origin}${s.webhookPath}`)
        setBaseUrl(s.baseUrl)
        setWarehouseId(s.defaultWarehouseId ?? "")
        setStoreName(s.storeName ?? "")
        setAutoSyncContact(s.autoSyncContact)
        setActive(s.connected ? s.isActive : true)
        setConnected(s.connected)
        if (s.defaultWarehouseId) {
          setWarehouses([
            {
              id: s.defaultWarehouseId,
              name: s.defaultWarehouseName ?? s.defaultWarehouseId,
            },
          ])
        }
      })
      .catch(() => toast.error(t("error")))
    return () => {
      live = false
    }
  }, [workspaceId, t])
  async function run(action: "test" | "save" | "disconnect") {
    setBusy(true)
    try {
      if (action === "test") {
        const result = await client.integrationSmartSalesAPIs.test({
          workspaceId,
          baseUrl,
          apiToken,
        })
        setWarehouses(result.warehouses)
        setStoreName(result.store.name)
      }
      if (action === "save") {
        const result = await client.integrationSmartSalesAPIs.save({
          workspaceId,
          config: {
            baseUrl,
            apiToken,
            defaultWarehouseId: warehouseId || null,
            autoSyncContact,
            isActive,
          },
        })
        setWebhookUrl(`${window.location.origin}${result.webhookPath}`)
        setWebhookSecret(null)
        setRevealed(false)
        setConnected(result.connected)
        setApiToken("")
      }
      if (action === "disconnect") {
        await client.integrationSmartSalesAPIs.disconnect({ workspaceId })
        setWebhookSecret(null)
        setRevealed(false)
        setConnected(false)
        setApiToken("")
        setWarehouses([])
        setStoreName("")
      }
      toast.success(t("success"))
    } catch {
      toast.error(t("error"))
    } finally {
      setBusy(false)
    }
  }
  async function receiverAction(
    action: "reveal" | "copySecret" | "rotate" | "copyUrl",
  ) {
    setBusy(true)
    try {
      if (action === "copyUrl") {
        await navigator.clipboard.writeText(webhookUrl)
        return
      }
      const secret =
        action === "rotate"
          ? await client.integrationSmartSalesAPIs.rotateWebhookSecret({
              workspaceId,
            })
          : (webhookSecret ??
            (await client.integrationSmartSalesAPIs.revealWebhookSecret({
              workspaceId,
            })))
      setWebhookSecret(secret)
      if (action === "copySecret" && secret) {
        await navigator.clipboard.writeText(secret)
      } else {
        setRevealed(true)
      }
    } catch {
      toast.error(t("error"))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="max-w-xl space-y-4">
      <label className="block" htmlFor={"ssm-settings-1"}>
        {t("url")}
        <Input
          id={"ssm-settings-1"}
          onChange={(e) => setBaseUrl(e.target.value)}
          type="url"
          value={baseUrl}
        />
      </label>
      <label className="block" htmlFor={"ssm-settings-2"}>
        {t("token")}
        <Input
          autoComplete="new-password"
          id={"ssm-settings-2"}
          onChange={(e) => setApiToken(e.target.value)}
          placeholder={connected ? t("tokenSaved") : ""}
          type="password"
          value={apiToken}
        />
      </label>
      <Button disabled={busy} onClick={() => run("test")} variant="outline">
        {t("test")}
      </Button>
      <p>{storeName}</p>
      <label className="block">
        {t("warehouse")}
        <select
          className="w-full rounded border bg-background p-2"
          onChange={(e) => setWarehouseId(e.target.value)}
          value={warehouseId}
        >
          <option value="">{t("defaultWarehouse")}</option>
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex gap-2">
        <input
          checked={autoSyncContact}
          onChange={(e) => setAutoSyncContact(e.target.checked)}
          type="checkbox"
        />
        {t("autoSync")}
      </label>
      <label className="flex gap-2">
        <input
          checked={isActive}
          onChange={(e) => setActive(e.target.checked)}
          type="checkbox"
        />
        {t("active")}
      </label>
      {connected && (
        <section className="space-y-2 rounded border p-3">
          <h3 className="font-medium">{t("webhookReceiver")}</h3>
          <p className="text-muted-foreground text-sm">
            {t("webhookInstruction")}
          </p>
          <label className="block" htmlFor="ssm-webhook-url">
            {t("webhookUrl")}
          </label>
          <Input id="ssm-webhook-url" readOnly value={webhookUrl} />
          <Button
            disabled={busy}
            onClick={() => receiverAction("copyUrl")}
            variant="outline"
          >
            {t("copy")}
          </Button>
          <label className="block" htmlFor="ssm-webhook-secret">
            {t("webhookSecret")}
          </label>
          <Input
            id="ssm-webhook-secret"
            readOnly
            type={revealed ? "text" : "password"}
            value={webhookSecret ?? "????????"}
          />
          <div className="flex gap-2">
            <Button
              disabled={busy}
              onClick={() =>
                revealed ? setRevealed(false) : receiverAction("reveal")
              }
              variant="outline"
            >
              {t(revealed ? "hide" : "reveal")}
            </Button>
            <Button
              disabled={busy}
              onClick={() => receiverAction("copySecret")}
              variant="outline"
            >
              {t("copy")}
            </Button>
            <Button
              disabled={busy}
              onClick={() => receiverAction("rotate")}
              variant="outline"
            >
              {t("rotate")}
            </Button>
          </div>
        </section>
      )}
      <div className="flex gap-2">
        <Button disabled={busy} onClick={() => run("save")}>
          {t("save")}
        </Button>
        {connected && (
          <Button
            disabled={busy}
            onClick={() => run("disconnect")}
            variant="destructive"
          >
            {t("disconnect")}
          </Button>
        )}
      </div>
    </div>
  )
}
