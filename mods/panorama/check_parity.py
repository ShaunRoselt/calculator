"""Run the generated JavaScript controllers without starting a game."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from xml.etree import ElementTree as ET

SOURCE = Path(__file__).resolve().parent
sys.path.insert(0, str(SOURCE.parent / "dota2"))
sys.path.insert(0, str(SOURCE.parent))
from build import sources
from p2ce.build import sources as p2ce_sources
from build_ui import generate
from compiler import ADDON, bundle


def check():
    with tempfile.TemporaryDirectory() as directory:
        folder = Path(directory)
        sources(folder)
        p2ce_sources(folder / "p2ce")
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
        for filename in ("calculator.xml", "roselt_boot.xml"):
            strata = ET.parse(folder / "p2ce" / path.with_name(filename))
            if any("{s:text}" in node.get("text", "").lower() for node in strata.iter()):
                raise ValueError(f"P2:CE {filename} conflicts with the native Settings dialog variable Text")
            if panels != [(node.get("id"), node.tag) for node in strata.iter() if node.get("id")]:
                raise ValueError(f"P2:CE controls in {filename} differ from the Source 2 HUD")
        print(f"Matching CS2, Dota 2 and P2:CE controls ({len(panels)} named panels).", flush=True)
        subprocess.run(
            ["node", SOURCE / "check_parity.js", folder / "cs2.mjs",
             folder / "panorama/scripts/custom_game/calculator.js", folder / "source1.mjs",
             folder / "p2ce/panorama/scripts/roselt/calculator.js"],
            cwd=ADDON, input=json.dumps(panels), text=True, check=True,
        )


if __name__ == "__main__":
    check()
