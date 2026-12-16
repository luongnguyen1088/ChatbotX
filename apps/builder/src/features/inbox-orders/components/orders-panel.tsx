"use client"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@chatbotx.io/ui/components/ui/alert-dialog"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@chatbotx.io/ui/components/ui/dialog"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { useTranslations } from "next-intl"
import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import type { GetContactResponse } from "@/features/contacts/schemas/query"
import { createMessageAction } from "@/features/messages/actions/create-message.action"
import { client } from "@/lib/orpc/orpc"

type Order = Awaited<ReturnType<typeof client.inboxOrdersAPIs.list>>[number]
type Product = Awaited<
  ReturnType<typeof client.integrationSmartSalesAPIs.catalog>
>["products"][number]
type CartItem = Product & { quantity: number; unitPrice: number }
export function InboxOrdersPanel({
  workspaceId,
  conversationId,
  contact,
  onContactRefresh,
}: {
  workspaceId: string
  conversationId: string | null
  contact: GetContactResponse
  onContactRefresh: () => void
}) {
  const t = useTranslations("smartSales")
  const activeContact = useRef(contact.id)
  activeContact.current = contact.id
  const [status, setStatus] = useState<Awaited<
    ReturnType<typeof client.integrationSmartSalesAPIs.getIntegrationStatus>
  > | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  const [remoteOrders, setRemoteOrders] = useState<
    | Awaited<
        ReturnType<typeof client.integrationSmartSalesAPIs.customerOrders>
      >["orders"]
    | null
  >(null)
  const [open, setOpen] = useState(false)
  const [cancelId, setCancelId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [warehouses, setWarehouses] = useState<{ id: string; name: string }[]>(
    [],
  )
  const [warehouseId, setWarehouseId] = useState("")
  const [query, setQuery] = useState("")
  const [products, setProducts] = useState<Product[]>([])
  const [cart, setCart] = useState<CartItem[]>([])
  const [name, setName] = useState(contact.fullName ?? "")
  const [phone, setPhone] = useState(contact.phoneNumber ?? "")
  const [address, setAddress] = useState(
    contact.customFields.find((f) => f.name === "address")?.value ?? "",
  )
  const [shippingFee, setShippingFee] = useState(0)
  const [discount, setDiscount] = useState(0)
  const [prepaid, setPrepaid] = useState(0)
  const [note, setNote] = useState("")
  const [sendConfirmation, setSendConfirmation] = useState(true)
  // biome-ignore lint/correctness/useExhaustiveDependencies: Reset customer edits on contact changes and dialog transitions.
  useEffect(() => {
    setName(contact.fullName ?? "")
    setPhone(contact.phoneNumber ?? "")
    setAddress(
      contact.customFields.find((f) => f.name === "address")?.value ?? "",
    )
  }, [
    contact.id,
    contact.fullName,
    contact.phoneNumber,
    contact.customFields,
    open,
  ])
  // biome-ignore lint/correctness/useExhaustiveDependencies: Conversation identity determines when order state must be cleared.
  useEffect(() => {
    setRemoteOrders(null)
    setOrders([])
    setCancelId(null)
    setOpen(false)
  }, [contact.id, conversationId])
  // biome-ignore lint/correctness/useExhaustiveDependencies: Start a clean form on dialog transitions and conversation changes.
  useEffect(() => {
    setCart([])
    setQuery("")
    setProducts([])
    setShippingFee(0)
    setDiscount(0)
    setPrepaid(0)
    setNote("")
    setSendConfirmation(true)
  }, [contact.id, conversationId, open])
  const money = (value: number | string) =>
    new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: "VND",
    }).format(Number(value))
  const refresh = useCallback(async () => {
    const rows = await client.inboxOrdersAPIs.list({
      workspaceId,
      contactId: contact.id,
    })
    if (activeContact.current === contact.id) {
      setOrders(rows)
    }
  }, [workspaceId, contact.id])
  useEffect(() => {
    let live = true
    client.integrationSmartSalesAPIs
      .getIntegrationStatus({ workspaceId })
      .then((s) => {
        if (live) {
          setStatus(s)
          setWarehouseId(s.defaultWarehouseId ?? "")
        }
      })
      .catch(() => {
        /* Keep optional integration hidden on unavailable status. */
      })
    return () => {
      live = false
    }
  }, [workspaceId])
  useEffect(() => {
    if (status?.connected && status.isActive) {
      refresh().catch(() => toast.error(t("error")))
    }
  }, [status, refresh, t])
  useEffect(() => {
    if (!open) {
      return
    }
    let live = true
    const timer = setTimeout(() => {
      client.integrationSmartSalesAPIs
        .catalog({ workspaceId, warehouseId: warehouseId || undefined, query })
        .then((data) => {
          if (!live) {
            return
          }
          setProducts(data.products)
          setWarehouses(data.warehouses)
          if (!warehouseId) {
            setWarehouseId(data.warehouseId)
          }
        })
        .catch(() => {
          if (live) {
            toast.error(t("error"))
          }
        })
    }, 250)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [open, warehouseId, query, workspaceId, t])
  const subtotal = cart.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0)
  const total = subtotal + shippingFee - discount
  const valid =
    cart.length > 0 &&
    !!warehouseId &&
    !!name.trim() &&
    !!phone.trim() &&
    total >= 0 &&
    total <= 2_147_483_647 &&
    prepaid <= total &&
    [shippingFee, discount, prepaid].every(
      (v) => Number.isInteger(v) && v >= 0,
    ) &&
    cart.every(
      (i) =>
        Number.isInteger(i.quantity) &&
        i.quantity > 0 &&
        i.quantity <= i.stock &&
        Number.isInteger(i.unitPrice) &&
        i.unitPrice >= 0,
    )
  async function confirmOrder(order: Order) {
    if (!conversationId) {
      return
    }
    const text = t("confirmation", {
      code: order.externalOrderCode ?? order.id,
      customer: order.customerName,
      items: order.items
        .map((i) => `${i.productName} x ${i.quantity}`)
        .join(", "),
      total: money(order.total),
      cod: money(order.codAmount),
      address: order.customerAddress ?? "",
    })
    const result = await createMessageAction.bind(
      null,
      workspaceId,
      conversationId,
    )({ text })
    if (result?.serverError || result?.validationErrors) {
      throw new Error(t("messageError"))
    }
    // Existing message-created realtime event updates ChatStore through the standard send path.
  }
  async function perform(action: () => Promise<unknown>) {
    setBusy(true)
    try {
      await action()
      await refresh()
    } catch {
      toast.error(t("error"))
      await refresh().catch(() => {
        /* Keep optional integration hidden on unavailable status. */
      })
    } finally {
      setBusy(false)
    }
  }
  async function submit() {
    if (!valid) {
      return
    }
    await perform(async () => {
      const result = await client.inboxOrdersAPIs.create({
        workspaceId,
        contactId: contact.id,
        conversationId: conversationId ?? undefined,
        input: {
          warehouseId,
          customerName: name,
          customerPhone: phone,
          customerAddress: address || undefined,
          items: cart.map((i) => ({
            productId: i.id,
            productName: i.name,
            quantity: i.quantity,
            price: i.unitPrice,
          })),
          shippingFee,
          discount,
          prepaid,
          note,
        },
      })
      setOpen(false)
      setCart([])
      await refresh()
      onContactRefresh()
      if (!result.synced) {
        toast.error(t("syncFailed"))
        return
      }
      toast.success(t("success"))
      if (sendConfirmation && conversationId) {
        try {
          await confirmOrder(result.order)
        } catch {
          toast.error(t("messageError"))
        }
      }
    })
  }
  if (!(status?.connected && status.isActive)) {
    return null
  }
  return (
    <section className="space-y-3 border-t p-3">
      <h3 className="font-semibold">{t("ordersTitle")}</h3>
      <Button disabled={busy} onClick={() => setOpen(true)}>
        {t("create")}
      </Button>
      {orders.length === 0 && (
        <p className="text-muted-foreground text-sm">{t("empty")}</p>
      )}
      {orders.map((order) => (
        <article
          className="space-y-1 rounded border p-2 text-sm"
          key={order.id}
        >
          <div className="flex justify-between gap-2">
            <strong>{order.externalOrderCode ?? order.id}</strong>
            <span className="rounded bg-muted px-2">{t(order.status)}</span>
          </div>
          <p>{money(order.total)}</p>
          <p>
            {order.items
              .map((i) => `${i.productName} x ${i.quantity}`)
              .join(", ")}
          </p>
          <time>{new Date(order.createdAt).toLocaleString()}</time>
          {order.syncError && (
            <p className="text-destructive">{t("syncFailed")}</p>
          )}
          <div className="flex flex-wrap gap-1">
            {order.status === "synced" && conversationId && (
              <Button
                disabled={busy}
                onClick={() => perform(() => confirmOrder(order))}
                size="sm"
                variant="outline"
              >
                {t("confirm")}
              </Button>
            )}
            {(order.status === "failed" || order.status === "pending_sync") && (
              <Button
                disabled={busy}
                onClick={() =>
                  perform(async () => {
                    const r = await client.inboxOrdersAPIs.retry({
                      workspaceId,
                      orderId: order.id,
                    })
                    if (!r.synced) {
                      toast.error(t("syncFailed"))
                    }
                    onContactRefresh()
                  })
                }
                size="sm"
              >
                {t("retry")}
              </Button>
            )}
            {order.status !== "cancelled" && (
              <Button
                disabled={busy}
                onClick={() => setCancelId(order.id)}
                size="sm"
                variant="outline"
              >
                {t("cancel")}
              </Button>
            )}
          </div>
        </article>
      ))}
      {contact.phoneNumber && (
        <details>
          <summary>{t("remoteOrders")}</summary>
          <Button
            disabled={busy}
            onClick={() =>
              perform(async () => {
                const result =
                  await client.integrationSmartSalesAPIs.customerOrders({
                    workspaceId,
                    phone: contact.phoneNumber ?? "",
                  })
                if (activeContact.current === contact.id) {
                  setRemoteOrders(result.orders)
                }
              })
            }
            size="sm"
            variant="outline"
          >
            {t("refresh")}
          </Button>
          {remoteOrders?.map((o) => (
            <p className="py-2 text-sm" key={o.id}>
              {o.code} / {o.status} / {money(o.total)}
            </p>
          ))}
        </details>
      )}
      <AlertDialog
        onOpenChange={(v) => {
          if (!v) {
            setCancelId(null)
          }
        }}
        open={!!cancelId}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("cancel")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("cancelDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("back")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={() => {
                const id = cancelId
                setCancelId(null)
                if (id) {
                  perform(() =>
                    client.inboxOrdersAPIs.cancel({ workspaceId, orderId: id }),
                  )
                }
              }}
            >
              {t("cancel")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Dialog
        onOpenChange={(v) => {
          if (!busy) {
            setOpen(v)
          }
        }}
        open={open}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>{t("create")}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-3">
              <label className="block">
                {t("warehouse")}
                <select
                  className="w-full rounded border bg-background p-2"
                  disabled={busy}
                  onChange={(e) => {
                    setWarehouseId(e.target.value)
                    setCart([])
                  }}
                  value={warehouseId}
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </label>
              <h4 className="font-semibold">{t("customer")}</h4>
              <label className="block" htmlFor={"ssm-order-1"}>
                {t("name")}
                <Input
                  id={"ssm-order-1"}
                  onChange={(e) => setName(e.target.value)}
                  value={name}
                />
              </label>
              <label className="block" htmlFor={"ssm-order-2"}>
                {t("phone")}
                <Input
                  id={"ssm-order-2"}
                  onChange={(e) => setPhone(e.target.value)}
                  value={phone}
                />
              </label>
              <label className="block" htmlFor={"ssm-order-3"}>
                {t("address")}
                <Input
                  id={"ssm-order-3"}
                  onChange={(e) => setAddress(e.target.value)}
                  value={address}
                />
              </label>
              <label className="block" htmlFor={"ssm-order-4"}>
                {t("search")}
                <Input
                  id={"ssm-order-4"}
                  onChange={(e) => setQuery(e.target.value)}
                  value={query}
                />
              </label>
              <div className="max-h-64 space-y-1 overflow-y-auto">
                {products.map((p) => (
                  <button
                    className="flex w-full justify-between rounded border p-2 text-left text-sm disabled:opacity-50"
                    disabled={
                      busy || p.stock < 1 || cart.some((i) => i.id === p.id)
                    }
                    key={p.id}
                    onClick={() =>
                      setCart([
                        ...cart,
                        { ...p, quantity: 1, unitPrice: Number(p.price) },
                      ])
                    }
                    type="button"
                  >
                    <span>
                      {p.name}
                      <small className="block">
                        {p.sku} / {p.unit} / {money(p.price)}
                      </small>
                    </span>
                    <span>{t("stock", { count: p.stock })}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              <h4 className="font-semibold">{t("cart")}</h4>
              {cart.map((item) => (
                <div className="space-y-2 rounded border p-2" key={item.id}>
                  <p>{item.name}</p>
                  <div className="flex items-end gap-2">
                    <label htmlFor={`ssm-order-5-${item.id}`}>
                      {t("quantity")}
                      <Input
                        id={`ssm-order-5-${item.id}`}
                        max={item.stock}
                        min={1}
                        onChange={(e) =>
                          setCart(
                            cart.map((i) =>
                              i.id === item.id
                                ? { ...i, quantity: Number(e.target.value) }
                                : i,
                            ),
                          )
                        }
                        type="number"
                        value={item.quantity}
                      />
                    </label>
                    <label htmlFor={`ssm-order-6-${item.id}`}>
                      {t("price")}
                      <Input
                        id={`ssm-order-6-${item.id}`}
                        min={0}
                        onChange={(e) =>
                          setCart(
                            cart.map((i) =>
                              i.id === item.id
                                ? { ...i, unitPrice: Number(e.target.value) }
                                : i,
                            ),
                          )
                        }
                        type="number"
                        value={item.unitPrice}
                      />
                    </label>
                    <Button
                      onClick={() =>
                        setCart(cart.filter((i) => i.id !== item.id))
                      }
                      size="sm"
                      variant="outline"
                    >
                      {t("remove")}
                    </Button>
                  </div>
                </div>
              ))}
              <div className="space-y-2 rounded bg-muted p-3">
                <p>
                  {t("subtotal")}: {money(subtotal)}
                </p>
                {(
                  [
                    { key: "discount", value: discount, set: setDiscount },
                    {
                      key: "shipping",
                      value: shippingFee,
                      set: setShippingFee,
                    },
                    { key: "prepaid", value: prepaid, set: setPrepaid },
                  ] as const
                ).map((f) => (
                  <label
                    className="block"
                    htmlFor={`ssm-order-7-${f.key}`}
                    key={f.key}
                  >
                    {t(f.key)}
                    <Input
                      id={`ssm-order-7-${f.key}`}
                      min={0}
                      onChange={(e) => f.set(Number(e.target.value))}
                      type="number"
                      value={f.value}
                    />
                  </label>
                ))}
                <p className="font-semibold">
                  {t("total")}: {money(total)}
                </p>
                <p className="font-semibold">
                  {t("cod")}: {money(total - prepaid)}
                </p>
              </div>
              <label className="block" htmlFor={"ssm-order-8"}>
                {t("note")}
                <Input
                  id={"ssm-order-8"}
                  onChange={(e) => setNote(e.target.value)}
                  value={note}
                />
              </label>
              <label className="flex gap-2">
                <input
                  checked={sendConfirmation}
                  disabled={!conversationId}
                  onChange={(e) => setSendConfirmation(e.target.checked)}
                  type="checkbox"
                />
                {t("sendConfirmation")}
              </label>
              {!valid && cart.length > 0 && (
                <p className="text-destructive text-sm">{t("invalid")}</p>
              )}
              <Button disabled={busy || !valid} onClick={submit}>
                {t("create")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}
