# Backend : Supabase et Vercel

## Ce qui est en place

| | Où | Détail |
|---|---|---|
| Hébergement | Vercel, projet `nuit-de-l-info` | `main` = production ; chaque PR a sa preview publique (pas de connexion demandée) |
| Base de données | Supabase, projet `nuit-de-l-info-2026`, région Paris (eu-west-3), offre gratuite | Postgres 17, authentification, stockage de fichiers, temps réel |
| Variables publiques | `.env` (commité) + Vercel | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` |
| Client | `src/lib/supabase.ts` | `null` si les variables manquent : le site doit continuer de marcher |
| Sécurité par défaut | migration `20261203120000_rls_safety_net.sql` | toute nouvelle table du schéma `public` a la RLS activée d'office (vérifié) |

Personne n'a besoin d'un compte Supabase ou Vercel pour coder : `npm ci && npm run dev` suffit, le `.env` est dans le dépôt.

## Ce que la base contient

| Table | À quoi elle sert | Qui peut quoi |
|---|---|---|
| `ancrages` | La mémoire collective du musée : combien de visiteurs ont ancré chaque souvenir du futur | Tout le monde lit. Personne n'écrit dans la table : on appelle la fonction `ancrer(p_piece)`, qui ajoute 1 au compteur d'un souvenir connu et renvoie le nouveau total |

Limite connue : rien n'empêche quelqu'un d'appeler `ancrer` en boucle pour gonfler un compteur. Ce n'est qu'un nombre (aucun texte libre, aucune donnée personnelle), donc on l'accepte pour cette nuit.

Côté code : `src/features/musee/collectif.ts`. Sans base, ou hors ligne, il renvoie `null` et le musée n'affiche simplement pas les compteurs.

## La règle qui protège tout

La clé `publishable` est **publique** (elle est dans le JavaScript du site). Ce qui protège les données, ce sont les **politiques RLS** de chaque table :

- une table sans politique est **inaccessible** depuis le site (c'est le filet de sécurité) ;
- on ajoute exactement les politiques nécessaires, rien de plus ;
- la clé secrète (`sb_secret_…`) ne va **jamais** dans le front, ni dans le dépôt.

## Changer le schéma (créer une table, une politique…)

1. Écrire un fichier `supabase/migrations/AAAAMMJJHHMMSS_nom_court.sql` (horodatage du moment, en UTC) dans sa branche, avec la table **et** ses politiques.
2. L'ouvrir en PR comme le reste (relue par l'intégrateur : un schéma se partage).
3. Après la fusion, l'intégrateur applique : `supabase db push --linked` (depuis sa machine, déjà liée au projet), puis `npm run db:types` pour régénérer les types TypeScript.

Jamais de modification à la main dans le tableau de bord : elle ne serait pas dans le dépôt, et la migration suivante pourrait l'écraser.

## Recettes de politiques

**Lecture publique** (contenu du site, catalogue) :

```sql
create table public.produits (
  id bigint generated always as identity primary key,
  nom text not null,
  donnees jsonb not null default '{}'
);
create policy "lecture publique" on public.produits for select to anon, authenticated using (true);
```

**Écriture publique bornée** (classement d'un jeu) : les contraintes `check` empêchent les valeurs absurdes.

```sql
create table public.scores (
  id bigint generated always as identity primary key,
  pseudo text not null check (char_length(pseudo) between 1 and 20),
  score integer not null check (score between 0 and 1000000),
  cree_le timestamptz not null default now()
);
create policy "lecture publique" on public.scores for select to anon, authenticated using (true);
create policy "ajout public" on public.scores for insert to anon, authenticated with check (true);
-- pas de politique update/delete : personne ne peut modifier ou supprimer un score depuis le site
```

**Données personnelles** (chacun ne voit que les siennes) :

```sql
create table public.notes (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  texte text not null
);
create policy "les miennes" on public.notes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
```

Pour un jeu sans inscription, la **connexion anonyme** donne un `auth.uid()` à chaque visiteur : `await supabase.auth.signInAnonymously()`. Elle est désactivée par défaut ; l'intégrateur l'active si besoin (`enable_anonymous_sign_ins = true` dans `supabase/config.toml`, puis `supabase config push`).

## Côté code

```ts
// Dans une fonctionnalité (jamais dans App.tsx : le client reste hors du chunk principal)
import { supabase } from '../../lib/supabase'

const { data, error } = (await supabase?.from('scores').select('pseudo, score').order('score', { ascending: false }).limit(10)) ?? {}
```

- Toujours gérer `error` et le cas `supabase === null` (site sans base = site qui marche quand même).
- **Temps réel** : pour un classement en direct, `supabase.channel('scores').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'scores' }, …).subscribe()` (activer la table dans la publication `supabase_realtime` via une migration). Pour du multijoueur léger (positions, curseurs), `broadcast` et `presence` passent sans écrire en base : plus rapide et plus sobre.
- **Fichiers** (images envoyées par les visiteurs) : un bucket Storage, avec ses politiques, créé par migration.

## Besoin d'un secret (appel à une API d'IA, clé privée…)

Jamais dans le front. Deux options, à demander à l'intégrateur :

- une **fonction Vercel** : un fichier `api/nom.ts` à la racine du dépôt, le secret dans les variables d'environnement Vercel (pas dans `.env`) ;
- une **Edge Function Supabase**.

Et toujours limiter ce que la fonction accepte (taille, fréquence), sinon n'importe qui peut vider le crédit de l'API.

## Limites de l'offre gratuite

- Supabase : 500 Mo de base, 1 Go de stockage, 2 Go de bande passante, 200 connexions temps réel simultanées. Largement assez pour la nuit et la démo au jury. Le projet se met en pause après 7 jours sans activité : or les jurys ont une semaine pour juger. Après la nuit, vérifier une fois par jour qu'il est actif (tableau de bord Supabase) et le relancer si besoin, sinon les fonctionnalités en ligne cassent pendant la notation.
- Vercel Hobby : usage non commercial (un hackathon étudiant convient), 100 Go de bande passante par mois.
