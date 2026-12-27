"""Logo douzCv en 3D -> public/page_accueil/intro-logo.bin (blender -b --factory-startup --python scripts/intro_logo.py -- <police> <sortie>).
Format : u32 nombre de pièces ; par pièce u32 sommets, u32 indices ; puis, par pièce, i16x4 (position*2048, matière), i8x4 (normale), u16 indices."""
import bpy, bmesh, sys, struct, math
from mathutils import Matrix
FONT, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
font = bpy.data.fonts.load(FONT)
NAVY, YELLOW = 0, 1

def to_mesh(obj):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    bpy.data.objects.remove(obj)
    return me

def link(data):
    o = bpy.data.objects.new('p', data); bpy.context.scene.collection.objects.link(o); return o

def curve_setup(cu, depth, bevel, res):
    cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
    cu.extrude = depth / 2 - bevel; cu.bevel_depth = bevel; cu.bevel_resolution = res; cu.offset = -bevel * .55

def glyph(ch, height, depth, bevel, res=3):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = ch; cu.font = font; cu.size = 1; cu.resolution_u = 5
    curve_setup(cu, .01, 0, 0); cu.offset = 0
    me = to_mesh(link(cu)); h = max(v.co.y for v in me.vertices) - min(v.co.y for v in me.vertices)
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = ch; cu.font = font; cu.size = height / h; cu.resolution_u = 5
    curve_setup(cu, depth, bevel, res)
    me = to_mesh(link(cu)); return center(me)

def center(me):
    xs, ys = [v.co.x for v in me.vertices], [v.co.y for v in me.vertices]
    me.transform(Matrix.Translation((-(min(xs) + max(xs)) / 2, -(min(ys) + max(ys)) / 2, 0))); return me

def poly(loops, depth, bevel, res=2):
    cu = bpy.data.curves.new('d', 'CURVE'); curve_setup(cu, depth, bevel, res); cu.offset = 0
    for pts in loops:
        sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1); sp.use_cyclic_u = True
        for p, (x, y) in zip(sp.points, pts): p.co = (x, y, 0, 1)
    return to_mesh(link(cu))

def rbox(w, h, d, r, seg, res=4):
    """Boîte aux coins ronds : contour arrondi, puis arêtes bombées."""
    pts = []
    for cx, cy, a0 in ((w/2-r, h/2-r, 0), (-w/2+r, h/2-r, 90), (-w/2+r, -h/2+r, 180), (w/2-r, -h/2+r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg); pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    b = min(r * .8, d * .42)
    s = [((x) * (w - 2*b) / w, (y) * (h - 2*b) / h) for x, y in pts]
    return poly([s], d, b, res)

def torus(R, r, z, major=52, minor=7):
    bm = bmesh.new(); ring = []
    for i in range(major):
        a = 2 * math.pi * i / major
        ring.append([bm.verts.new(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), z + r * .8 * math.sin(b))) for b in (2 * math.pi * j / minor for j in range(minor))])
    for i in range(major):
        for j in range(minor):
            bm.faces.new((ring[i][j], ring[(i+1) % major][j], ring[(i+1) % major][(j+1) % minor], ring[i][(j+1) % minor]))
    me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free(); return me

def dpath(x0, x1, y0, y1):
    """D du tampon, en unités du SVG (64), y vers le haut."""
    r = (y1 - y0) / 2; cy = (y0 + y1) / 2; n = 14
    return [(x0, y0)] + [(x1 - r + r * math.sin(math.pi * i / n), cy - r * math.cos(math.pi * i / n)) for i in range(n + 1)] + [(x0, y1)]

def place(me, scale=1, dx=0, dy=0, dz=0, rot=0):
    me.transform(Matrix.Translation((dx, dy, dz)) @ Matrix.Rotation(math.radians(rot), 4, 'Z') @ Matrix.Diagonal((scale, scale, 1, 1))); return me

parts = [[(glyph(c, 1, .34, .055), NAVY)] for c in 'DOUZ']
# Plaque CV : bord bleu nuit, face jaune, lettres en relief.
c, v = glyph('C', .66, .16, .03, 2), glyph('V', .66, .16, .03, 2)
wc, wv = (max(p.co.x for p in m.vertices) * 2 for m in (c, v)); gap = .035; tot = wc + wv + gap
parts.append([(rbox(1.3, .96, .30, .13, 6), NAVY), (rbox(1.17, .83, .12, .08, 5), YELLOW)] )
place(parts[-1][1][0], dz=.125)
parts[-1] += [(place(c, dx=-tot/2 + wc/2, dz=.21), NAVY), (place(v, dx=tot/2 - wv/2, dz=.21), NAVY)]
# Tampon : tuile épaisse, deux anneaux et le D (inclinés de 10 degrés comme dans le logo).
k = 1.24 / 64; Z = .24
D = poly([dpath(25-32, 43.5-32, -11, 11), [(x, y) for x, y in reversed(dpath(30-32, 38-32, -5.5, 5.5))]], .16/k*1, .035/k, 2)
D.transform(Matrix.Diagonal((k, k, k, 1)))
dash = []
for i in range(23):
    a = 360 / 23 * i
    m = rbox(.075, .032, .05, .012, 1, 1); dash.append((place(m, dx=17.5 * k * math.cos(math.radians(a)), dy=17.5 * k * math.sin(math.radians(a)), dz=Z, rot=a + 90), YELLOW))
stamp = [(torus(22 * k, 1.9 * k, Z), YELLOW), (place(D, dz=Z + .03), YELLOW)] + dash
for m, _ in stamp: m.transform(Matrix.Rotation(math.radians(10), 4, 'Z'))
parts.append([(rbox(1.24, 1.24, .5, .3, 8), NAVY)] + stamp)

heads, blobs = [], []
for part in parts:
    verts, index, tris = [], {}, []
    for me, mat in part:
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
        me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(38))
        nor = me.corner_normals
        for t in me.polygons:
            for li in t.loop_indices:
                co = me.vertices[me.loops[li].vertex_index].co; n = nor[li].vector
                key = (*(round(max(-3.9, min(3.9, c)) * 2048) for c in co), mat, *(round(c * 127) for c in n), 0)
                if key not in index: index[key] = len(verts); verts.append(key)
                tris.append(index[key])
    heads.append(struct.pack('<II', len(verts), len(tris)))
    b = b''.join(struct.pack('<4h', *v[:4]) for v in verts) + b''.join(struct.pack('<4b', *v[4:]) for v in verts) + struct.pack(f'<{len(tris)}H', *tris)
    blobs.append(b + b'\0' * (-len(b) % 4))
    print('PIECE', len(verts), 'sommets', len(tris) // 3, 'triangles', 'x', min(v[0] for v in verts)/2048, max(v[0] for v in verts)/2048, 'y', min(v[1] for v in verts)/2048, max(v[1] for v in verts)/2048, 'z', max(v[2] for v in verts)/2048)
open(OUT, 'wb').write(struct.pack('<I', len(parts)) + b''.join(heads) + b''.join(blobs))
