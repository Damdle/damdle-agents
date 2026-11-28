-- An investor can open the materials of a build whose owner pitched them.
create policy "materials for pitched investors" on public.pitch_materials
  for select to authenticated using (
    exists (
      select 1 from public.connections c
      where c.project_id = pitch_materials.project_id
        and c.purpose = 'pitch'
        and c.recipient_id = auth.uid()
        and c.status in ('pending', 'accepted')
    )
  );
