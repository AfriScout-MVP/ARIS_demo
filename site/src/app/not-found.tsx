"use client";

import Link from "next/link";
import { MarkTile } from "@/components/icons/Mark";
import { buttonClass } from "@/components/ui";
import { useT } from "@/lib/i18n/LocaleProvider";

/** A 404 that reads as part of the product: the pitch diagonal, one line, one way out. */
export default function NotFound() {
  const t = useT();
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md">
        <MarkTile size={44} />
        <p className="board mt-8 text-7xl leading-none text-chalk-faint">404</p>
        <h1 className="mt-3 text-3xl font-extrabold text-chalk">{t("common.lost")}</h1>
        <p className="mt-2 text-chalk-dim">{t("common.lostBody")}</p>
        <Link
          href="/"
          className={buttonClass({ variant: "primary", className: "mt-6" })}
        >
          {t("common.lostHome")}
        </Link>
      </div>
    </main>
  );
}
