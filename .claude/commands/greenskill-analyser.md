---
description: GreenSkill — repère et corrige le code qui gaspille des ressources (CPU, mémoire, E/S, réseau, front), puis chiffre le gain contre le coût en tokens.
argument-hint: "[chemin] [--changed] [--dry-run] [--mesurer]"
---

Applique le skill `greenskill` (`.claude/skills/greenskill/SKILL.md`) en suivant ses étapes dans l'ordre.

Arguments : $ARGUMENTS

- Un chemin : c'est la cible. Aucun chemin : tout le dépôt.
- `--changed` : seulement les fichiers modifiés depuis le dernier commit.
- `--dry-run` : détecter et proposer, sans rien modifier.
- `--mesurer` : faire aussi l'étape 6 (banc d'essai, tokens, point d'équilibre) pour chaque correctif appliqué.
