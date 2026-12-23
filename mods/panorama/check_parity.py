"""Run the generated JavaScript controllers without starting a game."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from xml.etree import ElementTree as ET

SOURCE = Path(__file__).resolve().parent
sys.path.insert(0, str(SOURCE.parent / "dota2"))
from build import sources
from build_ui import generate
from compiler import ADDON, bundle


def check():
    with tempfile.TemporaryDirectory() as directory:
        folder = Path(directory)
        sources(folder)
        bundle("cs2", folder / "cs2.mjs")
        bundle("source1", folder / "source1.mjs")
        path = Path("panorama/layout/custom_game/calculator.xml")
        layout = ET.parse(folder / path)
        generate(ADDON, folder / "cs2")
        cs2 = ET.parse(folder / "cs2" / path)
        # Dota loads its controller through a script include. The UI itself must match CS2.
        layout.getroot().remove(layout.find("scripts"))
        if ET.tostring(cs2.getroot()) != ET.tostring(layout.getroot()):
            raise ValueError("Dota 2 and CS2 calculator layouts differ")
        panels = [(node.get("id"), node.tag) for node in layout.iter() if node.get("id")]
        if len(dict(panels)) != len(panels):
            raise ValueError("Duplicate Panorama panel IDs")
        print(f"Identical CS2 and Dota 2 calculator layouts ({len(panels)} named panels).", flush=True)
        subprocess.run(
            ["node", SOURCE / "check_parity.js", folder / "cs2.mjs",
             folder / "panorama/scripts/custom_game/calculator.js", folder / "source1.mjs"],
            cwd=ADDON, input=json.dumps(panels), text=True, check=True,
        )


if __name__ == "__main__":
    check()
