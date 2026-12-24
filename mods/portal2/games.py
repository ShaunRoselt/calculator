"""Game roots for the standalone Portal 2 chamber and its derivatives."""
from dataclasses import dataclass
import os
from pathlib import Path


@dataclass(frozen=True)
class Game:
    app_id: str
    directory: str
    content: str
    spawn: str
    block_size: int = 0

    def root(self, portal2):
        if self.content == 'portal2':
            return portal2
        return Path(os.environ.get(self.content.upper() + '_DIR', portal2.parent / self.directory)).resolve()

    def maps(self, portal2):
        path = self.root(portal2) / self.content
        if not (path / 'gameinfo.txt').is_file() or not (path / 'maps').is_dir():
            raise FileNotFoundError(f'Cannot find {self.directory} game files in {path}')
        return path / 'maps'


GAMES = {
    'portal2': Game('620', 'Portal 2', 'portal2', '512 512 -1140'),
    'aperturetag': Game('280740', 'Aperture Tag', 'aperturetag', '512 512 -1140'),
    'twtm': Game('286080', 'Thinking with Time Machine', 'TWTM', '8192 8192 -64', 16384),
}
