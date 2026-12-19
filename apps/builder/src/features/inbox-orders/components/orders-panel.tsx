"use client"
import {
  buildVietQrUrl,
  DEFAULT_WORKSPACE_INBOX_SETTINGS,
} from "@chatbotx.io/business/inbox-helpers"
import {
  type RealtimeEventData,
  RealtimeEventType,
} from "@chatbotx.io/partysocket-config"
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
import { Badge } from "@chatbotx.io/ui/components/ui/badge"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Checkbox } from "@chatbotx.io/ui/components/ui/checkbox"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@chatbotx.io/ui/components/ui/select"
import { Separator } from "@chatbotx.io/ui/components/ui/separator"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@chatbotx.io/ui/components/ui/tabs"
import { Textarea } from "@chatbotx.io/ui/components/ui/textarea"
import {
  BanIcon,
  CopyIcon,
  MinusIcon,
  PlusIcon,
  RotateCcwIcon,
  SearchIcon,
  SendIcon,
  TrashIcon,
  XIcon,
} from "lucide-react"
import Image from "next/image"
import { useTranslations } from "next-intl"
import usePartySocket from "partysocket/react"
import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { useChatStore } from "@/features/chat/store/chat-store-provider"
import type { GetContactResponse } from "@/features/contacts/schemas/query"
import { useAssignmentCollision } from "@/features/conversations/assignment-collision"
import { assigneeDisplayName } from "@/features/conversations/utils/assignee"
import { createMessageAction } from "@/features/messages/actions/create-message.action"
import { useTenantSettings } from "@/features/tenant"
import { useUserStore } from "@/features/users/provider/user-store-context"
import { getInboxSettingsAction } from "@/features/workspaces/actions/inbox-settings.action"
import { authClient } from "@/lib/auth/auth-client"
import { client } from "@/lib/orpc/orpc"
import { extractChatOrderHints } from "../utils/chat-hints"

type Order = Awaited<ReturnType<typeof client.inboxOrdersAPIs.list>>[number]
type Product = Awaited<
  ReturnType<typeof client.integrationSmartSalesAPIs.catalog>
>["products"][number]
const statusColors = {
  synced: "bg-emerald-100 text-emerald-800",
  failed: "bg-destructive/10 text-destructive",
  pending_sync: "bg-amber-100 text-amber-800",
  cancelled: "bg-muted text-muted-foreground",
}
function stockColor(stock: number, minimum: number) {
  if (stock > minimum) {
    return statusColors.synced
  }
  if (stock > 0) {
    return statusColors.pending_sync
  }
  return statusColors.failed
}
type CartItem = Product & { quantity: number; unitPrice: number }
export function InboxOrdersPanel({
  workspaceId,
  conversationId,
  contact,
  onContactRefresh,
  information,
}: {
  information:
    | React.ReactNode
    | ((metrics: { orderCount: number; totalSpend: number }) => React.ReactNode)
  workspaceId: string
  conversationId: string | null
  contact: GetContactResponse
  onContactRefresh: () => void
}) {
  const { wsUrl } = useTenantSettings()
  const p2 = useTranslations("inboxPass2")
  const [qr, setQr] = useState(DEFAULT_WORKSPACE_INBOX_SETTINGS.vietQr)
  const [qrPreviewId, setQrPreviewId] = useState<string | null>(null)
  const orderPrefill = useChatStore((state) => state.orderPrefill)
  const clearOrderPrefill = useChatStore((state) => state.clearOrderPrefill)
  useEffect(() => {
    let live = true
    getInboxSettingsAction
      .bind(null, workspaceId)()
      .then((result) => {
        if (live && result?.data) {
          setQr(result.data.vietQr)
        }
      })
      .catch(() => {
        /* Optional QR settings. */
      })
    return () => {
      live = false
    }
  }, [workspaceId])
  const t = useTranslations("smartSales")
  const ordersT = useTranslations("inboxOrders")
  const session = authClient.useSession()
  const members = useUserStore((state) => state.workspaceMembers)
  const conversation = useChatStore((state) =>
    state.conversations.find((item) => item.id === conversationId),
  )
  const updateConversation = useChatStore((state) => state.updateConversation)
  const collision = useAssignmentCollision(
    conversation,
    session.data?.user.id,
    "order",
  )
  const [sellerSelection, setSellerSelection] = useState<{
    key: string
    userId: string
  } | null>(null)
  const sellerKey = `${workspaceId}:${conversationId ?? contact.id}`
  const sellerUserId =
    sellerSelection?.key === sellerKey
      ? sellerSelection.userId
      : (conversation?.assignedUserId ?? session.data?.user.id ?? "")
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
  const uniqueRemoteOrders =
    remoteOrders?.filter(
      (remote, index, all) =>
        !orders.some(
          (order) =>
            order.externalOrderId === remote.id ||
            (!!remote.code && order.externalOrderCode === remote.code),
        ) && all.findIndex((item) => item.id === remote.id) === index,
    ) ?? []
  const orderCount = orders.length + uniqueRemoteOrders.length
  const tab = useChatStore((state) => state.rightPanelTab) ?? "information"
  const setTab = useChatStore((state) => state.setRightPanelTab)
  const pendingOrderPhone = useChatStore((state) => state.pendingOrderPhone)
  const setPendingOrderPhone = useChatStore(
    (state) => state.setPendingOrderPhone,
  )
  const open = tab === "create"
  const messages = useChatStore((state) => state.messages)
  const channel = useChatStore(
    (state) =>
      state.conversations.find((item) => item.id === conversationId)
        ?.contactInboxes[0]?.channel,
  )
  const hints = extractChatOrderHints(
    messages.filter((message) => message.conversationId === conversationId),
  )
  const [customerCount, setCustomerCount] = useState<number | null>(null)
  const submitting = useRef(false)
  const [cancelId, setCancelId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [warehouses, setWarehouses] = useState<{ id: string; name: string }[]>(
    [],
  )
  const [warehouseId, setWarehouseId] = useState("")
  const [query, setQuery] = useState("")
  const [inStockOnly, setInStockOnly] = useState(false)
  const [products, setProducts] = useState<Product[]>([])
  const visibleProducts = products
    .filter((product) => !inStockOnly || product.stock > 0)
    .sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0))
  const [cart, setCart] = useState<CartItem[]>([])
  const [name, setName] = useState(contact.fullName ?? "")
  const [phone, setPhone] = useState(contact.phoneNumber ?? "")
  useEffect(() => {
    if (pendingOrderPhone) {
      setPhone(pendingOrderPhone)
      setPendingOrderPhone(null)
    }
  }, [pendingOrderPhone, setPendingOrderPhone])
  const [address, setAddress] = useState(
    contact.customFields.find((f) => f.name === "address")?.value ?? "",
  )
  useEffect(() => {
    if (!orderPrefill) {
      return
    }
    if (orderPrefill.phone) {
      setPhone(orderPrefill.phone)
    }
    if (orderPrefill.address) {
      setAddress(orderPrefill.address)
    }
    clearOrderPrefill()
  }, [orderPrefill, clearOrderPrefill])
  const [shippingFee, setShippingFee] = useState(0)
  const [discount, setDiscount] = useState(0)
  const [prepaid, setPrepaid] = useState(0)
  const [note, setNote] = useState("")
  const [sendConfirmation, setSendConfirmation] = useState(true)
  const money = (value: number | string) =>
    new Intl.NumberFormat("vi-VN", {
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
  usePartySocket({
    host: wsUrl,
    room: workspaceId,
    party: "workspaces",
    query: async () => ({
      token: (await authClient.oneTimeToken.generate()).data?.token,
    }),
    onMessage(event) {
      try {
        const message = JSON.parse(event.data) as RealtimeEventData
        if (
          message.eventType === RealtimeEventType.smartSalesSynced &&
          (!message.data.contactId || message.data.contactId === contact.id)
        ) {
          refresh().catch(() => toast.error(t("error")))
          onContactRefresh()
        }
      } catch {
        /* Ignore unrelated/malformed realtime messages. */
      }
    },
  })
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
    setProducts([])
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
  useEffect(() => {
    setCustomerCount(null)
    setRemoteOrders(null)
    if (
      !(status?.connected && status.isActive) ||
      phone.replace(/\D/g, "").length < 9
    ) {
      return
    }
    let live = true
    const timer = setTimeout(() => {
      client.integrationSmartSalesAPIs
        .customerOrders({ workspaceId, phone })
        .then((result) => {
          if (!live) {
            return
          }
          setRemoteOrders(result.orders)
          setCustomerCount(result.orders.length)
          if (result.customer) {
            const customer = result.customer
            setName((value) => value || customer.name)
            setAddress((value) => value || customer.address || "")
          }
        })
        .catch(() => {
          /* A lookup failure must not block order creation. */
        })
    }, 400)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [phone, workspaceId, status])
  async function reorder(order: Order) {
    await perform(async () => {
      const catalog = await client.integrationSmartSalesAPIs.catalog({
        workspaceId,
        warehouseId: order.warehouseId,
        productIds: order.items.map((i) => i.productId),
      })
      const items = order.items.flatMap((item) => {
        const product = catalog.products.find((p) => p.id === item.productId)
        return product && product.stock > 0
          ? [
              {
                ...product,
                quantity: Math.min(item.quantity, product.stock),
                unitPrice:
                  Number(product.price) > 0
                    ? Number(product.price)
                    : item.price,
              },
            ]
          : []
      })
      setWarehouseId(order.warehouseId)
      setProducts(catalog.products)
      setWarehouses(catalog.warehouses)
      setCart(items)
      setName(order.customerName)
      setPhone(order.customerPhone)
      setAddress(order.customerAddress ?? "")
      setShippingFee(0)
      setDiscount(0)
      setPrepaid(0)
      setNote("")
      if (items.length < order.items.length) {
        toast.warning(t("reorderMissing"))
      }
      setTab("create")
    })
  }
  const subtotal = cart.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0)
  const total = subtotal + shippingFee - discount
  const valid =
    cart.length > 0 &&
    cart.length <= 100 &&
    !!warehouseId &&
    !!name.trim() &&
    phone.replace(/\D/g, "").length >= 9 &&
    total >= 0 &&
    total <= 2_147_483_647 &&
    prepaid <= total &&
    [shippingFee, discount, prepaid].every(
      (v) => Number.isInteger(v) && v >= 0 && v <= 2_147_483_647,
    ) &&
    cart.every(
      (i) =>
        Number.isInteger(i.quantity) &&
        i.quantity > 0 &&
        i.quantity <= 1_000_000 &&
        i.quantity <= i.stock &&
        Number.isInteger(i.unitPrice) &&
        i.unitPrice >= 0 &&
        i.unitPrice <= 2_147_483_647,
    )
  async function confirmOrder(order: Order) {
    if (!conversationId) {
      return
    }
    let text = t("confirmation", {
      code: order.externalOrderCode ?? order.id,
      customer: order.customerName,
      items: order.items
        .map((i) => `${i.productName} x ${i.quantity}`)
        .join(", "),
      total: money(order.total),
      cod: money(order.codAmount),
      address: order.customerAddress ?? "",
    })
    text += `\n${p2("shippingFee", { amount: money(order.shippingFee) })}`
    const qrUrl =
      qr.enabled && qr.bankBin && qr.accountNumber
        ? buildVietQrUrl({
            ...qr,
            amount: Math.max(0, Number(order.codAmount)),
            addInfo:
              `${qr.notePrefix} ${order.externalOrderCode ?? order.id}`.trim(),
          })
        : null
    if (qrUrl) {
      text +=
        "\n" +
        p2("bankDetails", {
          bank: qr.bankShortName,
          account: qr.accountNumber,
          name: qr.accountName,
        })
    }
    const result = await createMessageAction.bind(
      null,
      workspaceId,
      conversationId,
    )({
      text,
      ...(qrUrl
        ? { externalAttachments: [{ url: qrUrl, mimeType: "image/png" }] }
        : {}),
    })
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
    if (!valid || submitting.current) {
      return
    }
    submitting.current = true
    await perform(async () => {
      const result = await client.inboxOrdersAPIs.create({
        workspaceId,
        contactId: contact.id,
        conversationId: conversationId ?? undefined,
        input: {
          sellerUserId: sellerUserId || undefined,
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
      if (
        conversationId &&
        "claimedAssigneeUserId" in result &&
        typeof result.claimedAssigneeUserId === "string"
      ) {
        const claimedMember =
          members.find((m) => m.user?.id === result.claimedAssigneeUserId)
            ?.user ?? null
        updateConversation(conversationId, {
          assignedUserId: result.claimedAssigneeUserId,
          assignedUser: result.claimedAssigneeUser ?? claimedMember,
          assignedInboxTeamId: null,
          assignedInboxTeam: null,
        })
      }
      setTab("orders")
      setCart([])
      setShippingFee(0)
      setDiscount(0)
      setPrepaid(0)
      setNote("")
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
    submitting.current = false
  }
  const connected = status?.connected && status.isActive
  return (
    <Tabs
      className="flex h-full min-h-0 min-w-0 flex-col gap-0 overflow-hidden"
      onValueChange={(value) =>
        setTab(value as "information" | "orders" | "create")
      }
      value={tab}
    >
      <TabsList className="sticky top-0 z-10 h-11 w-full min-w-0 shrink-0 gap-1 overflow-x-auto rounded-none border-slate-200/80 border-b bg-white px-2 shadow-none dark:border-zinc-800 dark:bg-zinc-900 [&>div]:h-full [&>div]:w-full [&>div]:min-w-0 [&>div]:items-center [&>div]:gap-1">
        <TabsTrigger
          className="min-w-0 flex-1 truncate rounded-lg border-b-0 px-1.5 py-1.5 font-medium text-xs data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 data-[state=active]:shadow-none dark:data-[state=active]:bg-blue-950/60 dark:data-[state=active]:text-blue-300"
          value="information"
        >
          {t("informationTab")}
        </TabsTrigger>
        <TabsTrigger
          className="min-w-0 flex-1 truncate rounded-lg border-b-0 px-1.5 py-1.5 font-medium text-xs data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 data-[state=active]:shadow-none dark:data-[state=active]:bg-blue-950/60 dark:data-[state=active]:text-blue-300"
          value="orders"
        >
          {t("ordersTab")}
          {orderCount > 0 && (
            <Badge className="ml-1" variant="secondary">
              {orderCount}
            </Badge>
          )}
        </TabsTrigger>
        <TabsTrigger
          className="min-w-0 flex-1 truncate rounded-lg border-b-0 px-1.5 py-1.5 font-medium text-xs data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 data-[state=active]:shadow-none dark:data-[state=active]:bg-blue-950/60 dark:data-[state=active]:text-blue-300"
          title={t("createTab")}
          value="create"
        >
          {t("createTab")}
        </TabsTrigger>
      </TabsList>
      <TabsContent
        className="min-h-0 flex-1 overflow-y-auto px-3 py-3"
        value="information"
      >
        {typeof information === "function"
          ? information({
              orderCount,
              totalSpend:
                orders.reduce(
                  (sum, order) =>
                    sum +
                    (order.status === "cancelled" ? 0 : Number(order.total)),
                  0,
                ) +
                uniqueRemoteOrders.reduce(
                  (sum, order) => sum + Number(order.total),
                  0,
                ),
            })
          : information}
      </TabsContent>
      <TabsContent
        className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3"
        value="orders"
      >
        <h3 className="border-t pt-3 font-semibold text-sm">
          {t("historyTab", { count: orderCount })}
        </h3>
        {orderCount === 0 && (
          <p className="text-muted-foreground text-sm">{t("empty")}</p>
        )}
        {orders.map((order) => (
          <article
            className="space-y-2 overflow-hidden rounded-lg border bg-background p-2 text-sm"
            id={`inbox-order-${order.id}`}
            key={order.id}
          >
            {order.sellerName && (
              <p className="break-words text-xs">
                {ordersT("seller")}: {order.sellerName}
              </p>
            )}
            {conversation?.assignedUserId && (
              <p className="break-words text-xs">
                {ordersT("assignedStaff")}: {assigneeDisplayName(conversation)}
              </p>
            )}
            <div className="-mx-2 -mt-2 mb-2 flex items-center justify-between gap-2 bg-[#0B74E5] p-2 text-white">
              <strong className="break-all font-mono">
                #{order.externalOrderCode ?? order.id}
              </strong>
              <span className="text-xs">{order.channelType ?? channel}</span>
              <Button
                aria-label={t("copyLink")}
                className="size-6 text-white hover:bg-white/20"
                onClick={async () => {
                  try {
                    const url = new URL(window.location.href)
                    if (order.conversationId ?? conversationId) {
                      url.searchParams.set(
                        "conversationId",
                        order.conversationId ?? conversationId ?? "",
                      )
                    }
                    url.hash = `inbox-order-${order.id}`
                    await navigator.clipboard.writeText(url.toString())
                  } catch {
                    toast.error(t("error"))
                  }
                }}
                size="icon"
                variant="ghost"
              >
                <CopyIcon className="size-3" />
              </Button>
              <Badge className={statusColors[order.status]}>
                {t(order.status)}
              </Badge>
            </div>
            <div className="mb-2 flex flex-wrap gap-1">
              {order.source && <Badge variant="outline">{order.source}</Badge>}
              {order.shippingStatus && (
                <Badge variant="outline">{order.shippingStatus}</Badge>
              )}
              {order.reconciliationStatus && (
                <Badge variant="outline">{order.reconciliationStatus}</Badge>
              )}
            </div>
            <p className="inline-flex rounded-full bg-emerald-100 px-2 py-1 font-semibold text-emerald-900">
              {t("total")}: {money(order.total)} · {t("cod")}:{" "}
              {money(order.codAmount)}
            </p>
            <p>
              {order.items
                .map((i) => `${i.productName} x ${i.quantity}`)
                .join(", ")}
            </p>
            <div className="space-y-1 text-xs">
              <p>
                {t("name")}: {order.customerName}
              </p>
              <p>
                {t("phone")}: {order.customerPhone}
              </p>
              <p>
                {t("address")}: {order.customerAddress}
              </p>
              {order.note && (
                <p>
                  {t("note")}: {order.note}
                </p>
              )}
            </div>
            <time className="block text-muted-foreground text-xs">
              {new Date(order.createdAt).toLocaleString()}
            </time>
            {order.syncError && (
              <p className="text-destructive">{t("syncFailed")}</p>
            )}
            {qr.enabled && qr.bankBin && qr.accountNumber && (
              <div>
                <Button
                  onClick={() =>
                    setQrPreviewId(qrPreviewId === order.id ? null : order.id)
                  }
                  size="sm"
                  type="button"
                  variant="ghost"
                >
                  {p2("qrPreview")}
                </Button>
                {qrPreviewId === order.id && (
                  <Image
                    alt={p2("qrPreview")}
                    className="mx-auto max-w-full rounded border"
                    height={240}
                    src={buildVietQrUrl({
                      ...qr,
                      amount: Math.max(0, Number(order.codAmount)),
                      addInfo:
                        `${qr.notePrefix} ${order.externalOrderCode ?? order.id}`.trim(),
                    })}
                    unoptimized
                    width={200}
                  />
                )}
              </div>
            )}
            <div className="flex flex-wrap gap-1">
              <Button
                disabled={busy}
                onClick={() => reorder(order)}
                size="sm"
                type="button"
                variant="outline"
              >
                <RotateCcwIcon className="size-3" />
                {t("reorder")}
              </Button>
              {(order.status === "synced" || order.status === "pending_sync") &&
                conversationId && (
                  <Button
                    disabled={busy}
                    onClick={() =>
                      collision.guard(() => {
                        perform(() => confirmOrder(order))
                      })
                    }
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    <SendIcon className="size-3" />
                    {p2("sendQr")}
                  </Button>
                )}
              {(order.status === "failed" ||
                order.status === "pending_sync") && (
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
                  type="button"
                >
                  {t("retry")}
                </Button>
              )}
              {order.status !== "cancelled" && (
                <Button
                  disabled={busy}
                  onClick={() => setCancelId(order.id)}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  <BanIcon className="size-3" />
                  {t("cancel")}
                </Button>
              )}
            </div>
          </article>
        ))}
        {phone && (
          <section>
            <h4 className="text-sm">{t("remoteOrders")}</h4>
            <Button
              disabled={busy}
              onClick={() =>
                perform(async () => {
                  const result =
                    await client.integrationSmartSalesAPIs.customerOrders({
                      workspaceId,
                      phone,
                    })
                  if (activeContact.current === contact.id) {
                    setRemoteOrders(result.orders)
                  }
                })
              }
              size="sm"
              type="button"
              variant="outline"
            >
              {t("refresh")}
            </Button>
            {uniqueRemoteOrders.map((o) => (
              <article
                className="my-2 space-y-2 overflow-hidden rounded-lg border bg-background p-2 text-sm"
                key={o.id}
              >
                <div className="-mx-2 -mt-2 mb-2 flex items-center justify-between gap-2 bg-[#0B74E5] p-2 text-white">
                  <strong className="break-all font-mono">{o.code}</strong>
                  <Badge variant="outline">{o.status}</Badge>
                </div>
                <p>
                  {o.items
                    .map((item) => `${item.productName} × ${item.quantity}`)
                    .join(", ")}
                </p>
                <p>
                  {t("total")}: {money(o.total)} · {t("cod")}:{" "}
                  {money(o.moneyToCollect)}
                </p>
                <time>{new Date(o.createdAt).toLocaleString()}</time>
              </article>
            ))}
          </section>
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
                      client.inboxOrdersAPIs.cancel({
                        workspaceId,
                        orderId: id,
                      }),
                    )
                  }
                }}
              >
                {t("cancel")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </TabsContent>
      <TabsContent
        className="flex min-h-0 flex-1 flex-col overflow-hidden data-[state=inactive]:hidden"
        forceMount
        hidden={!open}
        value="create"
      >
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
          {!connected && (
            <p className="text-muted-foreground text-sm">
              {t("integrationUnavailable")}
            </p>
          )}
          {collision.banner}
          <label className="mb-3 block" htmlFor="order-seller">
            {ordersT("seller")}
          </label>
          <Select
            onValueChange={(userId) =>
              setSellerSelection({ key: sellerKey, userId })
            }
            value={sellerUserId}
          >
            <SelectTrigger aria-label={ordersT("seller")} id="order-seller">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {members
                .filter((member) => member.user)
                .map((member) => (
                  <SelectItem key={member.user.id} value={member.user.id}>
                    {member.user.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          <form
            id="inbox-create-order"
            onKeyDownCapture={(event) => {
              if (event.nativeEvent.isComposing || event.key === "Process") {
                return
              }
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                event.preventDefault()
                collision.guard(() => {
                  submit()
                })
              }
            }}
            onSubmit={(event) => {
              event.preventDefault()
              collision.guard(submit)
            }}
          >
            <fieldset className="min-w-0 space-y-3" disabled={busy}>
              <div className="space-y-3">
                <div className="space-y-3">
                  <label className="block" htmlFor="order-warehouse">
                    {t("warehouse")}
                    <Select
                      disabled={busy}
                      onValueChange={(value) => {
                        setWarehouseId(value)
                        setProducts([])
                        setCart([])
                      }}
                      value={warehouseId}
                    >
                      <SelectTrigger
                        aria-label={t("warehouse")}
                        className="w-full"
                        id="order-warehouse"
                      >
                        <SelectValue placeholder={t("warehouse")} />
                      </SelectTrigger>
                      <SelectContent>
                        {warehouses.map((w) => (
                          <SelectItem key={w.id} value={w.id}>
                            {w.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </label>
                  <h4 className="font-semibold">{t("customer")}</h4>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block" htmlFor={"ssm-order-1"}>
                      {t("name")}
                      <Input
                        autoComplete="name"
                        id={"ssm-order-1"}
                        maxLength={200}
                        onChange={(e) => setName(e.target.value)}
                        value={name}
                      />
                    </label>
                    <label className="block" htmlFor={"ssm-order-2"}>
                      {t("phone")}
                      <Input
                        autoComplete="tel"
                        id={"ssm-order-2"}
                        maxLength={40}
                        onChange={(e) => setPhone(e.target.value)}
                        type="tel"
                        value={phone}
                      />
                    </label>
                  </div>
                  {customerCount !== null && (
                    <Badge
                      className={
                        customerCount > 0
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-muted text-muted-foreground"
                      }
                    >
                      {customerCount > 0
                        ? t("returningCustomer", { count: customerCount })
                        : t("newCustomer")}
                    </Badge>
                  )}
                  <div className="flex flex-wrap gap-1">
                    {hints.phones
                      .filter((hint) => {
                        const norm = (v: string) => {
                          const d = v.replace(/\D/g, "")
                          return d.startsWith("84") ? `0${d.slice(2)}` : d
                        }
                        return norm(hint) !== norm(phone)
                      })
                      .map((hint) => (
                        <Button
                          key={hint}
                          onClick={() => setPhone(hint)}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          + {hint}
                        </Button>
                      ))}
                  </div>
                  <label className="block" htmlFor={"ssm-order-3"}>
                    {t("address")}
                    <Textarea
                      autoComplete="street-address"
                      id={"ssm-order-3"}
                      maxLength={2000}
                      onChange={(e) => setAddress(e.target.value)}
                      rows={2}
                      value={address}
                    />
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {hints.addresses
                      .filter(
                        (hint) =>
                          hint.trim().toLocaleLowerCase("vi") !==
                          address.trim().toLocaleLowerCase("vi"),
                      )
                      .map((hint) => (
                        <Button
                          className="h-auto max-w-full whitespace-normal text-left"
                          key={hint}
                          onClick={() => setAddress(hint)}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          {hint}
                        </Button>
                      ))}
                  </div>
                  <label className="relative block" htmlFor={"ssm-order-4"}>
                    <SearchIcon className="absolute bottom-2 left-2 size-4 text-muted-foreground" />
                    {t("search")}
                    <Input
                      className="px-8"
                      id={"ssm-order-4"}
                      maxLength={200}
                      onChange={(e) => setQuery(e.target.value)}
                      value={query}
                    />
                    {query && (
                      <Button
                        aria-label={t("clearSearch")}
                        className="absolute right-0 bottom-0"
                        onClick={() => setQuery("")}
                        size="icon"
                        type="button"
                        variant="ghost"
                      >
                        <XIcon className="size-4" />
                      </Button>
                    )}
                  </label>
                  <Button
                    aria-pressed={inStockOnly}
                    onClick={() => setInStockOnly((value) => !value)}
                    size="sm"
                    type="button"
                    variant={inStockOnly ? "secondary" : "outline"}
                  >
                    {ordersT("inStockOnly")}
                  </Button>
                  <div className="max-h-64 space-y-1 overflow-y-auto">
                    {visibleProducts.map((p) => (
                      <button
                        className="flex w-full justify-between rounded border p-2 text-left text-sm disabled:opacity-50"
                        disabled={
                          busy ||
                          p.stock < 1 ||
                          (cart.find((i) => i.id === p.id)?.quantity ?? 0) >=
                            p.stock
                        }
                        key={p.id}
                        onClick={() =>
                          setCart((items) =>
                            items.some((i) => i.id === p.id)
                              ? items.map((i) =>
                                  i.id === p.id
                                    ? {
                                        ...i,
                                        quantity: Math.min(
                                          p.stock,
                                          i.quantity + 1,
                                        ),
                                      }
                                    : i,
                                )
                              : [
                                  ...items,
                                  {
                                    ...p,
                                    quantity: 1,
                                    unitPrice: Number(p.price),
                                  },
                                ],
                          )
                        }
                        type="button"
                      >
                        <span>
                          {p.name}
                          <small className="block">
                            <Badge className="font-mono" variant="outline">
                              {p.sku}
                            </Badge>{" "}
                            {p.unit} · {money(p.price)}
                          </small>
                        </span>
                        <span className="flex flex-col items-end gap-1">
                          <Badge className={stockColor(p.stock, p.minStock)}>
                            {t("stock", { count: p.stock })}
                          </Badge>
                          {cart.find((i) => i.id === p.id) && (
                            <Badge variant="outline">
                              ×{cart.find((i) => i.id === p.id)?.quantity}
                            </Badge>
                          )}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-3">
                  <h4 className="font-semibold">{t("cart")}</h4>
                  {cart.map((item) => (
                    <div className="space-y-2 rounded border p-2" key={item.id}>
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 break-words">
                          {item.name}{" "}
                          <Badge className="font-mono" variant="outline">
                            {item.sku}
                          </Badge>
                        </p>
                        <Button
                          aria-label={t("remove")}
                          className="size-8 shrink-0 p-0"
                          onClick={() =>
                            setCart(cart.filter((i) => i.id !== item.id))
                          }
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          <TrashIcon className="size-4" />
                        </Button>
                      </div>
                      <div className="flex flex-wrap items-end gap-2">
                        <div className="flex shrink-0 items-end gap-1">
                          <Button
                            aria-label={t("decreaseQuantity")}
                            className="size-8 shrink-0"
                            disabled={item.quantity <= 1}
                            onClick={() =>
                              setCart((items) =>
                                items.map((i) =>
                                  i.id === item.id
                                    ? { ...i, quantity: i.quantity - 1 }
                                    : i,
                                ),
                              )
                            }
                            size="icon"
                            type="button"
                            variant="outline"
                          >
                            <MinusIcon />
                          </Button>
                          <label
                            className="w-12 shrink-0"
                            htmlFor={`ssm-order-5-${item.id}`}
                          >
                            {t("quantity")}
                            <Input
                              className="w-12 px-1"
                              id={`ssm-order-5-${item.id}`}
                              max={item.stock}
                              min={1}
                              onChange={(e) =>
                                setCart(
                                  cart.map((i) =>
                                    i.id === item.id
                                      ? {
                                          ...i,
                                          quantity: Number(e.target.value),
                                        }
                                      : i,
                                  ),
                                )
                              }
                              type="number"
                              value={item.quantity}
                            />
                          </label>
                          <Button
                            aria-label={t("increaseQuantity")}
                            className="size-8 shrink-0"
                            disabled={item.quantity >= item.stock}
                            onClick={() =>
                              setCart((items) =>
                                items.map((i) =>
                                  i.id === item.id
                                    ? { ...i, quantity: i.quantity + 1 }
                                    : i,
                                ),
                              )
                            }
                            size="icon"
                            type="button"
                            variant="outline"
                          >
                            <PlusIcon />
                          </Button>
                        </div>
                        <label
                          className="min-w-24 flex-1"
                          htmlFor={`ssm-order-6-${item.id}`}
                        >
                          {t("price")}
                          <Input
                            className="w-full px-2"
                            id={`ssm-order-6-${item.id}`}
                            min={0}
                            onChange={(e) =>
                              setCart(
                                cart.map((i) =>
                                  i.id === item.id
                                    ? {
                                        ...i,
                                        unitPrice: Number.isFinite(
                                          e.target.valueAsNumber,
                                        )
                                          ? e.target.valueAsNumber
                                          : 0,
                                      }
                                    : i,
                                ),
                              )
                            }
                            type="number"
                            value={
                              Number.isFinite(item.unitPrice)
                                ? item.unitPrice
                                : 0
                            }
                          />
                        </label>

                        <p className="ml-auto max-w-24 shrink-0 break-words text-right font-medium text-xs tabular-nums">
                          {money(item.quantity * item.unitPrice)}
                        </p>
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
                        <span className="flex items-center justify-between">
                          {t(f.key)}
                          {f.key === "shipping" && (
                            <Button
                              onClick={() => setShippingFee(0)}
                              size="sm"
                              type="button"
                              variant="ghost"
                            >
                              {t("freeship")}
                            </Button>
                          )}
                          {f.key === "prepaid" && (
                            <Button
                              onClick={() => setPrepaid(Math.max(0, total))}
                              size="sm"
                              type="button"
                              variant="ghost"
                            >
                              {t("paidInFull")}
                            </Button>
                          )}
                        </span>
                        <Input
                          id={`ssm-order-7-${f.key}`}
                          min={0}
                          onChange={(e) => f.set(Number(e.target.value))}
                          type="number"
                          value={f.value}
                        />
                      </label>
                    ))}
                    <Separator />
                    <p className="flex justify-between font-semibold tabular-nums">
                      {t("total")}: {money(total)}
                    </p>
                    <p className="font-bold text-emerald-600 text-lg tabular-nums">
                      {t("cod")}: {money(total - prepaid)}
                    </p>
                  </div>
                  <label className="block" htmlFor={"ssm-order-8"}>
                    {t("note")}
                    <Input
                      id={"ssm-order-8"}
                      maxLength={4000}
                      onChange={(e) => setNote(e.target.value)}
                      value={note}
                    />
                  </label>
                  <label className="flex gap-2" htmlFor="order-confirmation">
                    <Checkbox
                      checked={sendConfirmation}
                      disabled={!conversationId}
                      id="order-confirmation"
                      onCheckedChange={(checked) =>
                        setSendConfirmation(checked === true)
                      }
                    />
                    {t("sendConfirmation")}
                  </label>
                  {!valid && cart.length > 0 && (
                    <p className="text-destructive text-sm">{t("invalid")}</p>
                  )}
                </div>
              </div>
            </fieldset>
          </form>
        </div>
        <div
          className="shrink-0 border-t bg-background px-3 py-2.5"
          data-order-footer="true"
        >
          <div className="mb-2 flex justify-between gap-2 font-semibold text-sm tabular-nums">
            <span>
              {t("total")}: {money(total)}
            </span>
            <span className="text-blue-700 dark:text-blue-300">
              {t("cod")}: {money(total - prepaid)}
            </span>
          </div>
          <Button
            className="w-full bg-blue-600 text-white hover:bg-blue-700"
            disabled={!connected || busy || !valid}
            form="inbox-create-order"
            type="submit"
          >
            {t("createWithCod", { cod: money(total - prepaid) })}
          </Button>
        </div>
      </TabsContent>
    </Tabs>
  )
}
