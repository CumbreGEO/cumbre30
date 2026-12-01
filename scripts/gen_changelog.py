#!/usr/bin/env python3
# Genera download/changelog.md desde el historial de git:
# una entrada por versión (vX.Y.Z), la más nueva primero, con las
# líneas de asunto de todos sus commits resumidas. Los commits
# internos (UUID de sincronización, rapiqo-deploy, etc.) se omiten.
import re
import subprocess

HASH_DATE_SUBJ = "%H|%ad|%s"

out = subprocess.run(
    ["git", "log", f"--format={HASH_DATE_SUBJ}", "--date=short"],
    capture_output=True, text=True, check=True,
).stdout

version_re = re.compile(r"^v(\d+\.\d+\.\d+)")
groups: dict[str, dict] = {}  # version -> {"date":..., "items":[(kind, summary)]}

for line in out.splitlines():
    h, date, subject = line.split("|", 2)
    m = version_re.match(subject)
    if not m:
        continue  # commits internos / de otro proyecto: fuera del changelog
    ver = m.group(1)
    rest = subject[m.end():].strip()
    # clase del cambio: web / APK release / fix, según el prefijo habitual
    low = rest.lower()
    if "release" in low and ("apk" in low or "code" in low):
        kind = "release APK"
    elif low.startswith("web"):
        kind = "web"
    elif low.startswith("fix"):
        kind = "fix"
    else:
        kind = "app"
    # resumen: corta en 170 chars en borde de palabra
    summary = rest
    # quita prefijos que ya quedan en la etiqueta (web:, fix:) o redundantes
    summary = re.sub(r"^(web|fix|app)\s*:\s*", "", summary)
    summary = re.sub(r"^\(code \d+\)\s*", "", summary)
    summary = re.sub(r"^release APK\s*:\s*", "", summary)
    if len(summary) > 170:
        cut = summary[:170].rsplit(" ", 1)[0].rstrip(" ,;:—-(")
        summary = cut + "…"
    g = groups.setdefault(ver, {"date": date, "items": []})
    # la fecha del grupo = la más reciente del grupo (git log va de nuevo a viejo)
    if g["date"] < date:
        g["date"] = date
    g["items"].append((kind, summary))

lines = [
    "# Changelog — Cumbre30",
    "",
    "Registro de cambios del proyecto (web y APK), resumido desde el historial de git.",
    "Cada entrada agrupa todos los commits de esa versión; el detalle completo está en cada commit.",
    "",
]

for ver in sorted(groups, key=lambda v: [int(x) for x in v.split(".")], reverse=True):
    g = groups[ver]
    lines.append(f"## v{ver} — {g['date']}")
    lines.append("")
    seen = set()
    for kind, summary in g["items"]:
        key = summary[:80]
        if key in seen:
            continue  # commits duplicados (mismo cambio re-subido)
        seen.add(key)
        lines.append(f"- **{kind}**: {summary}")
    lines.append("")

lines.append("---")
lines.append("")
lines.append("*Commits internos omitidos: sincronizaciones (UUID), despliegues auxiliares de rapiqo-deploy y notas de infraestructura Vercel.*")
lines.append("")

with open("download/changelog.md", "w", encoding="utf-8") as f:
    f.write("\n".join(lines))

print(f"changelog.md: {len(groups)} versiones, {sum(len(g['items']) for g in groups.values())} cambios")
