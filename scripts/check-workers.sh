#!/usr/bin/env bash
# Contrôle de types de tous les workers, dans une seule tâche GitHub Actions (check.yml et deploy.yml).
# Un échec n'arrête pas les suivants : on voit toutes les erreurs d'un coup, et le script échoue à la fin.
set -u
failed=""
for dir in workers/*/; do
  w=$(basename "$dir")
  [ -f "$dir/tsconfig.json" ] || continue
  echo "::group::$w"
  if ! (cd "$dir" && pnpm exec tsc --noEmit); then failed="$failed $w"; fi
  echo "::endgroup::"
done
if [ -n "$failed" ]; then
  echo "::error::Contrôle de types en échec :$failed"
  exit 1
fi
echo "Tous les workers passent le contrôle de types."
