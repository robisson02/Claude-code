# Réduit les deux polices de Trousseau aux caractères du français, pour la page de la sauvegarde. À relancer si elles changent.
#   pip install fonttools brotli && python3 reduire.py <arbre>/app/src/main/res/font
import sys
from io import BytesIO
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ICI = Path(__file__).parent
LETTRES = set(range(0x20, 0x7F)) | set(map(ord, "ÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŸŒÆàâäçéèêëîïôöùûüÿœæñÑáíóúÁÍÓÚãõßåÅøØ«»’‘“”–—…·•€£°²³ªº№©\u00a0\u202f×"))


def reduire(nom, traits, axe=None):
    police = TTFont(Path(sys.argv[1]) / f"{nom}.ttf")
    if axe:
        etape = BytesIO()
        instantiateVariableFont(police, axe).save(etape)
        police = TTFont(etape)
    o = subset.Options()
    o.flavor, o.layout_features, o.name_IDs, o.hinting = "woff2", traits, [0, 1, 2, 13, 14], False  # 0, 13 et 14 : auteurs et licence
    o.notdef_outline = True
    o.drop_tables += ["DSIG"]
    s = subset.Subsetter(o)
    s.populate(unicodes=LETTRES)
    s.subset(police)
    police.flavor = "woff2"
    police.save(ICI / f"{nom}.woff2")
    print(nom, (ICI / f"{nom}.woff2").stat().st_size, "octets")


reduire("young_serif", ["kern", "liga", "ccmp", "locl", "mark"])
reduire("plus_jakarta_sans", ["kern", "liga", "ccmp", "locl", "mark", "tnum"], {"wght": (400, 400, 700)})
