"""Generate the fixtures used by Portal 2 replay builds."""
from pathlib import Path
import sys

root = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(root / 'mods'))
from source1.tests.reference import write_fixture

if __name__ == '__main__':
    write_fixture(root / '.build-tools/portal2/chamber', sys.argv[1:])
