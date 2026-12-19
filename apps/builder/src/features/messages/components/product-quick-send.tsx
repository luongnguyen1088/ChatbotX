"use client"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@chatbotx.io/ui/components/ui/popover"
import { ShoppingBagIcon } from "lucide-react"
import Image from "next/image"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"
import { client } from "@/lib/orpc/orpc"

type Product = Awaited<
  ReturnType<typeof client.integrationSmartSalesAPIs.catalog>
>["products"][number]
export function ProductQuickSend({
  workspaceId,
  disabled,
  onSend,
}: {
  workspaceId: string
  disabled: boolean
  onSend: (text: string, imageUrl?: string | null) => void
}) {
  const t = useTranslations("inboxPass2")
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (!open) {
      return
    }
    let live = true
    setLoading(true)
    const timer = setTimeout(() => {
      client.integrationSmartSalesAPIs
        .catalog({ workspaceId, query })
        .then((data) => {
          if (live) {
            setProducts(data.products)
          }
        })
        .catch(() => {
          if (live) {
            setProducts([])
          }
        })
        .finally(() => {
          if (live) {
            setLoading(false)
          }
        })
    }, 250)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [open, workspaceId, query])
  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger asChild>
        <Button
          aria-label={t("products")}
          disabled={disabled}
          size="icon"
          type="button"
          variant="ghost"
        >
          <ShoppingBagIcon className="size-5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[min(22rem,calc(100vw-2rem))] space-y-2"
        side="top"
      >
        <Input
          aria-label={t("productSearch")}
          maxLength={200}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("productSearch")}
          value={query}
        />
        <div aria-busy={loading} className="max-h-64 overflow-y-auto">
          {!loading && products.length === 0 && (
            <p className="p-2 text-muted-foreground text-sm">
              {t("noProducts")}
            </p>
          )}
          {products.map((product) => (
            <Button
              className="h-auto w-full min-w-0 justify-start gap-2 whitespace-normal text-left"
              disabled={loading}
              key={product.id}
              onClick={() => {
                onSend(
                  t("productCard", {
                    name: product.name,
                    price: new Intl.NumberFormat("vi-VN", {
                      style: "currency",
                      currency: "VND",
                    }).format(Number(product.price)),
                    stock: product.stock,
                  }),
                  product.imageUrl,
                )
                setOpen(false)
              }}
              type="button"
              variant="ghost"
            >
              {product.imageUrl && (
                <Image
                  alt={product.name}
                  className="size-9 rounded object-cover"
                  height={36}
                  src={product.imageUrl}
                  unoptimized
                  width={36}
                />
              )}
              <span className="min-w-0">
                <span className="block break-words">{product.name}</span>
                <span className="block text-muted-foreground text-xs">
                  {new Intl.NumberFormat("vi-VN", {
                    style: "currency",
                    currency: "VND",
                  }).format(Number(product.price))}{" "}
                  / {product.stock}
                </span>
              </span>
            </Button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
