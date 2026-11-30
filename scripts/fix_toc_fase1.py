# ============================================================
# fix_toc_fase1.py — elimina SOLO el stub duplicado del TOC.
# add_toc_placeholders.py deja, junto a su entrada literal
# «Resumen ejecutivo…1», un hyperlink-_Toc1 con un campo PAGEREF
# de resultado vacío (línea sin número de página). El hyperlink
# vive DENTRO del párrafo que abre el campo TOC (begin+instrText+
# separate), así que hay que borrar únicamente el elemento
# <w:hyperlink>, jamás el párrafo (el campo TOC debe sobrevivir
# para que Word lo regenere al «Actualizar campos»).
# Uso: python3 scripts/fix_toc_fase1.py <archivo.docx>
# ============================================================
import re
import sys
import zipfile

path = sys.argv[1]
with zipfile.ZipFile(path) as z:
    data = {n: z.read(n) for n in z.namelist()}

xml = data["word/document.xml"].decode("utf-8")

# solo el hyperlink del stub (contiene el PAGEREF _Toc1); el párrafo
# del campo TOC (begin/instrText/separate) queda intacto.
patron = re.compile(r'<w:hyperlink [^>]*w:anchor="_Toc1"[^>]*>(?:(?!</w:hyperlink>).)*?</w:hyperlink>', re.S)
xml2, n = patron.subn("", xml)
if n == 0:
    print("No se encontró el stub hyperlink _Toc1 (¿ya corregido?)")
    sys.exit(0)

# verificación de integridad del campo TOC
assert "TOC \\h" in xml2 or "TOC \\o" in xml2, "el campo TOC desapareció: abortado"
begin = xml2.count('fldCharType="begin"')
separate = xml2.count('fldCharType="separate"')
end = xml2.count('fldCharType="end"')
print(f"campos fldChar tras el parche: begin={begin} separate={separate} end={end}")

data["word/document.xml"] = xml2.encode("utf-8")
with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
    for name, content in data.items():
        z.writestr(name, content)
print(f"Eliminado(s) {n} hyperlink stub; OK:", path)
