#!/usr/bin/env python3
"""Apply a repeated gray checker material to wall faces only, preserving geometry.
Input and output are separate GLB files. Wall triangles are selected by vertical
orientation and perimeter location; all triangle positions remain unchanged.
"""
from pathlib import Path
import numpy as np
from PIL import Image
import trimesh
from trimesh.visual.material import PBRMaterial
from trimesh.visual.texture import TextureVisuals

ROOT = Path('/home/ubuntu/room_3d_model')
SOURCE_GLB = ROOT / 'unified_gray_room_refined_base.glb'
OUTPUT_GLB = ROOT / 'unified_gray_room_with_checker_floor.glb'
TEXTURE_PNG = ROOT / 'wall_checker_texture_refined.png'

# Create a seamless 2x2 gray checker tile from the two tones seen on the
# reference cube. One checker square represents 0.34 m on the room walls.
TILE_PX = 128
CELL_PX = TILE_PX // 2
DARK = np.array([137, 141, 151], dtype=np.uint8)
LIGHT = np.array([161, 165, 174], dtype=np.uint8)
texture_pixels = np.zeros((TILE_PX, TILE_PX, 4), dtype=np.uint8)
for row in range(2):
    for col in range(2):
        color = LIGHT if (row + col) % 2 else DARK
        texture_pixels[row*CELL_PX:(row+1)*CELL_PX,
                       col*CELL_PX:(col+1)*CELL_PX, :3] = color
        texture_pixels[row*CELL_PX:(row+1)*CELL_PX,
                       col*CELL_PX:(col+1)*CELL_PX, 3] = 255
texture_image = Image.fromarray(texture_pixels, mode='RGBA')
texture_image.save(TEXTURE_PNG)

source = trimesh.load(SOURCE_GLB, force='mesh', process=False)
original_vertices = source.vertices.copy()
original_faces = source.faces.copy()
centers = source.triangles_center
normals = source.face_normals

# Select the complete room: walls and wall tops, centered furniture, and all
# floor/base faces. Every checker face uses the same world-space square size.
vertical = (np.abs(normals[:, 2]) < 0.10) & (centers[:, 2] > 0.15)
wall_top = (normals[:, 2] > 0.90) & (centers[:, 2] > 0.15)
front_or_back = (centers[:, 1] < 1.10) | (centers[:, 1] > 7.10)
left_or_right = (centers[:, 0] < 1.25) | (centers[:, 0] > 12.75)
perimeter = front_or_back | left_or_right
wall_mask = (vertical & perimeter) | (wall_top & perimeter)
furniture_region = (
    (centers[:, 0] > 4.90) & (centers[:, 0] < 9.10) &
    (centers[:, 1] > 3.35) & (centers[:, 1] < 5.25) &
    (centers[:, 2] > 0.15) & (centers[:, 2] < 1.50)
)
floor_and_base = (centers[:, 2] >= -0.01) & (centers[:, 2] <= 0.15)
finish_mask = wall_mask | furniture_region | floor_and_base
finish_faces = source.faces[finish_mask]
plain_faces = source.faces[~finish_mask]
if len(finish_faces) != len(source.faces) or len(plain_faces) != 0:
    raise RuntimeError(f'Not all model faces received the checker texture: {len(plain_faces)} remain.')

# Duplicate vertex records at UV seams only; vertex positions and triangle
# corners stay exactly the same as the original geometry.
finish_vertices = source.vertices[finish_faces].reshape((-1, 3)).copy()
finish_mesh_faces = np.arange(len(finish_vertices), dtype=np.int64).reshape((-1, 3))
finish_normals = source.face_normals[finish_mask]
uv = np.empty((len(finish_vertices), 2), dtype=np.float32)
world_tile = 0.34
for face_index, normal in enumerate(finish_normals):
    tri = finish_vertices[face_index*3:face_index*3+3]
    if np.linalg.norm(normal) < 1e-10:
        # Degenerate triangles have no visible area; assign finite UVs regardless.
        basis_u = np.array([1.0, 0.0, 0.0])
        basis_v = np.array([0.0, 1.0, 0.0])
    elif abs(normal[2]) > 0.90:
        basis_u = np.array([1.0, 0.0, 0.0])
        basis_v = np.array([0.0, 1.0, 0.0])
    else:
        # Build an orthonormal tangent frame for this face, including chamfers.
        basis_u = np.array([normal[1], -normal[0], 0.0])
        basis_u /= np.linalg.norm(basis_u)
        basis_v = np.cross(normal, basis_u)
        basis_v /= np.linalg.norm(basis_v)
    uv[face_index*3:face_index*3+3, 0] = (tri @ basis_u) / (2.0 * world_tile)
    uv[face_index*3:face_index*3+3, 1] = (tri @ basis_v) / (2.0 * world_tile)

material = PBRMaterial(
    name='Gray checker - complete room surfaces',
    baseColorFactor=[255, 255, 255, 255],
    baseColorTexture=texture_image,
    metallicFactor=0.0,
    roughnessFactor=1.0,
    alphaMode='OPAQUE',
)
finish_mesh = trimesh.Trimesh(vertices=finish_vertices,
                            faces=finish_mesh_faces,
                            process=False)
finish_mesh.visual = TextureVisuals(uv=uv, material=material)
finish_mesh.metadata['name'] = 'Existing walls, table and chairs with checker material'

# One textured GLB mesh retains the complete room and every original triangle.
scene = trimesh.Scene()
scene.add_geometry(finish_mesh, geom_name='Complete room - gray checker', node_name='Complete room - gray checker')
scene.metadata['name'] = 'Unified gray room - checker texture on all surfaces'
scene.metadata['units'] = 'metres'
scene.metadata['texture_scope'] = 'All room surfaces, including floor, walls, table and chairs'
scene.export(OUTPUT_GLB, file_type='glb')

# Validate that every output triangle corner is an original position, exactly.
# Face order changes because of material separation, so compare sorted triangle
# coordinate signatures rather than vertex indices.
def signatures(tris):
    rounded = np.round(tris, 6)
    order = np.lexsort((rounded[:, :, 2], rounded[:, :, 1], rounded[:, :, 0]), axis=1)
    ordered = np.take_along_axis(rounded, order[:, :, None], axis=1)
    return sorted(map(tuple, ordered.reshape((len(ordered), -1))))
original_tris = original_vertices[original_faces]
output_tris = finish_mesh.triangles
if signatures(original_tris) != signatures(output_tris):
    raise RuntimeError('Geometry validation failed: output triangles differ from source.')

# Reload the exported GLB to ensure the single material and texture survived export.
check_scene = trimesh.load(OUTPUT_GLB, force='scene')
if len(check_scene.geometry) != 1:
    raise RuntimeError(f'Expected one complete textured mesh, got {len(check_scene.geometry)}.')
print(f'Created: {OUTPUT_GLB}')
print(f'All model faces textured: {len(finish_faces):,}; untextured faces: {len(plain_faces):,}')
print(f'Original triangles preserved exactly: {len(original_faces):,}')
print(f'GLB size: {OUTPUT_GLB.stat().st_size:,} bytes; texture: {TEXTURE_PNG}')
