"""Point a .docx copy's embedded Stylistic task pane at the lab add-in and make it open on load.

Usage: python -I embed-lab-pane.py <copy.docx> [lab-addin-id]

The production pane reference (b821964a-...) is swapped for the lab add-in
(9e9b0fbe-..., registered under HKCU\\Software\\Microsoft\\Office\\16.0\\WEF\\Developer),
and the pane is made visible, so the lab pane opens by itself and calls /lab-autorun.
Run it on a COPY only; it rewrites the file in place.
"""

import os
import sys
import zipfile

PROD_REFERENCE = b"b821964a-4f1e-4939-83c8-0ddba48f3dff"
LAB_REFERENCE = b"9e9b0fbe-a432-48ec-b9b0-bb413072c236"


def main(path: str, lab: bytes) -> None:
    tmp = path + ".tmp"
    with zipfile.ZipFile(path) as zin, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            if item.filename.startswith("word/webextensions/webextension") and item.filename.endswith(".xml"):
                data = data.replace(PROD_REFERENCE, lab)
                data = data.replace(b'00000000-0000-0000-0000-000000000000', lab)
                assert lab in data, "lab reference not set"
            if item.filename == "word/webextensions/taskpanes.xml":
                data = data.replace(b'visibility="0"', b'visibility="1"')
            zout.writestr(item, data)
    os.replace(tmp, path)
    print("patched", path)


if __name__ == "__main__":
    lab = sys.argv[2].encode() if len(sys.argv) > 2 else LAB_REFERENCE
    main(sys.argv[1], lab)
