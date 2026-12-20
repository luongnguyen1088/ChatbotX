import type { FileWithPreview } from "@chatbotx.io/filesystem"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { XCircleIcon } from "lucide-react"
import Image from "next/image"
import { useTranslations } from "next-intl"
import { useImperativeHandle } from "react"
import { useDropzone } from "react-dropzone"
import { Controller, useFormContext } from "react-hook-form"

export const FileUploadPreview = ({
  ref,
  maxFiles = 10,
}: {
  maxFiles?: number
} & {
  ref: React.RefObject<unknown>
}) => {
  const t = useTranslations()
  const { control, setValue, getValues } = useFormContext()

  const { getRootProps, getInputProps, open } = useDropzone({
    noClick: true,
    maxFiles,
    maxSize: 5 * 1024 * 1024,
    multiple: maxFiles > 1,
    noKeyboard: true,
    onDrop: (acceptedFiles) => {
      const remaining = Math.max(
        0,
        maxFiles - (getValues("files") ?? []).length,
      )
      const incoming = acceptedFiles
        .slice(0, remaining)
        .map((file) =>
          Object.assign(file, { preview: URL.createObjectURL(file) }),
        )
      setValue(
        "files",
        maxFiles > 1 ? [...(getValues("files") ?? []), ...incoming] : incoming,
        { shouldValidate: true },
      )
    },
  })

  useImperativeHandle(ref, () => ({
    openFileDialog: open,
  }))

  const onRemoveChooseFile = (preview: string) => {
    const files: FileWithPreview[] = getValues("files")
    const filteredFiles = files.filter((file) => file.preview !== preview)
    setValue("files", filteredFiles, { shouldValidate: true })
  }

  const thumbs = (getValues("files") ?? []).map((file: FileWithPreview) => (
    <div className="relative rounded-md border" key={file.preview}>
      <div className="max-w-36 overflow-hidden rounded-md">
        {file.type.startsWith("image") ? (
          <Image
            alt={t("fields.file.label")}
            className="h-16 w-auto"
            height={64}
            onLoad={() => {
              if (maxFiles === 1) {
                URL.revokeObjectURL(file.preview)
              }
            }}
            src={file.preview}
            width={64}
          />
        ) : (
          <div className="truncate bg-white px-2 py-1 text-sm">{file.name}</div>
        )}
      </div>

      <Button
        aria-label={t("inboxPass2.removeImage")}
        className="absolute -top-2 -right-2 h-auto rounded-full bg-white p-0 px-0 dark:bg-neutral-600"
        onClick={() => onRemoveChooseFile(file.preview)}
        type="button"
        variant="ghost"
      >
        <XCircleIcon />
      </Button>
    </div>
  ))

  // useEffect(() => {
  //   // Make sure to revoke the data uris to avoid memory leaks, will run on unmount
  //   // biome-ignore lint/complexity/noForEach: wip
  //   return () => files.forEach((file) => URL.revokeObjectURL(file.preview))
  // }, [files])

  return (
    <section className="dropzone-container">
      <Controller
        control={control}
        name="files"
        render={() => (
          <div {...getRootProps()}>
            <input {...getInputProps()} />
          </div>
        )}
      />
      <aside className="flex min-w-0 flex-wrap items-center gap-2">
        {thumbs.length > 1 && (
          <span className="text-slate-600 text-xs tabular-nums">
            {t("inboxWave3a.selectedFiles", { count: thumbs.length })}
          </span>
        )}
        {thumbs}
      </aside>
    </section>
  )
}
