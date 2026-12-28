# /// script
# requires-python = "==3.13.*"
# dependencies = ["bpy==5.3.1", "numpy", "pillow", "scipy"]
# ///
"""Renders the special cards' paper, foil and marks into public/cards/. See README.md."""

import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image
from scipy import ndimage

HERE = Path(__file__).parent
OUT = HERE.parents[1] / "public" / "cards"

SCALE = 2  # image pixels per CSS pixel
TILE = 760  # a paper's repeat, in image pixels: a whole number of thread pairs
THREAD = 5
CORNER, EDGE, OVERLAP = 80, 320, 64  # the gilt frame's slices, in image pixels
WHITE, BLACK = (255, 255, 255), (0, 0, 0)


def noise(shape, size, rng, stretch=1.0, octaves=3):
    """Smooth random values from 0 to 1 that repeat at the edges, so a tile has no seam."""
    total = np.zeros(shape, np.float32)
    for octave in range(octaves):
        sigma = size / 2**octave / 2.5
        layer = ndimage.gaussian_filter(
            rng.standard_normal(shape).astype(np.float32), (sigma, sigma * stretch), mode="wrap"
        )
        total += layer / layer.std() / 2**octave
    total = (total - total.mean()) / total.std()
    return np.clip(0.5 + total / 6, 0, 1)


def mask(name, width, height):
    image = Image.open(HERE / "masks" / f"{name}.png").getchannel("A")
    return np.asarray(image.resize((width, height), Image.LANCZOS), np.float32) / 255


def solid(shape, color):
    return np.ones((*shape, 3), np.float32) * np.array(color, np.float32)


def blend(image, color, amount):
    return image * (1 - amount[..., None]) + np.asarray(color, np.float32) * amount[..., None]


def cloth(shape, rng):
    """Height of a plain weave, each thread a little different in weight."""
    height, width = shape
    y, x = np.mgrid[0:height, 0:width]
    across, down = x // THREAD, y // THREAD
    warp = 0.8 + 0.9 * rng.random(width // THREAD + 1)
    weft = 0.8 + 0.9 * rng.random(height // THREAD + 1)
    round_x = np.sin((x % THREAD + 0.5) / THREAD * np.pi)
    round_y = np.sin((y % THREAD + 0.5) / THREAD * np.pi)
    over = (across + down) % 2 == 0
    threads = np.where(
        over,
        round_x * warp[across] * (0.55 + 0.45 * round_y),
        round_y * weft[down] * (0.55 + 0.45 * round_x),
    )
    return (threads * (0.75 + 0.5 * noise(shape, 6, rng, octaves=2))).astype(np.float32)


def render(height, base, metal=None, rough=0.86, soft=False):
    """Lights a flat sheet from the top left and returns it as RGB.

    `height` is the relief in image pixels. `soft` adds a near light, whose sheen moves across
    foil; without it the light is even, so a tile matches its neighbors.
    """
    rows, columns = height.shape
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 2
    scene.render.resolution_x, scene.render.resolution_y = columns, rows
    scene.view_settings.view_transform = "Standard"

    # Three sheets wide, with the camera over the middle one: its edges are lit like its center.
    width, depth = columns / 100, rows / 100
    mesh = bpy.data.meshes.new("sheet")
    corners = [(-1.5, -1.5), (1.5, -1.5), (1.5, 1.5), (-1.5, 1.5)]
    mesh.from_pydata([(x * width, y * depth, 0) for x, y in corners], [], [(0, 1, 2, 3)])
    layer = mesh.uv_layers.new()
    for loop, (x, y) in zip(layer.data, corners, strict=True):
        loop.uv = (x + 0.5, y + 0.5)
    scene.collection.objects.link(bpy.data.objects.new("sheet", mesh))

    material = bpy.data.materials.new("sheet")
    material.use_nodes = True
    mesh.materials.append(material)
    nodes, links = material.node_tree.nodes, material.node_tree.links
    surface = nodes["Principled BSDF"]

    def texture(name, values, color=False):
        if values.ndim == 2:
            values = np.repeat(values[..., None], 3, 2)
        image = bpy.data.images.new(name, columns, rows, float_buffer=True, is_data=not color)
        if color:  # a float image holds linear light
            values = np.where(values <= 0.04045, values / 12.92, ((values + 0.055) / 1.055) ** 2.4)
        pixels = np.dstack([values, np.ones((rows, columns))])[::-1]
        image.pixels.foreach_set(pixels.astype(np.float32).ravel())
        node = nodes.new("ShaderNodeTexImage")
        node.image, node.interpolation = image, "Cubic"
        return node.outputs["Color"]

    links.new(texture("base", base / 255, color=True), surface.inputs["Base Color"])
    if metal is not None:
        links.new(texture("metal", metal), surface.inputs["Metallic"])
    rough = np.broadcast_to(np.asarray(rough, np.float32), height.shape)
    links.new(texture("rough", rough), surface.inputs["Roughness"])
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Distance"].default_value = 1 / 100
    links.new(texture("height", height), bump.inputs["Height"])
    links.new(bump.outputs["Normal"], surface.inputs["Normal"])

    def lamp(kind, position, energy, size=None):
        light = bpy.data.lights.new(kind, kind)
        light.energy = energy
        if size:
            light.size = size
        holder = bpy.data.objects.new(kind, light)
        holder.location = position
        holder.rotation_euler = (-Vector(position)).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(holder)

    lamp("SUN", (-6, 5, 5), 3.3)
    if soft:
        lamp("AREA", (-0.6, 1.4, 5), 90, 2.5)
    world = bpy.data.worlds.new("world")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.8, 0.82, 0.85, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.42
    scene.world = world

    camera = bpy.data.cameras.new("camera")
    camera.type, camera.ortho_scale = "ORTHO", max(width, depth)
    holder = bpy.data.objects.new("camera", camera)
    holder.location = (0, 0, 9)
    scene.collection.objects.link(holder)
    scene.camera = holder

    with tempfile.TemporaryDirectory() as folder:
        scene.render.filepath = str(Path(folder) / "render.png")
        bpy.ops.render.render(write_still=True)
        return np.asarray(Image.open(scene.render.filepath).convert("RGB"), np.float32)


def save(name, image, alpha=None, quality=80):
    if alpha is not None:
        image = np.dstack([image, np.clip(alpha, 0, 1) * 255])
    path = OUT / f"{name}.webp"
    Image.fromarray(np.clip(image, 0, 255).astype(np.uint8)).save(path, quality=quality, method=6)
    print(f"{path.name}: {path.stat().st_size / 1024:.0f} KB", flush=True)


def cloth_color(weave, rng):
    shade = (0.74 + 0.34 * weave) * (0.93 + 0.14 * noise(weave.shape, 200, rng))
    return solid(weave.shape, (24, 64, 48)) * shade[..., None]


def foil(shape, stamped, bare, rng):
    """Gold leaf pressed into cloth. Returns its color, and how solid it is at each pixel."""
    weave = cloth(shape, rng)
    # Leaf breaks up over the low threads, and more where `bare` says it was handled.
    grain = noise(shape, 9, rng)
    held = np.clip((grain - 0.1 - 0.4 * bare) * 8, 0, 1) * np.clip((weave + 0.75) * 1.4, 0, 1)
    leaf = stamped * held
    pressed = ndimage.gaussian_filter(stamped, 1.0)
    height = weave * 0.55 * (1 - 0.7 * pressed) - pressed * 1.1
    base = blend(cloth_color(weave, rng), (240, 192, 98), leaf)
    image = render(height, base, metal=leaf * 0.95, rough=0.86 - leaf * 0.5, soft=True)
    groove = ndimage.gaussian_filter(stamped, 1.6) * 0.4
    alpha = np.maximum(leaf, groove)
    return blend(solid(shape, (8, 26, 19)), image, leaf / np.maximum(alpha, 1e-3)), alpha


def gilt():
    rng = np.random.default_rng(4)
    weave = cloth((TILE, TILE), rng)
    save("gilt-paper", render(weave * 0.55, cloth_color(weave, rng)), quality=60)

    size = 280
    stamped = mask("seal", size, size)
    bare = np.clip((noise((size, size), 110, rng) - 0.65) * 2.5, 0, 0.35)
    save("gilt-seal", *foil((size, size), stamped, bare, rng))

    # A square frame, its sides longer than the slice by the overlap that hides their seam.
    side = 2 * CORNER + EDGE + OVERLAP
    y, x = np.mgrid[0:side, 0:side].astype(np.float32)
    inset = np.minimum(np.minimum(x, side - 1 - x), np.minimum(y, side - 1 - y))
    stamped = np.maximum(
        np.clip(2.5 - np.abs(inset - 22), 0, 1), np.clip(1.5 - np.abs(inset - 32), 0, 1)
    )
    corner = np.hypot(np.minimum(x, side - 1 - x), np.minimum(y, side - 1 - y))
    bare = np.clip((noise((side, side), 90, rng) - 0.62) * 2.5, 0, 0.6) + 0.35 * np.exp(-corner / 40)
    image, alpha = foil((side, side), stamped, bare, rng)
    frame = loop(loop(np.dstack([image, alpha]), 0), 1)
    save("gilt-frame", frame[..., :3], frame[..., 3])


def loop(image, axis):
    """Shortens a frame's sides by OVERLAP, fading each side's end into its start."""
    image = np.moveaxis(image, axis, 0)
    start, end = CORNER, CORNER + EDGE
    fade = np.linspace(0, 1, OVERLAP).reshape(-1, 1, 1)
    side = image[start:end].copy()
    side[:OVERLAP] = side[:OVERLAP] * fade + image[end : end + OVERLAP] * (1 - fade)
    joined = np.concatenate([image[:start], side, image[end + OVERLAP :]])
    return np.moveaxis(joined, 0, axis)


def laid(shape, rng):
    """Height of a thick, soft paper."""
    return noise(shape, 14, rng, stretch=2) * 1.7 + noise(shape, 4, rng, octaves=2) * 0.7


def embossed():
    rng = np.random.default_rng(9)
    cream = (243, 237, 223)
    save("embossed-paper", render(laid((TILE, TILE), rng), solid((TILE, TILE), cream)), quality=60)

    size = 280
    lines = mask("seal", size, size)
    y, x = np.mgrid[0:size, 0:size] - size / 2
    plate = np.clip((size * 0.475 - np.hypot(x, y)) / 3, 0, 1)
    relief = ndimage.gaussian_filter(lines, 1.3) * 4.2 - ndimage.gaussian_filter(plate, 2.6) * 3
    paper = laid((size, size), rng) * 0.5
    color = solid((size, size), cream)
    flat, raised = render(paper * 0, color).mean(2), render(relief + paper, color).mean(2)
    # Only the light and shade the press adds, so it sits on the paper wherever the card puts it.
    shade = np.clip(1 - raised / flat, 0, 1)
    light = np.clip((raised - flat) / np.maximum(255 - flat, 1), 0, 1)
    within = np.clip((size * 0.495 - np.hypot(x, y)) / 4, 0, 1)
    ink = blend(solid((size, size), (58, 44, 24)), WHITE, (light > shade).astype(np.float32))
    save("embossed-seal", ink, np.maximum(shade * 1.25, light) * within, quality=90)


def kraft():
    rng = np.random.default_rng(5)
    shape = (TILE, TILE)
    fibers = np.zeros(shape, np.float32)
    for _ in range(TILE * TILE // 900):
        x, y, angle = rng.uniform(0, TILE), rng.uniform(0, TILE), rng.normal(0, 0.7)
        shade, turn = rng.choice([-1, -1, 1]) * rng.uniform(0.3, 1), rng.normal(0, 0.03)
        for _ in range(int(min(6 + rng.pareto(2) * 9, 80))):
            fibers[int(y) % TILE, int(x) % TILE] = shade
            x, y, angle = x + np.cos(angle), y + np.sin(angle), angle + turn
    fibers = ndimage.gaussian_filter(fibers, 0.7, mode="wrap")
    color = solid(shape, (205, 165, 114)) + (fibers * 38)[..., None]
    height = noise(shape, 10, rng, stretch=3) * 1.3 + noise(shape, 3, rng, octaves=2) * 0.7 + fibers
    save("postmarked-paper", render(height, color), quality=60)


def postmark():
    """The rubber stamp, which is ink rather than relief, so nothing here needs a render."""
    rng = np.random.default_rng(12)
    width, height = 606, 279
    shape = (height, width)
    y, x = np.mgrid[0:height, 0:width].astype(np.float32)
    wobble = [(noise(shape, 12, rng) - 0.5) * 3 for _ in range(2)]
    lines = ndimage.map_coordinates(mask("postmark", width, height), (y + wobble[0], x + wobble[1]))
    lines = np.clip((ndimage.gaussian_filter(lines, 0.9) - 0.34) * 3.4, 0, 1)
    # Rocked on: firm over the name and the year, light at the foot and where the waves end.
    press = 0.95 - 0.75 * np.clip(y / height - 0.55, 0, 1) - 0.6 * np.clip(x / width - 0.6, 0, 1)
    press += (noise(shape, 130, rng) - 0.5) * 0.5
    tooth = 0.55 * noise(shape, 6, rng, stretch=4) + 0.45 * noise(shape, 3, rng, octaves=2)
    tooth = (tooth - tooth.mean()) / tooth.std()
    took = np.clip((press - 0.42 - tooth * 0.14) * 5, 0, 1)
    rim = np.exp(-ndimage.distance_transform_edt(lines > 0.5) / 1.8)
    save("postmarked-postmark", solid(shape, (38, 62, 96)), lines * took * (0.66 + 0.3 * rim))


PARTS = {"gilt": gilt, "embossed": embossed, "kraft": kraft, "postmark": postmark}

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for part in sys.argv[1:] or PARTS:
        PARTS[part]()
