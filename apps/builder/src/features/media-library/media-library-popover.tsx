"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@chatbotx.io/ui/components/ui/popover"
import { CheckIcon, ImageIcon, Trash2Icon } from "lucide-react"
import Image from "next/image"
import { useTranslations } from "next-intl"
import { useEffect, useId, useRef, useState } from "react"
import { toast } from "sonner"
import { createMediaAssetAction } from "./actions/create-media-asset.action"
import { deleteMediaAssetAction } from "./actions/delete-media-asset.action"
import { listMediaAssetsAction } from "./actions/list-media-assets.action"
import { uploadMediaImageAction } from "./actions/upload-media-image.action"

const categories = ["price_list", "product", "spec", "general"] as const
type Assets = NonNullable<
  NonNullable<Awaited<ReturnType<typeof listMediaAssetsAction>>>["data"]
>
export function MediaLibraryPopover({
  workspaceId,
  disabled = false,
  onSendImages,
}: {
  workspaceId: string
  disabled?: boolean
  onSendImages: (urls: string[]) => Promise<boolean> | boolean | undefined
}) {
  const t = useTranslations("inboxWave3a")
  const uploadId = useId()
  const [open, setOpen] = useState(false)
  const [category, setCategory] = useState("all")
  const [uploadCategory, setUploadCategory] = useState("general")
  const [name, setName] = useState("")
  const [search, setSearch] = useState("")
  const [assets, setAssets] = useState<Assets>([])
  const [selected, setSelected] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const scopeRef = useRef(workspaceId)
  scopeRef.current = workspaceId
  // biome-ignore lint/correctness/useExhaustiveDependencies: workspace changes clear selections.
  useEffect(() => {
    setSelected({})
    setAssets([])
  }, [workspaceId])
  // biome-ignore lint/correctness/useExhaustiveDependencies: refresh explicitly reloads server data.
  useEffect(() => {
    if (!open || disabled) {
      return
    }
    let live = true
    setLoading(true)
    setError(false)
    setAssets([])
    const timer = setTimeout(() => {
      listMediaAssetsAction
        .bind(
          null,
          workspaceId,
        )({ category: category === "all" ? undefined : category, search })
        .then((result) => {
          if (!live) {
            return
          }
          if (!result?.data) {
            throw new Error("Media unavailable")
          }
          setAssets(result.data)
        })
        .catch(() => {
          if (live) {
            setError(true)
          }
        })
        .finally(() => {
          if (live) {
            setLoading(false)
          }
        })
    }, 200)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [workspaceId, category, search, open, disabled, refresh])
  async function upload(file: File) {
    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
      toast.error(t("imageLimit"))
      return
    }
    setBusy(true)
    try {
      const uploaded = await uploadMediaImageAction.bind(
        null,
        workspaceId,
      )({ file })
      if (!uploaded?.data) {
        throw new Error("Upload failed")
      }
      const created = await createMediaAssetAction.bind(
        null,
        workspaceId,
      )({
        name: name.trim() || file.name,
        category: uploadCategory,
        url: uploaded.data.url,
        mimeType: file.type,
        size: file.size,
      })
      if (!created?.data) {
        throw new Error("Create failed")
      }
      if (scopeRef.current !== workspaceId) {
        return
      }
      setName("")
      setRefresh((value) => value + 1)
    } catch {
      toast.error(t("error"))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Popover
      onOpenChange={(value) => {
        setOpen(value)
        if (!value) {
          setSelected({})
        }
      }}
      open={open}
    >
      <PopoverTrigger asChild>
        <Button
          aria-label={t("mediaLibrary")}
          disabled={disabled}
          size="icon"
          title={t("mediaLibrary")}
          type="button"
          variant="ghost"
        >
          <ImageIcon className="size-5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-80 max-w-[calc(100vw-2rem)] space-y-3 border-slate-200 bg-white sm:w-96"
        side="top"
      >
        <p className="font-medium text-sm">{t("mediaLibrary")}</p>
        <div
          aria-label={t("category")}
          className="flex flex-wrap gap-1"
          role="tablist"
        >
          {(["all", ...categories] as const).map((value) => (
            <Button
              aria-selected={category === value}
              key={value}
              onClick={() => setCategory(value)}
              role="tab"
              size="sm"
              type="button"
              variant={category === value ? "default" : "ghost"}
            >
              {t(`categoryNames.${value}`)}
            </Button>
          ))}
        </div>
        <Input
          aria-label={t("searchMedia")}
          maxLength={200}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("searchMedia")}
          value={search}
        />
        <div className="grid grid-cols-2 gap-2">
          <Input
            aria-label={t("imageName")}
            maxLength={200}
            onChange={(event) => setName(event.target.value)}
            placeholder={t("imageName")}
            value={name}
          />
          <select
            aria-label={t("uploadCategory")}
            className="min-w-0 rounded border border-slate-200 px-2 text-sm"
            onChange={(event) => setUploadCategory(event.target.value)}
            value={uploadCategory}
          >
            {categories.map((value) => (
              <option key={value} value={value}>
                {t(`categoryNames.${value}`)}
              </option>
            ))}
          </select>
        </div>
        <label className="block text-slate-700 text-xs" htmlFor={uploadId}>
          {t("uploadImage")}
          <Input
            accept="image/*"
            aria-label={t("uploadImage")}
            disabled={busy}
            id={uploadId}
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ""
              if (file) {
                upload(file)
              }
            }}
            type="file"
          />
        </label>
        <div
          aria-busy={loading || busy}
          className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto"
        >
          {loading && (
            <p className="col-span-3 text-slate-600 text-xs" role="status">
              {t("loading")}
            </p>
          )}
          {error && (
            <p className="col-span-3 text-rose-700 text-xs" role="alert">
              {t("error")}
            </p>
          )}
          {!(loading || error || assets.length) && (
            <p className="col-span-3 text-slate-600 text-xs">{t("noMedia")}</p>
          )}
          {assets.map((asset) => (
            <div className="relative min-w-0" key={asset.id}>
              <button
                aria-label={t("selectImage", { name: asset.name })}
                aria-pressed={!!selected[asset.id]}
                className={`w-full overflow-hidden rounded-lg border ${selected[asset.id] ? "border-blue-600 ring-1 ring-blue-600" : "border-slate-200"}`}
                disabled={busy}
                onClick={() =>
                  setSelected((current) => {
                    const next = { ...current }
                    if (next[asset.id]) {
                      delete next[asset.id]
                    } else if (Object.keys(next).length < 6) {
                      next[asset.id] = asset.url
                    }
                    return next
                  })
                }
                type="button"
              >
                <Image
                  alt={asset.name}
                  className="h-20 w-full object-cover"
                  height={80}
                  src={asset.url}
                  unoptimized
                  width={96}
                />
                <span className="block truncate px-1 text-xs">
                  {asset.name}
                </span>
                {!!selected[asset.id] && (
                  <CheckIcon className="absolute top-1 left-1 size-5 rounded-full bg-blue-600 p-0.5 text-white" />
                )}
              </button>
              <Button
                aria-label={t("deleteImage", { name: asset.name })}
                className="absolute top-1 right-1 size-6 bg-white text-rose-700"
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  try {
                    const result = await deleteMediaAssetAction.bind(
                      null,
                      workspaceId,
                    )({ assetId: asset.id })
                    if (!result?.data) {
                      throw new Error("Delete failed")
                    }
                    setSelected((current) => {
                      const next = { ...current }
                      delete next[asset.id]
                      return next
                    })
                    setRefresh((value) => value + 1)
                  } catch {
                    toast.error(t("error"))
                  } finally {
                    setBusy(false)
                  }
                }}
                size="icon"
                type="button"
                variant="outline"
              >
                <Trash2Icon className="size-3" />
              </Button>
            </div>
          ))}
        </div>
        <Button
          className="w-full bg-blue-600 text-white hover:bg-blue-700"
          disabled={busy || !Object.keys(selected).length}
          onClick={async () => {
            setBusy(true)
            try {
              const sent = await onSendImages(Object.values(selected))
              if (sent !== false) {
                setSelected({})
                setOpen(false)
              }
            } catch {
              toast.error(t("error"))
            } finally {
              setBusy(false)
            }
          }}
          type="button"
        >
          {t("sendImages", { count: Object.keys(selected).length })}
        </Button>
      </PopoverContent>
    </Popover>
  )
}
