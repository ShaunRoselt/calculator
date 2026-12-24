"""VMF primitives and a sealed, unlit chamber for Source 1 calculators."""


def block(name, fields, other=''):
    lines = [name, '{']
    lines.extend(f'"{key}" "{value}"' for key, value in fields.items())
    return '\n'.join([*lines, other, '}', ''])


def box(start, end):
    sides = ''
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3
        for positive in (False, True):
            p = list(start)
            p[a] = end[a] if positive else start[a]
            q, r = p.copy(), p.copy()
            q[b], r[c] = end[b], end[c]
            if positive:
                q, r = r, q
            plane = ' '.join('(%d %d %d)' % tuple(v) for v in [p, q, r])
            u = '0 1 0' if a == 0 else '1 0 0'
            v = '0 -1 0' if a == 2 else '0 0 -1'
            sides += block('side', dict(plane=plane, material='tools/toolsblack',
                uaxis=f'[{u} 0] 0.25', vaxis=f'[{v} 0] 0.25', lightmapscale=32))
    return block('solid', {}, sides)


def room(minimum=(-1152, -1152, -1152), maximum=(1152, 1152, 1152)):
    walls = ''
    for i in range(3):
        for sign in [-1, 1]:
            lo, hi = list(minimum), list(maximum)
            lo[i] = minimum[i] - 64 if sign < 0 else maximum[i]
            hi[i] = lo[i] + 64
            walls += box(lo, hi)
    return block('world', dict(id=1, classname='worldspawn', skyname='sky_black_nofog'), walls)
