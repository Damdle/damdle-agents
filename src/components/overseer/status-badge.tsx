import { Icon, type IconName } from "@/components/icons/icon";

type Tone = "success" | "warning" | "error" | "info";

const STYLES: Record<Tone, { box: string; icon: IconName }> = {
  success: { box: "bg-success-bg text-success", icon: "success" },
  warning: { box: "bg-warning-bg text-warning", icon: "warning" },
  error: { box: "bg-error-bg text-error", icon: "error" },
  info: { box: "bg-info-bg text-info", icon: "info" },
};

/** A status in words and an icon, in a semantic colour. Colour alone never carries the meaning. */
export function StatusBadge({ tone, label }: { tone: Tone; label: string }) {
  const { box, icon } = STYLES[tone];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${box}`}>
      <Icon name={icon} className="h-3.5 w-3.5" />
      {label}
    </span>
  );
}
