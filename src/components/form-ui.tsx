import { Notice } from "./notice";
import type { ComponentProps } from "react";

export const inputClass =
  "mt-1.5 w-full rounded-xl border border-line/20 bg-surface px-4 py-3 text-sm outline-none focus:border-ink focus:ring-2 focus:ring-river/40";

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-sm font-semibold text-ink">
      {label}
      {hint && <span className="ml-2 text-xs font-normal text-charcoal/65">{hint}</span>}
      {children}
    </label>
  );
}

export function TextInput(props: ComponentProps<"input">) {
  return <input {...props} className={inputClass} />;
}

export function TextArea(props: ComponentProps<"textarea">) {
  return <textarea rows={4} {...props} className={inputClass} />;
}

export function Select({
  options,
  placeholder,
  ...props
}: ComponentProps<"select"> & { options: { value: string; label: string }[]; placeholder?: string }) {
  return (
    <select {...props} className={inputClass}>
      {placeholder && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function FormMessage({ error, message }: { error?: string; message?: string }) {
  if (error) return <Notice tone="error">{error}</Notice>;
  if (message) return <Notice tone="success">{message}</Notice>;
  return null;
}
