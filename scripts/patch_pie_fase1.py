# ============================================================
# patch_pie_fase1.py — post-proceso del informe FASE 1
# 1) Elimina <w:pgNumType/> vacíos (confunden a WPS).
# 2) Parcha los pies de página: primer footer referenciado
#    (prefacio) = PAGE \* ROMAN; segundo (cuerpo) = PAGE \* arabic.
# Uso: python3 scripts/patch_pie_fase1.py <archivo.docx>
# ============================================================
import re
import sys
import zipfile

path = sys.argv[1]
with zipfile.ZipFile(path) as z:
    data = {n: z.read(n) for n in z.namelist()}

doc = data["word/document.xml"].decode("utf-8")
doc = doc.replace("<w:pgNumType/>", "")

ids = re.findall(r'<w:footerReference w:type="default" r:id="(rId\d+)"/>', doc)
rels = data["word/_rels/document.xml.rels"].decode("utf-8")
id2target = dict(re.findall(r'Id="(rId\d+)"[^>]*Target="(footer\d+\.xml)"', rels))
orden = []
for rid in ids:
    t = id2target.get(rid)
    if t and t not in orden:
        orden.append(t)

formatos = ["ROMAN", "arabic"]
for target, fmt in zip(orden, formatos):
    key = "word/" + target
    if key in data:
        xml = data[key].decode("utf-8")
        xml, n = re.subn(
            r'(<w:instrText[^>]*>)\s*PAGE\s*(</w:instrText>)',
            r'\1 PAGE \\* ' + fmt + r' \\* MERGEFORMAT \2',
            xml,
        )
        data[key] = xml.encode("utf-8")
        print(f"{target}: {n} campo(s) PAGE -> \\* {fmt}")

data["word/document.xml"] = doc.encode("utf-8")
with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
    for n, d in data.items():
        z.writestr(n, d)
print("OK:", path)
