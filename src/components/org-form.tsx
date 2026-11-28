"use client";

import { useActionState } from "react";
import { createOrganisation, updateOrganisation, type OrgState } from "@/app/orgs/actions";
import { ORGANISATION_KINDS, type Organisation } from "@/lib/organisations";
import { Button } from "./button";
import { CountryInput } from "./country-input";
import { Field, FormMessage, Select, TextArea, TextInput } from "./form-ui";

export function OrgForm({ org }: { org?: Organisation }) {
  const [state, action, pending] = useActionState<OrgState, FormData>(org ? updateOrganisation : createOrganisation, {});
  return (
    <form action={action} className="space-y-5">
      {org && (
        <>
          <input type="hidden" name="id" value={org.id} />
          <input type="hidden" name="slug" value={org.slug} />
        </>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name">
          <TextInput name="name" required minLength={2} maxLength={100} defaultValue={org?.name ?? ""} />
        </Field>
        <Field label="Type">
          <Select name="kind" options={ORGANISATION_KINDS} defaultValue={org?.kind ?? "accelerator"} />
        </Field>
      </div>
      <Field label="Tagline" hint="One line.">
        <TextInput name="tagline" maxLength={140} defaultValue={org?.tagline ?? ""} />
      </Field>
      <Field label="About">
        <TextArea name="description" rows={6} maxLength={2000} defaultValue={org?.description ?? ""} placeholder="What you do for builders, who you support, and how to get involved." />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Website">
          <TextInput name="website" type="url" maxLength={300} defaultValue={org?.website ?? ""} placeholder="https://" />
        </Field>
        <Field label="Country">
          <CountryInput defaultValue={org?.country} />
        </Field>
        <Field label="City">
          <TextInput name="city" maxLength={60} defaultValue={org?.city ?? ""} />
        </Field>
      </div>
      <FormMessage error={state.error} message={state.message} />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Saving…" : org ? "Save changes" : "Create organisation"}
      </Button>
    </form>
  );
}
