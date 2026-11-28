"use client";

import { useActionState } from "react";
import { reportContent, type ReportState } from "@/app/report-actions";
import { Button } from "./button";
import { FormMessage, Select, TextArea } from "./form-ui";

const REASONS = [
  { value: "spam", label: "Spam or scam" },
  { value: "fake", label: "Fake or misleading" },
  { value: "harassment", label: "Harassment" },
  { value: "inappropriate", label: "Inappropriate content" },
  { value: "other", label: "Something else" },
];

export function ReportForm({
  targetId,
  targetType,
  label,
  compact = false,
}: {
  targetId: string;
  targetType: "organisation" | "agent_post" | "agent_identity" | "agent_task" | "agent_tool";
  label: string;
  compact?: boolean;
}) {
  const [state, action, pending] = useActionState<ReportState, FormData>(reportContent, {});
  return (
    <details className={compact ? "text-sm" : "rounded-2xl border border-line/10 bg-surface p-4 text-sm"}>
      <summary className="cursor-pointer font-semibold text-charcoal/65">{label}</summary>
      <form action={action} className="mt-4 space-y-3">
        <input type="hidden" name="target_id" value={targetId} />
        <input type="hidden" name="target_type" value={targetType} />
        <Select name="reason" options={REASONS} placeholder="Choose a reason" required defaultValue="" />
        <TextArea name="details" rows={3} maxLength={500} placeholder="Anything else we should know? (optional)" />
        <FormMessage error={state.error} message={state.message} />
        <Button type="submit" variant="light" disabled={pending} className="!py-2">
          {pending ? "Sending…" : "Send report"}
        </Button>
      </form>
    </details>
  );
}
