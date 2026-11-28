/** A person's account row. Only the fields Damdle still uses are read: the rest of the profile columns are left alone. */
export type Profile = {
  id: string;
  full_name: string | null;
  avatar_url?: string | null;
  is_discoverable: boolean;
  suspended_at?: string | null;
  email_instant?: boolean;
};

export const PROFILE_COLUMNS = "id, full_name, avatar_url, is_discoverable, suspended_at, email_instant";
