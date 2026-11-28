import { COUNTRIES } from "@/lib/countries";
import { TextInput } from "./form-ui";

/** A country field that suggests the standard names while still accepting anything typed. */
export function CountryInput({ name = "country", defaultValue }: { name?: string; defaultValue?: string | null }) {
  return (
    <>
      <TextInput name={name} list="country-list" maxLength={60} defaultValue={defaultValue ?? ""} autoComplete="country-name" />
      <datalist id="country-list">
        {COUNTRIES.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
    </>
  );
}
