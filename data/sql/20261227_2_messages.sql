-- Messages à l'administrateur, avec photos et fichiers. Visibles par leur auteur et par l'administration.
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  auteur_id uuid not null default auth.uid(),
  auteur text not null default '',
  sujet text not null check (char_length(sujet) between 1 and 60),
  texte text not null default '' check (char_length(texte) <= 4000),
  fichiers jsonb not null default '[]' check (jsonb_typeof(fichiers) = 'array' and jsonb_array_length(fichiers) <= 5),
  reponses jsonb not null default '[]' check (jsonb_typeof(reponses) = 'array'),
  lu boolean not null default false,          -- par l'administration
  reponse_lue boolean not null default true,  -- par l'auteur
  traite boolean not null default false
);
create index if not exists messages_auteur on public.messages (auteur_id);
alter table public.messages enable row level security;
revoke all on public.messages from anon, authenticated;
grant select, delete on public.messages to authenticated;
grant insert (id, sujet, texte, fichiers) on public.messages to authenticated;
grant update (lu, traite) on public.messages to authenticated;

drop policy if exists messages_lire on public.messages;
create policy messages_lire on public.messages for select to authenticated
  using ((select public.jwt_profil()) = 'administration' or ((select public.jwt_profil()) is not null and auteur_id = (select auth.uid())));
drop policy if exists messages_ecrire on public.messages;
create policy messages_ecrire on public.messages for insert to authenticated
  with check ((select public.jwt_profil()) is not null and auteur_id = (select auth.uid()));
drop policy if exists messages_suivre on public.messages;
create policy messages_suivre on public.messages for update to authenticated
  using ((select public.jwt_profil()) = 'administration') with check ((select public.jwt_profil()) = 'administration');
drop policy if exists messages_supprimer on public.messages;
create policy messages_supprimer on public.messages for delete to authenticated
  using ((select public.jwt_profil()) = 'administration');

-- Le nom de l'auteur vient du compte, jamais du navigateur.
create or replace function public.messages_auteur() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  new.auteur_id := auth.uid();
  select coalesce(nullif(raw_user_meta_data->>'nom_complet', ''), email, '') into new.auteur from auth.users where id = new.auteur_id;
  new.auteur := coalesce(new.auteur, '');
  return new;
end $$;
revoke execute on function public.messages_auteur() from public, anon, authenticated;
drop trigger if exists messages_auteur on public.messages;
create trigger messages_auteur before insert on public.messages for each row execute function public.messages_auteur();

create or replace function public.repondre_message(p_id uuid, p_texte text) returns public.messages
language plpgsql security definer set search_path to '' as $$
declare m public.messages;
begin
  if coalesce(public.jwt_profil(), '') <> 'administration' then raise exception 'Droits insuffisants'; end if;
  if coalesce(trim(p_texte), '') = '' or char_length(p_texte) > 4000 then raise exception 'Réponse vide ou trop longue'; end if;
  update public.messages set lu = true, reponse_lue = false,
    reponses = reponses || jsonb_build_object('texte', trim(p_texte), 'date', now())
    where id = p_id returning * into m;
  if not found then raise exception 'Message introuvable'; end if;
  return m;
end $$;
create or replace function public.lire_reponse(p_id uuid) returns void
language sql security definer set search_path to '' as $$
  update public.messages set reponse_lue = true where id = p_id and auteur_id = auth.uid() and public.jwt_profil() is not null
$$;
revoke execute on function public.repondre_message(uuid, text), public.lire_reponse(uuid) from public, anon;
grant execute on function public.repondre_message(uuid, text), public.lire_reponse(uuid) to authenticated;

-- Fichiers : espace privé, 10 Mo par fichier, rangés sous l'identifiant de l'auteur.
insert into storage.buckets (id, name, public, file_size_limit) values ('messages', 'messages', false, 10485760)
  on conflict (id) do update set public = false, file_size_limit = 10485760;
drop policy if exists messages_fichiers_lire on storage.objects;
create policy messages_fichiers_lire on storage.objects for select to authenticated
  using (bucket_id = 'messages' and ((select public.jwt_profil()) = 'administration' or ((select public.jwt_profil()) is not null and (storage.foldername(name))[1] = (select auth.uid())::text)));
drop policy if exists messages_fichiers_envoyer on storage.objects;
create policy messages_fichiers_envoyer on storage.objects for insert to authenticated
  with check (bucket_id = 'messages' and (select public.jwt_profil()) is not null and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists messages_fichiers_supprimer on storage.objects;
create policy messages_fichiers_supprimer on storage.objects for delete to authenticated
  using (bucket_id = 'messages' and ((select public.jwt_profil()) = 'administration' or ((select public.jwt_profil()) is not null and (storage.foldername(name))[1] = (select auth.uid())::text)));
