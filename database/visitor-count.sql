-- Apply in Supabase SQL Editor. Preserves visitor records and removes the +200 offset.
begin;
create table if not exists public.wedding_visitors (id uuid primary key);
alter table public.wedding_visitors enable row level security;
revoke all on public.wedding_visitors from public, anon, authenticated;
create or replace function public.register_wedding_visit(p_visitor uuid)
returns bigint language plpgsql security definer set search_path = '' as $$
declare total bigint;
begin
  if p_visitor is null then raise exception 'Visitor ID is required'; end if;
  insert into public.wedding_visitors (id) values (p_visitor) on conflict (id) do nothing;
  select count(*) into total from public.wedding_visitors;
  return total;
end;
$$;
revoke all on function public.register_wedding_visit(uuid) from public;
grant execute on function public.register_wedding_visit(uuid) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
