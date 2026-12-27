-- Chantier des consommables sortis, pour la page par chantier. À passer après 20261226_2.
alter table public.consommables_mouvements add column if not exists chantier text;
update public.consommables_mouvements set chantier = substr(commentaire, 10) where type = 'consommation' and chantier is null and commentaire like 'Chantier %';

create or replace function public.mouvementer_consommables(p_mouvements jsonb) returns jsonb
language plpgsql set search_path to '' as $$
declare e jsonb; m public.consommables_mouvements; c public.consommables; res jsonb := '[]';
begin
  for e in select * from jsonb_array_elements(p_mouvements) loop
    select * into c from public.consommables where id = (e->>'consommable_id')::uuid for update;
    if not found then raise exception 'Consommable introuvable ou droits insuffisants'; end if;
    insert into public.consommables_mouvements(consommable_id,type,quantite,prix_unitaire,date_mouvement,commentaire,chantier)
    values (c.id, e->>'type', (e->>'quantite')::int, (e->>'prix_unitaire')::numeric, (e->>'date_mouvement')::date, e->>'commentaire', nullif(e->>'chantier',''))
    returning * into m;
    update public.consommables set qte = greatest(0, coalesce(qte,0) + case when m.type='achat' then m.quantite else -m.quantite end)
    where id = c.id returning * into c;
    res := res || jsonb_build_object('mouvement', to_jsonb(m), 'consommable', to_jsonb(c));
  end loop;
  return res;
end $$;
