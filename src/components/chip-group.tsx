import type { Option } from "@/lib/taxonomy";

export function ChipGroup({
  name,
  legend,
  hint,
  options,
  selected = [],
}: {
  name: string;
  legend: string;
  hint?: string;
  options: (Option | string)[];
  selected?: string[];
}) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-ink">{legend}</legend>
      {hint && <p className="mt-0.5 text-xs text-charcoal/65">{hint}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((o) => {
          const value = typeof o === "string" ? o : o.value;
          const label = typeof o === "string" ? o : o.label;
          return (
            <label key={value} className="relative cursor-pointer">
              <input
                type="checkbox"
                name={name}
                value={value}
                defaultChecked={selected.includes(value)}
                className="peer sr-only"
              />
              <span className="inline-block rounded-xl border border-line/20 bg-surface px-4 py-2 text-sm font-semibold text-ink transition peer-checked:border-forest peer-checked:bg-forest peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-river">
                {label}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
