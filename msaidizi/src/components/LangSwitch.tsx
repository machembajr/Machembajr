import { getLocale } from "next-intl/server";
import { setLocale } from "@/app/actions/locale";
import { cx } from "./ui";

export async function LangSwitch() {
  const locale = await getLocale();
  return (
    <form action={setLocale} className="inline-flex rounded-full border border-line bg-white p-0.5 text-xs font-semibold">
      {(["sw", "en"] as const).map((l) => (
        <button
          key={l}
          name="locale"
          value={l}
          aria-pressed={locale === l}
          className={cx("min-h-8 rounded-full px-3", locale === l ? "bg-brand text-white" : "text-muted")}
        >
          {l === "sw" ? "Kiswahili" : "English"}
        </button>
      ))}
    </form>
  );
}
