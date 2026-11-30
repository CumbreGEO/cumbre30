#!/bin/bash
# QA de suites que requieren PostgreSQL (branch Neon qa-suites)
cd /home/z/my-project
export DATABASE_URL="$(cat /tmp/neon_qa_url)"
PASS=0; FAIL=0; FAILED=""
for f in tests/api-routes.test.ts tests/catalogo-geo.test.ts tests/comunidad.test.ts tests/cultura.test.ts tests/fase-f.test.ts tests/muro-experiencias.test.ts tests/pro-muro.test.ts; do
  OUT=$(timeout 240 npx tsx "$f" 2>&1)
  CODE=$?
  TAIL=$(echo "$OUT" | grep -E 'verificaci|OK|FALLO|FAIL|Error' | tail -2 | tr '\n' ' ' | cut -c1-200)
  if [ $CODE -eq 0 ]; then
    PASS=$((PASS+1)); echo "PASS  $f | $TAIL"
  else
    FAIL=$((FAIL+1)); FAILED="$FAILED $f"; echo "FAIL($CODE) $f | $TAIL"
  fi
done
echo "=============================="
echo "db_suites_pass:$PASS db_suites_fail:$FAIL"
[ -n "$FAILED" ] && echo "fallidas:$FAILED"
exit $FAIL
