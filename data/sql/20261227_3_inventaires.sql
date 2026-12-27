-- Inventaire par zone : pointage partagé (gestion et administration), écarts appliqués au stock par l'administration.
alter table public.stock       add column if not exists motif_archive text;
alter table public.stock_toles add column if not exists motif_archive text;

create table if not exists public.inventaires (
  id uuid primary key default gen_random_uuid(),
  rack_id uuid not null references public.racks(id) on delete cascade,
  zone text not null,
  etat text not null default 'en_cours' check (etat in ('en_cours','a_valider','applique')),
  -- { "P0042": { s:'ok' } | { s:'cor', q, avant } | { s:'abs', avant } | { s:'dep', lieu, de } }
  pointages jsonb not null default '{}' check (jsonb_typeof(pointages) = 'object'),
  commence_le timestamptz not null default now(), commence_par text default (auth.jwt()->>'email'),
  modifie_le timestamptz not null default now(),
  termine_le timestamptz, termine_par text,
  applique_le timestamptz, applique_par text,
  bilan jsonb
);
create unique index if not exists inventaires_un_ouvert on public.inventaires (rack_id) where etat <> 'applique';
create index if not exists inventaires_rack on public.inventaires (rack_id, applique_le desc);
alter table public.inventaires enable row level security;
revoke all on public.inventaires from anon, authenticated;
grant select, delete on public.inventaires to authenticated;
drop policy if exists inventaires_lire on public.inventaires;
create policy inventaires_lire on public.inventaires for select to authenticated using ((select public.jwt_profil()) in ('gestion','administration'));
drop policy if exists inventaires_abandonner on public.inventaires;
create policy inventaires_abandonner on public.inventaires for delete to authenticated
  using ((select public.jwt_profil()) in ('gestion','administration') and etat <> 'applique');

-- Ouvre l'inventaire d'une zone, ou reprend celui déjà commencé.
create or replace function public.ouvrir_inventaire(p_rack uuid) returns public.inventaires
language plpgsql security definer set search_path to '' as $$
declare i public.inventaires; r public.racks;
begin
  if coalesce(public.jwt_profil(), '') not in ('gestion','administration') then raise exception 'Droits insuffisants'; end if;
  select * into r from public.racks where id = p_rack;
  if not found then raise exception 'Zone introuvable'; end if;
  insert into public.inventaires(rack_id, zone) values (r.id, r.nom) on conflict do nothing;
  select * into i from public.inventaires where rack_id = p_rack and etat <> 'applique';
  return i;
end $$;

-- Ajoute ou retire des pointages (valeur null = retiré). Plusieurs personnes peuvent pointer en même temps.
create or replace function public.pointer_inventaire(p_id uuid, p_pointages jsonb) returns public.inventaires
language plpgsql security definer set search_path to '' as $$
declare i public.inventaires; k text; v jsonb;
begin
  if coalesce(public.jwt_profil(), '') not in ('gestion','administration') then raise exception 'Droits insuffisants'; end if;
  select * into i from public.inventaires where id = p_id for update;
  if not found then raise exception 'Cet inventaire a été abandonné'; end if;
  if i.etat = 'applique' then raise exception 'Cet inventaire est déjà terminé'; end if;
  for k, v in select * from jsonb_each(p_pointages) loop
    if v is null or v = 'null'::jsonb then i.pointages := i.pointages - k; continue; end if;
    if coalesce(v->>'s', '') not in ('ok','cor','abs','dep') or (v->>'s' = 'cor' and coalesce((v->>'q')::numeric, 0) <= 0)
      or (v->>'s' = 'dep' and coalesce(trim(v->>'lieu'), '') = '') then raise exception 'Pointage incorrect pour %', k; end if;
    i.pointages := i.pointages || jsonb_build_object(k, v);
  end loop;
  update public.inventaires set pointages = i.pointages, etat = 'en_cours', modifie_le = now() where id = p_id returning * into i;
  return i;
end $$;

-- Termine le pointage. Sans écart, ou par l'administration : clos et appliqué. Sinon : envoyé à l'administration.
-- Un article modifié depuis son pointage n'est pas touché : il est rendu dans « ignores » avec la raison.
create or replace function public.terminer_inventaire(p_id uuid) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare i public.inventaires; k text; v jsonb; s public.stock; t public.stock_toles; tole boolean; avant numeric; nouveau numeric; raison text; deb text;
  op text := auth.jwt()->>'email'; dt text := public.date_iso(); note text; ecarts int; ignores jsonb := '[]'; appliques int := 0; statut_ text; lieu_ text; dispo_ text; chantier_ text;
begin
  if coalesce(public.jwt_profil(), '') not in ('gestion','administration') then raise exception 'Droits insuffisants'; end if;
  select * into i from public.inventaires where id = p_id for update;
  if not found then raise exception 'Cet inventaire a été abandonné'; end if;
  if i.etat = 'applique' then raise exception 'Cet inventaire est déjà terminé'; end if;
  select count(*) into ecarts from jsonb_each(i.pointages) e where e.value->>'s' <> 'ok';
  if ecarts > 0 and public.jwt_profil() <> 'administration' then
    update public.inventaires set etat = 'a_valider', termine_le = now(), termine_par = op where id = p_id returning * into i;
    return jsonb_build_object('etat', i.etat, 'ecarts', ecarts, 'ignores', ignores);
  end if;
  note := format('Inventaire %s', i.zone);

  for k, v in select e.key, e.value from jsonb_each(i.pointages) e where e.value->>'s' <> 'ok' order by e.key loop
    tole := k like 'T%'; raison := null; statut_ := null;
    if tole then
      select * into t from public.stock_toles where id = k for update;
      statut_ := t.statut; avant := t.quantite; lieu_ := t.lieu_stockage; dispo_ := t.disponibilite; chantier_ := t.chantier_affectation;
    else
      select * into s from public.stock where id = k for update;
      statut_ := s.statut; avant := round(s.longueur_m::numeric, 3); lieu_ := s.lieu_stockage; dispo_ := s.disponibilite; chantier_ := s.chantier_affectation;
    end if;
    select z.nom into deb from public.debits z where z.etat = 'reserve' and z.reservations @> jsonb_build_array(jsonb_build_object('id', k)) limit 1;

    if statut_ is null or statut_ = 'archivee' then raison := 'sorti du stock depuis le pointage';
    elsif statut_ <> 'valide' then raison := 'ajout pas encore validé';
    elsif v->>'s' in ('cor','abs') and avant <> round((v->>'avant')::numeric, 3) then raison := 'modifié depuis le pointage';
    elsif v->>'s' = 'dep' and coalesce(lieu_, '') <> coalesce(v->>'de', '') then raison := 'déplacé depuis le pointage';
    elsif v->>'s' in ('cor','abs') and deb is not null then raison := format('réservé par le débit « %s » : libérez-le d''abord', deb);
    end if;
    if raison is not null then ignores := ignores || jsonb_build_object('id', k, 'raison', raison); continue; end if;

    if v->>'s' = 'cor' then
      nouveau := round((v->>'q')::numeric, 3);
      if tole then
        if nouveau <> trunc(nouveau) then raise exception 'Nombre de tôles incorrect pour %', k; end if;
        update public.stock_toles set quantite = nouveau::int, poids_total_kg = round((coalesce(poids_unitaire_kg, 0) * nouveau::float8)::numeric, 1), date_modif = dt, modifie_par = op where id = k;
      else
        update public.stock set longueur_m = nouveau, date_modif = dt, modifie_par = op,
          poids_barre_kg = case when poids_ml > 0 then round((poids_ml * nouveau::float8)::numeric, 1) when avant > 0 then round((poids_barre_kg * nouveau::float8 / avant::float8)::numeric, 1) end where id = k;
      end if;
      insert into public.lbf_barres_historique(barre_id,type_operation,longueur_avant_m,longueur_apres_m,operateur,commentaire,lieu) values (k,'MODIFICATION',avant,nouveau,op,note,lieu_);
    elsif v->>'s' = 'abs' then
      if tole then update public.stock_toles set statut='archivee', disponibilite='disponible', chantier_affectation=null, motif_archive='Absent à l''inventaire', date_modif=dt, modifie_par=op where id = k;
      else update public.stock set statut='archivee', disponibilite='disponible', chantier_affectation=null, motif_archive='Absent à l''inventaire', date_modif=dt, modifie_par=op where id = k; end if;
      insert into public.lbf_barres_historique(barre_id,type_operation,longueur_avant_m,longueur_apres_m,operateur,commentaire,lieu)
      values (k,'ARCHIVAGE',avant,0,op,note || ' : absent' || case when dispo_ = 'affecte' and chantier_ is not null then format(' (affecté à %s)', chantier_) else '' end,lieu_);
    else
      if tole then update public.stock_toles set lieu_stockage = v->>'lieu', date_modif=dt, modifie_par=op where id = k;
      else update public.stock set lieu_stockage = v->>'lieu', date_modif=dt, modifie_par=op where id = k; end if;
      insert into public.lbf_barres_historique(barre_id,type_operation,longueur_avant_m,longueur_apres_m,operateur,commentaire,lieu,details)
      values (k,'MODIFICATION',avant,avant,op,note,v->>'lieu',format('Lieu : %s → %s', coalesce(nullif(lieu_, ''), '—'), v->>'lieu'));
    end if;
    appliques := appliques + 1;
  end loop;

  update public.inventaires set etat = 'applique', applique_le = now(), applique_par = op, termine_le = coalesce(termine_le, now()), termine_par = coalesce(termine_par, op),
    bilan = jsonb_build_object('pointes', (select count(*) from jsonb_object_keys(i.pointages)), 'ecarts', ecarts, 'appliques', appliques, 'ignores', ignores) where id = p_id;
  return jsonb_build_object('etat', 'applique', 'ecarts', ecarts, 'appliques', appliques, 'ignores', ignores);
end $$;

-- Un article absent à l'inventaire, puis retrouvé.
create or replace function public.remettre_en_stock(p_id text, p_lieu text) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare s public.stock; t public.stock_toles; op text := auth.jwt()->>'email'; dt text := public.date_iso(); q numeric; res jsonb;
begin
  if coalesce(public.jwt_profil(), '') <> 'administration' then raise exception 'Droits insuffisants'; end if;
  if coalesce(trim(p_lieu), '') = '' then raise exception 'Choisissez l''emplacement'; end if;
  if p_id like 'T%' then
    update public.stock_toles set statut='valide', motif_archive=null, lieu_stockage=p_lieu, date_modif=dt, modifie_par=op where id = p_id and statut='archivee' and motif_archive is not null returning * into t;
    q := t.quantite; res := to_jsonb(t);
  else
    update public.stock set statut='valide', motif_archive=null, lieu_stockage=p_lieu, date_modif=dt, modifie_par=op where id = p_id and statut='archivee' and motif_archive is not null returning * into s;
    q := round(s.longueur_m::numeric, 3); res := to_jsonb(s);
  end if;
  if q is null then raise exception 'Cet article n''est pas à remettre en stock'; end if;
  insert into public.lbf_barres_historique(barre_id,type_operation,longueur_avant_m,longueur_apres_m,operateur,commentaire,lieu) values (p_id,'RETOUR',q,q,op,'Retrouvé après inventaire',p_lieu);
  return res;
end $$;
revoke execute on function public.ouvrir_inventaire(uuid), public.pointer_inventaire(uuid, jsonb), public.terminer_inventaire(uuid), public.remettre_en_stock(text, text) from public, anon;
grant execute on function public.ouvrir_inventaire(uuid), public.pointer_inventaire(uuid, jsonb), public.terminer_inventaire(uuid), public.remettre_en_stock(text, text) to authenticated;
