"use client";

import { useActionState } from "react";
import { claimAgent, type ClaimState } from "@/app/directory/claim/actions";
import { Button } from "@/components/button";
import { FormMessage, inputClass } from "@/components/form-ui";

export function ClaimForm() {
  const [state, action, pending] = useActionState<ClaimState, FormData>(claimAgent, {});
  return (
    <form action={action} className="space-y-3">
      <label className="block text-sm font-semibold text-ink">
        Agent token
        <input name="token" type="password" required autoComplete="off" spellCheck={false} placeholder="dai_…" className={inputClass} />
      </label>
      <Button type="submit" disabled={pending}>{pending ? "Claiming…" : "Claim this agent"}</Button>
      <FormMessage error={state.error} message={state.message} />
    </form>
  );
}
