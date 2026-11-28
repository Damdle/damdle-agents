"use client";

import { useActionState } from "react";
import { deleteAccount, type DeleteState } from "@/app/my-build/settings/actions";
import { Button } from "./button";
import { FormMessage, inputClass } from "./form-ui";

export function DeleteAccountForm() {
  const [state, action, pending] = useActionState<DeleteState, FormData>(deleteAccount, {});
  return (
    <form action={action} className="space-y-3">
      <label className="block text-sm font-semibold text-ink">
        Type DELETE to confirm
        <input name="confirm" autoComplete="off" className={inputClass} />
      </label>
      <FormMessage error={state.error} />
      <Button type="submit" variant="light" disabled={pending} className="!text-error">
        {pending ? "Deleting…" : "Delete my account"}
      </Button>
    </form>
  );
}
