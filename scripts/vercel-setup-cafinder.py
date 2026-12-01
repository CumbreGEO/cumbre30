#!/usr/bin/env python3
"""Deja listo el proyecto cafindercl en Vercel (equipo cumbre-geo):
verifica el token, lista proyectos, toma rapiqo como referencia,
crea/confirmca el proyecto cafindercl y adjunta el dominio
cafindercl.cumbregeo.cl. El token se lee de /tmp/vtk; nunca se imprime."""
import json
import sys
import urllib.error
import urllib.request

TOKEN = open("/tmp/vtk").read().strip()
BASE = "https://api.vercel.com"
TEAM = "team_Byn2cr5Hs58buT28qNxchfGW"
DOM = "cafindercl.cumbregeo.cl"


def req(method, path, body=None, params=""):
    url = f"{BASE}{path}?teamId={TEAM}{params}"
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(url, data=data, method=method, headers={
        "Authorization": f"Bearer {TOKEN}",
        "Content-Type": "application/json",
    })
    try:
        with urllib.request.urlopen(r, timeout=30) as resp:
            raw = resp.read().decode()
            return resp.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode())
        except Exception:
            return e.code, {}


def main():
    # 1. Token valido y usuario
    st, user = req("GET", "/v2/user")
    if st != 200:
        print(f"[FALLO] token invalido: HTTP {st} -> {json.dumps(user)[:300]}")
        sys.exit(1)
    uname = (user.get("user") or {}).get("username") or (user.get("user") or {}).get("email")
    print(f"[OK] token valido (usuario: {uname})")

    # 2. Proyectos del equipo
    st, data = req("GET", "/v9/projects", params="&limit=100")
    if st != 200:
        print(f"[FALLO] listar proyectos: HTTP {st} -> {json.dumps(data)[:300]}")
        sys.exit(1)
    projects = {p["name"]: p for p in data.get("projects", [])}
    print(f"[OK] proyectos en el equipo: {sorted(projects)}")

    # 3. Referencia rapiqo
    ref = {}
    for name, p in projects.items():
        if "rapiqo" in name.lower():
            st2, doms = req("GET", f"/v9/projects/{p['id']}/domains")
            ref = {
                "name": name,
                "id": p["id"],
                "framework": (p.get("framework") or "(auto)"),
                "domains": [d.get("name") for d in doms.get("domains", [])] if st2 == 200 else "?",
            }
            print(f"[REF] rapiqo -> {json.dumps(ref)}")

    # 4. Proyecto cafindercl: crear si no existe
    target = None
    for name, p in projects.items():
        if name.lower().replace("-", "").replace("_", "") == "cafindercl":
            target = p
    if target:
        print(f"[OK] proyecto existe: {target['name']} (id {target['id']})")
    else:
        st3, created = req("POST", "/v12/projects", body={"name": "cafindercl"})
        if st3 in (200, 201):
            target = created
            print(f"[OK] proyecto creado: {created['name']} (id {created['id']})")
        else:
            print(f"[FALLO] crear proyecto: HTTP {st3} -> {json.dumps(created)[:400]}")
            sys.exit(1)

    # 5. Dominio
    st4, domres = req("POST", f"/v9/projects/{target['id']}/domains", body={"name": DOM})
    if st4 in (200, 201):
        print(f"[OK] dominio adjuntado: {json.dumps({k: domres.get(k) for k in ('name', 'verified', 'projectId')})}")
    else:
        err = domres.get("error", {})
        code = err.get("code", "?")
        if code in ("domain_already_in_use", "domain_taken") :
            print(f"[AVISO] el dominio ya esta asignado ({code}); verificando...")
        else:
            print(f"[FALLO] adjuntar dominio: HTTP {st4} -> {json.dumps(domres)[:400]}")

    st5, doms = req("GET", f"/v9/projects/{target['id']}/domains")
    if st5 == 200:
        for d in doms.get("domains", []):
            print(f"[DOM] {d.get('name')} verified={d.get('verified')} "
                  f"prodRedirect={d.get('redirect')} intendedFor={d.get('intendedFor')}")
    else:
        print(f"[FALLO] leer dominios del proyecto: HTTP {st5}")

    # 6. Deployments existentes en el proyecto
    st6, dep = req("GET", "/v6/deployments", params=f"&projectId={target['id']}&limit=5")
    if st6 == 200:
        lista = dep.get("deployments", [])
        if not lista:
            print("[DEPLOY] sin deployments todavia (esperado: la app se despliega desde el otro chat)")
        for d in lista:
            print(f"[DEPLOY] {d.get('uid')} {d.get('state')}/{d.get('readyState')} "
                  f"target={d.get('target')} url={d.get('url')}")


if __name__ == "__main__":
    main()
