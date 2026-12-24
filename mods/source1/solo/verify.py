"""Check the two release packages independently of the installed games."""
from io import BytesIO
from pathlib import Path
from struct import unpack_from
from zipfile import ZipFile
from zlib import crc32

ROOT = Path(__file__).resolve().parents[3]/'.build-tools'
NAME = 'roselt_calculator'


def read_vpk(data):
    # The L4D2 authoring tools emit a single-file VPK v1. Entries may
    # store the beginning of each file in the directory as preload data.
    signature, version, size = unpack_from('<III', data)
    assert signature == 0x55AA1234 and version == 1
    pos = 12
    result = {}

    def token():
        nonlocal pos
        end = data.index(b'\0', pos, 12+size)
        value = data[pos:end].decode()
        pos = end+1
        return value

    while extension := token():
        while folder := token():
            while base := token():
                checksum, preload, index, offset, length, end = unpack_from('<IHHIIH', data, pos)
                assert index == 0x7fff and end == 0xffff
                pos += 18
                start = 12+size+offset
                value = data[pos:pos+preload] + data[start:start+length]
                pos += preload
                assert len(value) == preload+length and crc32(value) == checksum
                path = ('' if folder == ' ' else folder+'/') + base+'.'+extension
                assert path not in result
                result[path] = value
    assert pos == 12+size
    return result


def check_map(data, left):
    assert data[:4] == b'VBSP' and unpack_from('<I', data, 4)[0] == (21 if left else 20)

    def lump(i):
        offset, length = unpack_from('<II', data, (12 if left else 8)+16*i)
        assert offset+length <= len(data)
        return data[offset:offset+length]

    entities = lump(0)
    assert entities.count(b'"classname" "env_sprite"') == 1252
    assert b'roselt/main.nut' in entities and b'point_viewcontrol' in entities
    with ZipFile(BytesIO(lump(40))) as pak:
        assert pak.testzip() is None
        main = pak.read('scripts/vscripts/roselt/main.nut')
        for marker in (b'SendToConsole(', b'rc_local_dev', b'replayBatch(', b'rc_probe'):
            assert marker not in main
        if left:
            assert pak.read('stringtable_dictionary.dct')
            assert pak.read('scripts/vscripts/roselt/quiet.nut')
        return {key:pak.getinfo(key).CRC for key in pak.namelist() if key.startswith('materials/')}


if __name__ == '__main__':
    tf = check_map((ROOT/'tf2'/f'{NAME}.bsp').read_bytes(), False)
    addon = read_vpk((ROOT/'l4d2'/f'{NAME}.vpk').read_bytes())
    assert b'550' in addon['addoninfo.txt']
    assert NAME.encode() in addon[f'missions/{NAME}.txt']
    assert addon[f'materials/vgui/maps/{NAME}.vtf']
    left = check_map(addon[f'maps/{NAME}.bsp'], True)
    assert left == tf and 'materials/sprites/roselt_map/awards.vtf' in tf
    print(f'Checked both packages and {len(tf)} matching material and texture files.')
