"""Give the calculator a single empty BSP leaf above the spawn room."""
from struct import pack, unpack_from, pack_into


def display_room(room, l4d2):
    # VBSP splits large rooms into 1024-unit blocks and the client sorts
    # translucent graphics separately per leaf. Keep the compiled spawn
    # geometry intact and place all screen planes in one camera-only leaf.
    if room[:4] != b'VBSP' or unpack_from('<i', room, 4)[0] != 21:
        raise ValueError('Expected the Source 1 calculator room (VBSP 21)')
    data = bytearray(room)
    if not l4d2:
        pack_into('<i', data, 4, 20)
    # L4D2 stores the version before each lump's offset and size.
    header = 12 if l4d2 else 8

    def read(index):
        start, size = unpack_from('<ii', room, header + 16*index)
        return room[start:start+size]

    def write(index, value):
        data.extend(bytes(-len(data) % 4))
        pack_into('<ii', data, header + 16*index, len(data), len(value))
        data.extend(value)

    planes, nodes, leaves = read(1), read(5), read(10)
    if len(nodes) % 32 or len(leaves) % 32 or len(planes) % 20:
        raise ValueError('Unexpected room lump format')
    write(1, planes + pack('<4fi', 0, 0, 1, 2048, 2) + pack('<4fi', 0, 0, -1, -2048, 2))
    # Preserve the original root and children by moving only node zero.
    root = pack('<iii6hHHhh', len(planes)//20, -1-len(leaves)//32, len(nodes)//32,
                -16000, -16000, -2048, 16000, 16000, 16000, 0, 0, 0, 0)
    write(5, root + nodes[32:] + nodes[:32])
    write(10, leaves + pack('<ihH6h4Hhh', 0, 0, 513, -16000, -16000, 2048,
                            16000, 16000, 16000, 0, 0, 0, 0, -1, 0))
    return data
