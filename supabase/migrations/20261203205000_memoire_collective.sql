-- La mémoire collective du musée : combien de visiteurs ont ancré chaque souvenir du futur.
-- Lecture publique. Aucune écriture directe depuis le site : on passe par la fonction ancrer(),
-- qui ajoute 1 au compteur d'un souvenir connu, et rien d'autre.

create table public.ancrages (
  piece text primary key check (piece in ('abysses', 'grille-pain', 'charbon', 'ozone', 'memoire')),
  total bigint not null default 0 check (total >= 0)
);

-- Le filet de sécurité l'active déjà pour toute nouvelle table ; on l'écrit quand même, pour que ce fichier se suffise.
alter table public.ancrages enable row level security;

insert into public.ancrages (piece) values ('abysses'), ('grille-pain'), ('charbon'), ('ozone'), ('memoire');

create policy "lecture publique" on public.ancrages for select to anon, authenticated using (true);
-- Pas de politique insert, update ni delete : personne ne peut écrire dans la table depuis le site.

create function public.ancrer(p_piece text)
returns bigint
language sql
security definer
set search_path = ''
as $$
  update public.ancrages set total = total + 1 where piece = p_piece returning total;
$$;

revoke execute on function public.ancrer(text) from public;
grant execute on function public.ancrer(text) to anon, authenticated;
