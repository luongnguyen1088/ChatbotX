"use client"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@chatbotx.io/ui/components/ui/dialog"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import Image from "next/image"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { listMediaAssetsAction } from "@/features/media-library/actions/list-media-assets.action"
import { uploadMediaImageAction } from "@/features/media-library/actions/upload-media-image.action"
export function MediaPicker({
  workspaceId,
  value,
  onChange,
  max = 1,
}: {
  workspaceId: string
  value: string[]
  onChange: (value: string[]) => void
  max?: number
}) {
  const t = useTranslations("tagFollowups")
  const [open, setOpen] = useState(false)
  const [assets, setAssets] = useState<
    Array<{ id: string; name: string; url: string }>
  >([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const add = (url: string) => {
    onChange([...new Set([...value, url])].slice(0, max))
    setOpen(false)
  }
  const browse = async () => {
    setBusy(true)
    setError(false)
    try {
      const result = await listMediaAssetsAction.bind(null, workspaceId)({})
      if (result?.data) {
        setAssets(result.data)
        setOpen(true)
      } else {
        setError(true)
      }
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  const upload = async (file: File) => {
    setBusy(true)
    setError(false)
    try {
      const result = await uploadMediaImageAction.bind(
        null,
        workspaceId,
      )({ file })
      if (result?.data) {
        add(result.data.url)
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
    <div className="space-y-2">
      <p>{t("image")}</p>
      <div className="flex flex-wrap gap-2">
        {value.map((url, index) => (
          <div key={url}>
            <Image
              alt={t("image")}
              className="h-20 w-20 rounded border object-cover"
              height={96}
              src={url}
              unoptimized
              width={96}
            />
            <Button
              onClick={() => onChange(value.filter((_, i) => i !== index))}
              size="sm"
              type="button"
              variant="outline"
            >
              {t("remove")}
            </Button>
          </div>
        ))}
      </div>
      {value.length < max && (
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={busy}
            onClick={browse}
            type="button"
            variant="outline"
          >
            {t("chooseImage")}
          </Button>
          <label className="text-sm" htmlFor="tag-followups-upload">
            {t("upload")}
            <Input
              accept="image/*"
              aria-label={t("upload")}
              disabled={busy}
              id="tag-followups-upload"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) {
                  upload(file)
                }
                event.target.value = ""
              }}
              type="file"
            />
          </label>
        </div>
      )}
      {error && <p role="alert">{t("error")}</p>}
      <Dialog onOpenChange={setOpen} open={open}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("chooseImage")}</DialogTitle>
          </DialogHeader>
          <div className="grid max-h-80 grid-cols-3 gap-2 overflow-auto">
            {assets.map((asset) => (
              <button
                key={asset.id}
                onClick={() => add(asset.url)}
                type="button"
              >
                <Image
                  alt={asset.name}
                  className="h-24 w-full object-cover"
                  height={96}
                  src={asset.url}
                  unoptimized
                  width={96}
                />
                {asset.name}
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
