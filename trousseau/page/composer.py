#!/usr/bin/env python3
# Assemble la page de la sauvegarde : source.html, les deux polices, et l'empreinte du script, le seul que la page laisse tourner.
#   python3 trousseau/page/composer.py > <arbre>/app/src/main/assets/sauvegarde.html        puis regenerer.sh
import base64
import hashlib
import re
import sys
from pathlib import Path

ICI = Path(__file__).parent
b64 = lambda octets: base64.b64encode(octets).decode()

page = (ICI / "source.html").read_text(encoding="utf-8")
page = page.replace("@YOUNG_SERIF@", b64((ICI / "young_serif.woff2").read_bytes()))
page = page.replace("@JAKARTA@", b64((ICI / "plus_jakarta_sans.woff2").read_bytes()))
script = re.search(r"<script>(.*?)</script>", page, re.S)[1]
page = page.replace("@EMPREINTE@", b64(hashlib.sha256(script.encode()).digest()))
if page.encode().index(b"<meta charset") > 1000:
    sys.exit("La page ne dit plus son encodage dès le début : les accents s'afficheraient mal.")
sys.stdout.buffer.write(page.encode())
