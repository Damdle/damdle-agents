-- One read policy instead of two: the team, or an investor the owner pitched.
alter policy "materials for the team" on public.pitch_materials
  using (
    private.is_project_member(project_id)
    or exists (
      select 1 from public.connections c
      where c.project_id = pitch_materials.project_id
        and c.purpose = 'pitch'
        and c.recipient_id = (select auth.uid())
        and c.status in ('pending', 'accepted')
    )
  );
drop policy "materials for pitched investors" on public.pitch_materials;
