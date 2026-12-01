"use client";
import { useState, type ComponentProps } from "react";
import { Input } from "./ui";

/** Format a typed amount with thousands separators: "200000000" -> "200,000,000". */
export function formatMoneyInput(raw: string): string {
  // A letter O typed by mistake is treated as zero; anything else that is not a digit is dropped.
  const digits = raw.replace(/[oO]/g, "0").replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** TZS amount input that shows commas while typing. The server parses commas away. */
export function MoneyInput({ defaultValue, ...p }: Omit<ComponentProps<"input">, "defaultValue" | "value" | "onChange"> & { defaultValue?: string | number | null }) {
  const [value, setValue] = useState(() =>
    defaultValue === null || defaultValue === undefined || defaultValue === "" ? "" : formatMoneyInput(String(Math.round(Number(defaultValue)))),
  );
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted">TZS</span>
      <Input {...p} type="text" inputMode="numeric" autoComplete="off" value={value}
        onChange={(e) => setValue(formatMoneyInput(e.target.value))} className="pl-12 tabular-nums" />
    </div>
  );
}
