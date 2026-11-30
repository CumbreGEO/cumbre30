#!/bin/bash
# QA: corre todas las suites de tests/*.test.ts con tsx
cd /home/z/my-project
PASS=0; FAIL=0; FAILED=""
for f in tests/*.test.ts; do
  OUT=$(timeout 120 npx tsx "$f" 2>&1)
  CODE=$?
  TAIL=$(echo "$OUT" | grep -E 'verificaci|OK|PASS|fall|falla|FAIL|Error|error' | tail -1 | cut -c1-120)
  if [ $CODE -eq 0 ]; then
    PASS=$((PASS+1)); echo "PASS  $f | $TAIL"
  else
    FAIL=$((FAIL+1)); FAILED="$FAILED $f"; echo "FAIL($CODE) $f | $TAIL"
  fi
done
echo "=============================="
echo "suites_pass:$PASS suites_fail:$FAIL"
[ -n "$FAILED" ] && echo "fallidas:$FAILED"
exit $FAIL
