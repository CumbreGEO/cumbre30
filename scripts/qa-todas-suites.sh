#!/usr/bin/env bash
# QA integral: las 23 suites por su runner previsto (npx tsx).
cd /home/z/my-project
export DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5433/cumbre30"
PASAN=0; FALLAN=0; FALLADAS=""
for t in tests/*.test.ts; do
  if OUT=$(timeout 240 npx tsx "$t" 2>&1); then
    PASAN=$((PASAN+1))
    OKLINE=$(echo "$OUT" | grep -E '[0-9]+/[0-9]+ OK|[0-9]+ verificaciones OK|OK$' | tail -1)
    echo "PASS $(basename $t) ${OKLINE}"
  else
    FALLAN=$((FALLAN+1)); FALLADAS="$FALLADAS $(basename $t)"
    echo "FAIL $(basename $t) → $(echo "$OUT" | grep -E 'Error|error' | head -1 | cut -c1-120)"
  fi
done
echo "=== PASAN:$PASAN FALLAN:$FALLAN ==="
[ -n "$FALLADAS" ] && echo "falladas:$FALLADAS"
