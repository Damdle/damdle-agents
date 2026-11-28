import { Icon, type IconName } from "./icons/icon";

type Tone = "success" | "warning" | "error" | "info";

const STYLES: Record<Tone, { box: string; icon: IconName; label: string }> = {
  success: { box: "bg-success-bg text-success", icon: "success", label: "Done" },
  warning: { box: "bg-warning-bg text-warning", icon: "warning", label: "Warning" },
  error: { box: "bg-error-bg text-error", icon: "error", label: "Error" },
  info: { box: "bg-info-bg text-info", icon: "info", label: "Note" },
};

/** Status message in semantic colours, always paired with an icon and hidden label. */
export function Notice({ tone, children, className = "" }: { tone: Tone; children: React.ReactNode; className?: string }) {
  const { box, icon, label } = STYLES[tone];
  return (
    <div role={tone === "error" || tone === "warning" ? "alert" : "status"} className={`flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm ${box} ${tone === "success" ? "animate-settle" : ""} ${className}`}>
      <Icon name={icon} className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="sr-only">{label}: </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
