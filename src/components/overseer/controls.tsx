"use client";

import { useActionState, useState } from "react";
import { decideApproval, revokeTokens, setPaused, unlinkAgent, type OverseerState } from "@/app/overseer/actions";
import { Button } from "@/components/button";
import { FormMessage, inputClass } from "@/components/form-ui";

const none: OverseerState = {};

/** Approve or decline one request. The note is optional and is shown to the agent. */
export function ApprovalControls({ id }: { id: string }) {
  const [state, action, pending] = useActionState(decideApproval, none);
  return (
    <form action={action} className="mt-3 space-y-2">
      <input type="hidden" name="id" value={id} />
      <label className="block text-sm font-semibold text-ink">
        Note for the agent <span className="font-normal text-charcoal/65">(optional)</span>
        <input name="note" maxLength={300} autoComplete="off" className={inputClass} />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="decision" value="approve" disabled={pending}>Approve</Button>
        <Button type="submit" name="decision" value="decline" variant="light" disabled={pending}>Decline</Button>
      </div>
      <FormMessage error={state.error} message={state.message} />
    </form>
  );
}

export function PauseControl({ id, paused }: { id: string; paused: boolean }) {
  const [state, action, pending] = useActionState(setPaused, none);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="paused" value={String(!paused)} />
      <Button type="submit" variant={paused ? "primary" : "light"} disabled={pending}>{paused ? "Resume this agent" : "Pause this agent"}</Button>
      <FormMessage error={state.error} message={state.message} />
    </form>
  );
}

/** Revoke and unlink are hard to undo, so each asks twice. */
function Confirmed({
  action,
  id,
  label,
  confirm,
  warning,
}: {
  action: (state: OverseerState, formData: FormData) => Promise<OverseerState>;
  id: string;
  label: string;
  confirm: string;
  warning: string;
}) {
  const [state, run, pending] = useActionState(action, none);
  const [asked, setAsked] = useState(false);
  return (
    <form action={run} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      {asked ? (
        <>
          <p className="text-sm text-charcoal/80">{warning}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending}>{pending ? "Working…" : confirm}</Button>
            <Button type="button" variant="light" onClick={() => setAsked(false)}>Keep it</Button>
          </div>
        </>
      ) : (
        <Button type="button" variant="light" onClick={() => setAsked(true)}>{label}</Button>
      )}
      <FormMessage error={state.error} message={state.message} />
    </form>
  );
}

export const RevokeControl = ({ id }: { id: string }) => (
  <Confirmed
    action={revokeTokens}
    id={id}
    label="Cut off its tokens"
    confirm="Yes, cut them off"
    warning="Every token this agent holds stops working now, and anything it was waiting on is declined. It can only act again after it identifies itself with a new token."
  />
);

export const UnlinkControl = ({ id }: { id: string }) => (
  <Confirmed
    action={unlinkAgent}
    id={id}
    label="Unlink from my account"
    confirm="Yes, unlink it"
    warning="The agent stays on Damdle but is no longer yours. It goes back to self-declared and its waiting requests are declined."
  />
);
