"""Reopen the delivered Blender studies and check metric features and sight lines.

Run from the root with blender -b --python-exit-code 1 -P scripts/vehicles/verify_native.py
These checks are consistency tests, not evidence that the references are exact.
"""
import json
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


ROOT = Path(__file__).resolve().parents[2]
FOLDER = ROOT / 'build/vehicles'
catalog = json.loads((ROOT / 'assets/vehicles/catalog.json').read_text())
objects = bpy.data.objects


def coords(obj):
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    return [evaluated.matrix_world @ v.co for v in evaluated.data.vertices]


def bounds(obj, axis):
    values = [v[axis] for v in coords(obj)]
    return min(values), max(values)


def check(name, value, target):
    assert abs(value - target) < .001, (name, value, target)
    print('  ', name, round(value, 6))


def verify_ft(record):
    features = record['measuredFeatures']
    hull = [bounds(mesh, 1) for mesh in objects if mesh.type == 'MESH' and mesh.parent and mesh.parent.name != 'FT_TAIL']
    check('Length without tail', max(v for u, v in hull) - min(u for u, v in hull), 4.1)
    check('Clearance', bounds(objects['Fond de caisse'], 2)[0], features['hullClearance'])
    front = sum(bounds(objects['Poulie en bois'], 1)) / 2
    rear = sum(bounds(objects['Barbotin'], 1)) / 2
    check('Wheelbase', front - rear, features['idlerSprocketWheelbase'])
    # Two sides of each 8-vertex link and each pair of 24- or 20-sided wheels.
    check('Links per side', len(objects['Tuiles'].data.vertices) / 16, features['trackLinksPerSide'])
    check('Sprocket teeth', len(objects['Denture'].data.vertices) / 16, features['sprocketTeeth'])
    check('Bogie wheels per side', len(objects['Galets en acier'].data.vertices) / (24 * 4), 9)
    check('Upper rollers per side', len(objects['Rouleaux porteurs'].data.vertices) / (20 * 4),
          features['upperRollersPerSide'])
    xs = sorted(v.x for v in coords(objects['Tuiles']) if v.x > 0)
    check('Gauge', xs[-1] + xs[0], features['trackGauge'])
    check('Link width', xs[-1] - xs[0], features['trackWidth'])
    for role in ('commander', 'driver'):
        eye = objects['SOCKET_' + role].matrix_world.translation
        hit = bpy.context.scene.ray_cast(bpy.context.evaluated_depsgraph_get(), eye, Vector((0, 1, 0)))
        assert not hit[0], (role, hit[4])


def verify_tiger():
    check('Floor clearance', bounds(objects['Caisse inférieure'], 2)[0], .47)
    check('Upper hull', bounds(objects['Superstructure'], 2)[1], 1.78)
    check('Bore axis', objects['PIVOT_GUN'].matrix_world.translation.z, 2.195)
    check('Turret offset', objects['PIVOT_TURRET'].matrix_world.translation.y, -.165)
    check('Links per side', len(objects['Patins de combat'].data.vertices) / 16, 96)
    check('Wheels per side', len(objects['Bandages 800 × 75'].data.vertices) / (40 * 4), 20)
    xs = sorted(v.x for v in coords(objects['Patins de combat']) if v.x > 0)
    check('Link width', xs[-1] - xs[0], .72)


def verify_cabin(record):
    # Closed rehearsal shells use LINER walls when the exterior is hidden.
    # Check the camera against these inner surfaces at the neutral pose.
    verts, faces = [], []
    for obj in objects:
        if obj.type != 'MESH' or not obj.name.startswith('ESTIMATE_'):
            continue
        offset = len(verts)
        verts.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        faces.extend([offset + k for k in p.vertices] for p in obj.data.polygons)
    tree = BVHTree.FromPolygons(verts, faces)
    for seat in record['crew']:
        name = 'SOCKET_' + seat['role']
        matrix = objects[name].matrix_world
        eye = matrix.translation
        distance = tree.find_nearest(eye)[3]
        assert distance > .1, (record['id'], name, 'clearance', distance)
        for x in (-1, 0, 1):
            for z in (-1, -.3, 0, .7):
                aim = matrix.to_quaternion() @ Vector((x, 1, z))
                hit = tree.ray_cast(eye, aim)
                assert hit[0] is not None and hit[3] > .09, (record['id'], name, x, z, hit[3])


total = 0
for item in catalog:
    path = FOLDER / (item['id'] + '.blend')
    bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False)
    objects = bpy.data.objects
    scene = bpy.context.scene
    assert scene.unit_settings.system == 'METRIC' and scene.unit_settings.scale_length == 1
    assert objects.get(item['id'])
    assert {obj.name for obj in objects if obj.name.startswith('SOCKET_')} == {
        'SOCKET_' + seat['role'] for seat in item['crew']
    }
    if item['id'] == 'renault-ft':
        verify_ft(item)
    else:
        verify_cabin(item)
    if item['id'] == 'tiger-i':
        verify_tiger()
    total += len(item['crew'])
    print('REOPENED', item['id'], len(item['crew']), flush=True)
print('NATIVE_TOTAL', len(catalog), total)
