#!/usr/bin/env python3
"""Build a single-mesh, gray blockout room from the two supplied multi-view references.
All dimensions are approximate and expressed in metres. The exported GLB is one mesh
node containing the complete room, wall masses, table, and exactly two chairs.
"""
from pathlib import Path
import numpy as np
import trimesh

OUT_DIR = Path('/home/ubuntu/room_3d_model')
OUT_DIR.mkdir(parents=True, exist_ok=True)
OUT_GLB = OUT_DIR / 'unified_gray_room_refined_base.glb'

# Neutral grayscale materials only, in keeping with the reference blockout.
GRAY = (158, 159, 166, 255)
GRAY_LIGHT = (174, 175, 182, 255)
GRAY_DARK = (143, 144, 151, 255)
GRID_GRAY = (137, 138, 145, 255)

parts = []
def box(name, center, size, color=GRAY, bevel=0.0):
    if bevel > 0:
        half = np.asarray(size, dtype=float) / 2.0
        cut = min(bevel, float(half.min()) * 0.40)
        points = []
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    points.extend([
                        (sx*(half[0]-cut), sy*half[1], sz*half[2]),
                        (sx*half[0], sy*(half[1]-cut), sz*half[2]),
                        (sx*half[0], sy*half[1], sz*(half[2]-cut)),
                    ])
        mesh = trimesh.convex.convex_hull(np.asarray(points))
    else:
        mesh = trimesh.creation.box(extents=size)
    mesh.apply_translation(center)
    mesh.visual.vertex_colors = color
    mesh.metadata['name'] = name
    parts.append(mesh)
    return mesh

# Room dimensions: 14.0 x 8.6 m. The continuous floor and all four perimeter
# walls make a complete enclosed environment (low front parapet remains present).
W, D = 14.0, 8.6
floor_top = 0.12
box('Continuous floor slab', (W/2, D/2, 0.06), (W, D, 0.12), GRAY)

# Subtle regular floor-joint grid, matching the tiled blockout visible in the refs.
# Lines sit flush on the floor and remain the same neutral gray family.
for x in range(1, 14):
    box(f'Floor joint X{x}', (float(x), D/2, floor_top + 0.002), (0.012, D-0.10, 0.004), GRID_GRAY)
for y in range(1, 9):
    box(f'Floor joint Y{y}', (W/2, float(y), floor_top + 0.002), (W-0.10, 0.012, 0.004), GRID_GRAY)

# Continuous perimeter: tall rear wall, low front wall and continuous low side
# walls. Block masses overlap the walls to read as attached wall reliefs/columns.
wall_t = 0.38
box('Rear continuous wall', (W/2, D-wall_t/2, 2.42), (W-0.36, wall_t, 4.60), GRAY)
box('Front continuous low wall', (W/2, wall_t/2, 0.73), (W-0.36, wall_t, 1.22), GRAY)
box('Left continuous low wall', (wall_t/2, D/2, 0.73), (wall_t, D-0.36, 1.22), GRAY)
box('Right continuous low wall', (W-wall_t/2, D/2, 0.73), (wall_t, D-0.36, 1.22), GRAY)

# Rear-wall reliefs and tall columns. Their irregular widths, depths and heights
# reproduce the stepped, nonuniform skyline in the front/back/overhead views.
rear_blocks = [
    (0.72, 1.05, 3.55, 0.95, 0.82),
    (1.85, 0.70, 2.35, 0.72, 0.62),
    (3.15, 0.62, 1.90, 1.02, 0.60),
    (4.48, 0.72, 1.55, 0.80, 0.66),
    (6.02, 0.66, 1.10, 1.35, 0.60),
    (8.15, 0.72, 1.28, 1.45, 0.62),
    (9.72, 0.62, 1.82, 0.82, 0.66),
    (10.88, 0.74, 2.30, 0.86, 0.70),
    (12.15, 0.72, 3.70, 1.02, 0.82),
    (13.25, 0.66, 2.55, 0.70, 0.65),
]
for i, (x, width, height, depth, _z_hint) in enumerate(rear_blocks):
    zcenter = floor_top + height/2
    box(f'Rear stepped block {i+1}', (x, 7.85, zcenter), (width, depth, height), GRAY_LIGHT if i % 3 == 0 else GRAY)
# Lower stepped ledges along the rear wall.
for i, (x, width, depth, height) in enumerate([
    (2.55, 1.10, 0.86, 0.62), (4.10, 0.95, 0.68, 0.42),
    (9.90, 0.90, 0.82, 0.66), (11.30, 0.90, 0.88, 0.74)
]):
    box(f'Rear low ledge {i+1}', (x, 7.85, height/2+floor_top), (width, depth, height), GRAY_DARK)

# Left and right sides: multiple attached masses at deliberately different
# heights/depths, leaving the floor open while keeping a complete enclosure.
left_blocks = [
    (0.78, 0.90, 1.62, 0.95, 1.15),
    (1.85, 0.78, 2.62, 0.82, 1.05),
    (3.02, 0.88, 1.22, 0.72, 1.05),
    (4.18, 0.72, 2.02, 0.82, 1.12),
    (5.25, 0.68, 1.30, 0.72, 1.10),
    (6.68, 0.82, 3.10, 1.05, 1.16),
    (7.72, 0.72, 1.62, 0.70, 1.08),
]
for i, (y, length, height, depth, xcenter) in enumerate(left_blocks):
    box(f'Left wall irregular mass {i+1}', (0.68, y, height/2+floor_top), (depth, length, height), GRAY_LIGHT if i in (1,5) else GRAY)
right_blocks = [
    (0.82, 0.94, 1.58, 0.88, 12.85),
    (1.92, 0.72, 2.45, 0.78, 12.98),
    (3.04, 0.86, 1.10, 0.76, 12.92),
    (4.22, 0.72, 1.72, 0.72, 12.95),
    (5.35, 0.78, 2.18, 0.82, 12.94),
    (6.48, 0.94, 3.72, 1.04, 12.90),
    (7.65, 0.72, 1.50, 0.75, 12.96),
]
for i, (y, length, height, depth, xcenter) in enumerate(right_blocks):
    box(f'Right wall irregular mass {i+1}', (13.32, y, height/2+floor_top), (depth, length, height), GRAY_LIGHT if i in (0,5) else GRAY)

# Front parapet reliefs echo the low segmented blocks seen in the angled views.
front_blocks = [
    (0.62, 1.05, 1.85, 0.78), (2.10, 0.72, 1.12, 0.48),
    (3.48, 1.10, 0.92, 0.48), (5.12, 0.82, 0.72, 0.45),
    (8.52, 0.90, 0.78, 0.45), (10.15, 1.12, 1.02, 0.52),
    (11.75, 0.78, 1.32, 0.70), (13.18, 0.92, 1.95, 0.82),
]
for i, (x, width, height, depth) in enumerate(front_blocks):
    box(f'Front parapet block {i+1}', (x, 0.62, height/2+floor_top), (width, depth, height), GRAY_LIGHT if i in (0,7) else GRAY)

# Center table: simple rectangular slab and four square legs.
tx, ty = W/2, D/2
box('Tabletop', (tx, ty, 0.90), (1.95, 1.02, 0.16), GRAY_LIGHT, bevel=0.020)
for i, (dx, dy) in enumerate([(-0.79,-0.38), (0.79,-0.38), (-0.79,0.38), (0.79,0.38)]):
    box(f'Table leg {i+1}', (tx+dx, ty+dy, 0.50), (0.13, 0.13, 0.76), GRAY_DARK, bevel=0.012)

# Exactly two opposing chairs, positioned on the two short sides of the table.
def chair(label, cx, cy, back_side):
    seat_z = 0.57
    box(f'{label} seat', (cx, cy, seat_z), (0.58, 0.58, 0.14), GRAY_LIGHT, bevel=0.018)
    for n, (dx, dy) in enumerate([(-0.21,-0.21),(0.21,-0.21),(-0.21,0.21),(0.21,0.21)]):
        box(f'{label} leg {n+1}', (cx+dx, cy+dy, 0.30), (0.085, 0.085, 0.54), GRAY_DARK, bevel=0.009)
    # Backrest at the outer side, opposite the table-facing side.
    bx = cx + (-0.25 if back_side == 'left' else 0.25)
    box(f'{label} backrest', (bx, cy, 0.94), (0.12, 0.60, 0.70), GRAY, bevel=0.015)

chair('Chair left of table', tx-1.60, ty, 'left')
chair('Chair right of table', tx+1.60, ty, 'right')

# Boolean-union all intersecting/touching components into one watertight mesh.
# The result is one connected model, not separate angle-specific scene objects.
combined = trimesh.boolean.union(parts, engine='manifold')
# Densify the triangulation without moving any point on the original surface.
refined_vertices, refined_faces = trimesh.remesh.subdivide(combined.vertices, combined.faces)
combined = trimesh.Trimesh(vertices=refined_vertices, faces=refined_faces, process=False)
combined.visual.vertex_colors = np.tile(np.array(GRAY, dtype=np.uint8), (len(combined.vertices), 1))
combined.metadata['name'] = 'Unified gray room blockout'
combined.metadata['units'] = 'metres'
combined.metadata['source'] = 'Reconstructed from two user-provided multi-view references'
combined.export(OUT_GLB, file_type='glb')
print(f'Created {OUT_GLB}')
print(f'Boolean-unioned parts: {len(parts)}')
print(f'Vertices: {len(combined.vertices):,}; faces: {len(combined.faces):,}')
print(f'Bounds (m): {combined.bounds.tolist()}')
print(f'Watertight: {combined.is_watertight}; GLB bytes: {OUT_GLB.stat().st_size:,}')
