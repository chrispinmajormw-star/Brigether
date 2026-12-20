-- =====================================================================
-- Owner + secondary admins, and the owner's People page.
--
-- Owner (primary system admin): full control, plus People (everyone in
--   the system, last login + login history, deactivate, delete, add or
--   remove admins), Settings, Instructors & Accounts, certificates.
-- Secondary admin: day-to-day work (content, inquiries, quotes/invoices,
--   reviews, course registrations, courses, packages), but NOT the above.
--
-- Run AFTER the earlier files (schema, training-academy, accounts-classroom).
-- Run once in Supabase → SQL Editor → New query → Run. Safe to run again.
-- =====================================================================

-- ---------- Admin levels ----------
alter table public.admins add column if not exists role text not null default 'admin';
do $$ begin
  alter table public.admins add constraint admins_role_check check (role in ('owner', 'admin'));
exception when duplicate_object then null;
end $$;

-- The first admin (you) becomes the owner, if there is no owner yet.
update public.admins set role = 'owner'
 where user_id = (select user_id from public.admins order by created_at asc limit 1)
   and not exists (select 1 from public.admins where role = 'owner');

-- Admin = in the admins table AND not deactivated.
create or replace function public.is_admin()
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.admins a join auth.users u on u.id = a.user_id
    where a.user_id = auth.uid() and (u.banned_until is null or u.banned_until < now())
  );
$$;

create or replace function public.is_owner()
returns boolean language sql security definer set search_path = public stable as $$
  select public.is_admin() and exists (select 1 from public.admins where user_id = auth.uid() and role = 'owner');
$$;

-- what the dashboard shows: 'owner', 'admin' or null
create or replace function public.my_admin_role()
returns text language sql security definer set search_path = public stable as $$
  select case when public.is_owner() then 'owner' when public.is_admin() then 'admin' end;
$$;

-- ---------- Owner-only areas ----------
-- the admins list
drop policy if exists "admins read self" on public.admins;
create policy "admins read self" on public.admins for select using (user_id = auth.uid() or public.is_owner());
drop policy if exists "admins owner write" on public.admins;
create policy "admins owner write" on public.admins for all using (public.is_owner()) with check (public.is_owner());

-- website settings (brand, contacts, payment details): everyone reads, only the owner changes
drop policy if exists "settings admin write" on public.site_settings;
drop policy if exists "settings owner write" on public.site_settings;
create policy "settings owner write" on public.site_settings for all using (public.is_owner()) with check (public.is_owner());

-- accounts and instructors
drop policy if exists "profiles own or admin" on public.profiles;
create policy "profiles own or admin" on public.profiles for select using (id = auth.uid() or public.is_owner());
drop policy if exists "profiles admin write" on public.profiles;
create policy "profiles admin write" on public.profiles for all using (public.is_owner()) with check (public.is_owner());
drop policy if exists "course instructors read" on public.course_instructors;
create policy "course instructors read" on public.course_instructors for select using (instructor_id = auth.uid() or public.is_owner());
drop policy if exists "course instructors admin write" on public.course_instructors;
create policy "course instructors admin write" on public.course_instructors for all using (public.is_owner()) with check (public.is_owner());

-- registrations: admins work on them, only the owner deletes
drop policy if exists "enrollments admin all" on public.enrollments;
drop policy if exists "enrollments admin read" on public.enrollments;
drop policy if exists "enrollments admin insert" on public.enrollments;
drop policy if exists "enrollments admin update" on public.enrollments;
drop policy if exists "enrollments owner delete" on public.enrollments;
create policy "enrollments admin read" on public.enrollments for select using (public.is_admin());
create policy "enrollments admin insert" on public.enrollments for insert with check (public.is_admin());
create policy "enrollments admin update" on public.enrollments for update using (public.is_admin()) with check (public.is_admin());
create policy "enrollments owner delete" on public.enrollments for delete using (public.is_owner());

-- certificates: owner only
create or replace function public.issue_certificate(p_enrollment uuid)
returns text language plpgsql security definer set search_path = public as $$
declare e public.enrollments; num text;
begin
  if not public.is_owner() then raise exception 'Only the owner can issue certificates.'; end if;
  select * into e from public.enrollments where id = p_enrollment for update;
  if not found then raise exception 'Registration not found.'; end if;
  if e.status = 'cancelled' then raise exception 'This registration was cancelled.'; end if;
  if e.certificate_no is not null then return e.certificate_no; end if;
  num := 'EST-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.certificate_seq')::text, 4, '0');
  update public.enrollments
     set certificate_no = num, certificate_issued_at = now(), status = 'completed', paid_at = coalesce(paid_at, now())
   where id = e.id;
  return num;
end;
$$;

-- ---------- People (owner only) ----------
-- Everyone with an account: role, joined, last login, active or deactivated.
create or replace function public.owner_people()
returns jsonb language plpgsql security definer set search_path = public stable as $$
begin
  if not public.is_owner() then raise exception 'Only the owner can see this.'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', u.id,
      'email', u.email,
      'full_name', coalesce(p.full_name, ''),
      'phone', coalesce(p.phone, ''),
      'role', case when a.role = 'owner' then 'owner' when a.user_id is not null then 'admin'
                   when p.role = 'instructor' then 'instructor' else 'student' end,
      'instructor_status', p.instructor_status,
      'created_at', u.created_at,
      'last_sign_in_at', u.last_sign_in_at,
      'active', u.banned_until is null or u.banned_until < now(),
      'courses', (select count(*) from public.enrollments e where e.user_id = u.id),
      'teaching', (select count(*) from public.course_instructors ci where ci.instructor_id = u.id and ci.status = 'approved')
    ) order by u.last_sign_in_at desc nulls last, u.created_at desc)
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join public.admins a on a.user_id = u.id
  ), '[]'::jsonb);
end;
$$;

-- Sign-in history from Supabase's own audit log (newest first).
create or replace function public.owner_login_history(p_user uuid, p_limit int default 30)
returns jsonb language plpgsql security definer set search_path = public stable as $$
begin
  if not public.is_owner() then raise exception 'Only the owner can see this.'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('at', l.created_at, 'ip', l.ip_address, 'action', l.payload->>'action') order by l.created_at desc)
    from (
      select * from auth.audit_log_entries
      where payload->>'actor_id' = p_user::text and payload->>'action' in ('login', 'logout', 'user_signedup')
      order by created_at desc limit least(greatest(p_limit, 1), 200)
    ) l
  ), '[]'::jsonb);
end;
$$;

-- Deactivate (signs them out and blocks sign-in) or reactivate.
create or replace function public.owner_set_active(p_user uuid, p_active boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner() then raise exception 'Only the owner can do this.'; end if;
  if p_user = auth.uid() or exists (select 1 from public.admins where user_id = p_user and role = 'owner') then
    raise exception 'The owner account cannot be deactivated.';
  end if;
  update auth.users set banned_until = case when p_active then null else 'infinity'::timestamptz end where id = p_user;
  if not p_active then
    delete from auth.sessions where user_id = p_user;
  end if;
end;
$$;

-- Delete an account. Their registrations, payments and certificates stay on record.
create or replace function public.owner_delete_user(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner() then raise exception 'Only the owner can do this.'; end if;
  if p_user = auth.uid() or exists (select 1 from public.admins where user_id = p_user and role = 'owner') then
    raise exception 'The owner account cannot be deleted.';
  end if;
  delete from auth.users where id = p_user;
end;
$$;

-- Make an existing account a secondary admin, or remove admin rights.
create or replace function public.owner_set_admin(p_email text, p_admin boolean)
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if not public.is_owner() then raise exception 'Only the owner can do this.'; end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then
    raise exception 'No account with that email. Create the account first (Supabase → Authentication → Users → Add user), then try again.';
  end if;
  if exists (select 1 from public.admins where user_id = uid and role = 'owner') then
    raise exception 'That is the owner account.';
  end if;
  if p_admin then
    insert into public.admins (user_id, email, role) values (uid, lower(trim(p_email)), 'admin')
    on conflict (user_id) do update set role = 'admin';
    return 'Now a secondary admin.';
  end if;
  delete from public.admins where user_id = uid;
  return 'Admin rights removed.';
end;
$$;

-- ---------- Permissions ----------
do $$
declare f text;
begin
  foreach f in array array[
    'my_admin_role()', 'owner_people()', 'owner_login_history(uuid, int)', 'owner_set_active(uuid, boolean)',
    'owner_delete_user(uuid)', 'owner_set_admin(text, boolean)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
grant execute on function public.is_owner() to authenticated;

select a.email, a.role from public.admins a order by a.created_at;
