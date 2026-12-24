"""Exercise the local chamber destinations without a Steam installation."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

from mods.portal2.games import GAMES


class ChamberGameTests(TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.library = Path(folder.name)
        self.portal = self.library / 'Portal 2'

    def install(self, path):
        (path / 'maps').mkdir(parents=True)
        (path / 'gameinfo.txt').touch()
        return path / 'maps'

    def test_game_content_directories(self):
        portal = self.install(self.portal / 'portal2')
        root = self.library / 'Thinking with Time Machine'
        self.install(root / 'portal2')  # The base game directory also exists in TWTM.
        twtm = self.install(root / 'TWTM')
        tag = self.install(self.library / 'Aperture Tag' / 'aperturetag')
        with patch.dict(os.environ, clear=True):
            self.assertEqual(GAMES['aperturetag'].maps(self.portal), tag)
            self.assertEqual(GAMES['portal2'].maps(self.portal), portal)
            self.assertEqual(GAMES['twtm'].maps(self.portal), twtm)

    def test_separate_library_and_missing_game(self):
        portal = self.install(self.portal / 'portal2')
        other = self.library / 'other' / 'Thinking with Time Machine'
        with patch.dict(os.environ, TWTM_DIR=str(other)):
            with self.assertRaises(FileNotFoundError):
                GAMES['twtm'].maps(self.portal)
            twtm = self.install(other / 'TWTM')
            self.assertEqual(GAMES['twtm'].maps(self.portal), twtm)
            self.assertEqual(GAMES['portal2'].maps(self.portal), portal)

    def test_aperture_tag_override(self):
        root = self.library / 'Alternate library' / 'Aperture Tag'
        with patch.dict(os.environ, APERTURETAG_DIR=str(root), TWTM_DIR=str(self.library)):
            self.install(root / 'portal2')
            with self.assertRaises(FileNotFoundError):
                GAMES['aperturetag'].maps(self.portal)
            maps = self.install(root / 'aperturetag')
            self.assertEqual(GAMES['aperturetag'].maps(self.portal), maps)
