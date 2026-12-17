import Link from "next/link"
import { getTranslations } from "next-intl/server"
import type { ReactNode } from "react"

export async function LegalPage({
  title,
  intro,
  children,
}: {
  title: string
  intro: string
  children: ReactNode
}) {
  const t = await getTranslations("legalPages")
  return (
    <main className="min-h-screen bg-background px-6 py-12 text-foreground sm:py-20">
      <div className="mx-auto max-w-3xl">
        <a className="font-semibold text-lg" href="https://chat.claro.vn">
          {t("brand")}
        </a>
        <article className="mt-8 rounded-lg border border-border bg-card p-6 sm:p-10">
          <h1 className="font-semibold text-3xl tracking-tight">{title}</h1>
          <p className="mt-6 text-muted-foreground leading-7">{intro}</p>
          <div className="mt-10 space-y-8">{children}</div>
        </article>
        <footer className="mt-8 space-y-6 text-sm">
          <nav
            aria-label={t("navigation")}
            className="flex flex-wrap gap-6 underline underline-offset-4"
          >
            <Link href="/privacy">{t("privacy.title")}</Link>
            <Link href="/terms">{t("terms.title")}</Link>
            <Link href="/data-deletion">{t("deletion.title")}</Link>
          </nav>
          <a
            className="inline-block underline underline-offset-4"
            href="mailto:support@claro.vn"
          >
            {t("contact")}
          </a>
        </footer>
      </div>
    </main>
  )
}

export function LegalSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section>
      <h2 className="font-semibold text-xl">{title}</h2>
      <div className="mt-3 text-muted-foreground leading-7">{children}</div>
    </section>
  )
}
