#!/usr/bin/env python3
"""Verificacion final: config del proyecto cafindercl vs rapiqo, y estado HTTP."""
import json
import urllib.request

TOKEN = open("/tmp/vtk").read().strip()
BASE = "https://api.vercel.com"
TEAM = "team_Byn2cr5Hs58buT28qNxchfGW"


def req(method, path):
    r = urllib.request.Request(f"{BASE}{path}?teamId={TEAM}", method=method, headers={
        "Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"})
    with urllib.request.urlopen(r, timeout=30) as resp:
        return json.loads(resp.read().decode() or "{}")


for prj in ("cafindercl", "rapiqo"):
    p = req("GET", f"/v12/projects/{prj}")
    info = {
        "name": p.get("name"),
        "framework": p.get("framework"),
        "buildCommand": p.get("buildCommand"),
        "installCommand": p.get("installCommand"),
        "rootDirectory": p.get("rootDirectory") or None,
        "autoAssignDomains": p.get("autoAssignDomain"),
        "git": bool(p.get("link")),
        "gitRepo": (p.get("link") or {}).get("repo"),
    }
    print(prj, "->", json.dumps(info, ensure_ascii=False))

# Estado HTTP actual del dominio
try:
    r = urllib.request.Request("http://cafindercl.cumbregeo.cl", method="GET")
    with urllib.request.urlopen(r, timeout=15) as resp:
        print("HTTP cafindercl:", resp.status)
except Exception as e:
    print("HTTP cafindercl:", getattr(e, "code", e))
