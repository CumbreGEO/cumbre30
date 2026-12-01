#!/usr/bin/env python3
# Poll del run de CI "Build APK Cumbre30" para el tag v1.29.38 hasta que termine.
import json
import subprocess
import time

TOKEN = open("/tmp/ghtk").read().strip()


def api(url: str):
    out = subprocess.run(
        ["curl", "-s", "-H", f"Authorization: token {TOKEN}", url],
        capture_output=True, text=True, check=True,
    ).stdout
    return json.loads(out)


TAG = "v1.29.38"
deadline = time.time() + 22 * 60  # tope 22 min
run_id = None
conclusion = None

while time.time() < deadline:
    runs = api("https://api.github.com/repos/CumbreGEO/cumbre30/actions/runs?per_page=10")
    for r in runs.get("workflow_runs", []):
        if r["head_branch"] == TAG and r["name"].startswith("Build APK"):
            run_id = r["id"]
            status = r["status"]
            conclusion = r["conclusion"]
            print(f"run {run_id}: status={status} conclusion={conclusion}", flush=True)
            if status in ("completed",):
                break
    else:
        time.sleep(45)
        continue
    if status == "completed":
        break
    time.sleep(45)

print("RUN_ID=" + str(run_id))
print("CONCLUSION=" + str(conclusion))
