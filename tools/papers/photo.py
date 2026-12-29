"""Takes a photo of each clean page, as people do with a phone: python -I -X utf8 photo.py jobs.json"""

import hashlib
import json
import math
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image
from scipy import ndimage

Image.MAX_IMAGE_PIXELS = None
SCANNED = 200  # dots per inch
STEP = 4  # Shapes and light change slowly, so they are worked out for every fourth pixel.
SIZES = {12: (3024, 4032), 8: (2448, 3264), 5: (1944, 2592), 4: (1728, 2304), 3: (1536, 2048)}


def main(path):
    with open(path, encoding='utf8') as file:
        jobs = json.load(file)
    # Seven or so photos of 12 megapixels fit into the memory of a usual computer.
    workers = min(len(jobs), 12, max(1, (os.cpu_count() or 2) - 2))
    with ProcessPoolExecutor(workers) as pool:
        for done in pool.map(take, sorted(jobs, key=lambda job: -job.get('shot', {}).get('megapixels', 4)), chunksize=1):
            print(done, flush=True)


def take(job):
    seed = int.from_bytes(hashlib.sha256(job['seed'].encode()).digest()[:8], 'little')
    rng = np.random.default_rng(seed)
    if job['kind'] == 'scan':
        return scan(job, rng)
    manner = {**MANNERS[job['kind']](rng), **job['shot'], 'things': job['things']}
    sheet = job['sheet']
    width, height = job['size']
    if job['kind'] == 'good' and width < 4.5 and 'hand' not in job['shot']:
        manner['hand'] = ''  # A careful person sees that a thumb would hide the print of such a narrow one.

    heights = shape_of(width, height, sheet, manner, rng)
    camera = aim(width, height, heights, manner, rng, job.get('section', [0, 1]))
    heights = laid_down(heights, width, height, camera)
    printed = print_page(job['page'], width, height, sheet, manner, camera, rng)
    hand = grasp(printed, width, height, manner, rng) if manner.get('hand') else None
    picture = shoot(printed, width, height, heights, sheet, camera, manner, hand, rng)
    save(picture, camera, width, height, heights, manner, job['photo'], rng)
    return os.path.basename(os.path.dirname(job['photo'])) + '/' + os.path.basename(job['photo'])


def some_hand(rng, holds, presses):
    """Now and then somebody holds the sheet, or a finger keeps it flat."""
    pose = str(rng.choice(['', 'hold', 'grip', 'press'], p=[1 - holds - presses, holds / 2, holds / 2, presses]))
    return pose and pose + '-' + str(rng.choice(['light', 'tan', 'brown']))


def good(rng):
    return {
        'hand': some_hand(rng, 0.1, 0.05),
        'megapixels': int(rng.choice([12, 5, 4, 4, 3])), 'on': str(rng.choice(['desk', 'oak', 'counter', 'walnut'])),
        'pitch': rng.uniform(-4, 5), 'yaw': rng.uniform(-3, 3), 'roll': rng.uniform(-1.6, 1.6), 'fill': rng.uniform(0.88, 0.95), 'drift': 0.01,
        'warm': rng.uniform(-0.05, 0.15), 'light': rng.uniform(0.92, 1.0), 'uneven': rng.uniform(0.03, 0.12), 'shadow': 0,
        'fold': rng.uniform(1, 3), 'crumple': rng.uniform(0, 0.12), 'curl': rng.uniform(0.1, 0.35), 'fade': rng.uniform(0, 0.1),
        'blur': rng.uniform(0.45, 0.7), 'motion': 0, 'noise': rng.uniform(0.25, 0.5), 'quality': int(rng.integers(86, 94)),
    }


def usual(rng):
    return {
        'hand': some_hand(rng, 0.3, 0.12),
        'megapixels': int(rng.choice([12, 5, 4, 4, 3, 3])), 'on': str(rng.choice(['oak', 'walnut', 'counter', 'seat', 'cloth', 'concrete', 'carpet', 'metal'])),
        'pitch': rng.uniform(6, 20), 'yaw': rng.uniform(-11, 11), 'roll': rng.uniform(-9, 9), 'fill': rng.uniform(0.72, 0.9), 'drift': 0.04,
        'warm': rng.uniform(0.35, 0.8), 'light': rng.uniform(0.7, 0.9), 'uneven': rng.uniform(0.2, 0.45), 'shadow': rng.uniform(0.25, 0.5),
        'fold': rng.uniform(3, 9), 'crumple': rng.uniform(0.1, 0.4), 'curl': rng.uniform(0.3, 0.8), 'fade': rng.uniform(0.05, 0.25),
        'blur': rng.uniform(0.6, 1.0), 'motion': rng.uniform(0, 1.5), 'noise': rng.uniform(0.5, 1.0), 'quality': int(rng.integers(74, 90)),
    }


def bad(rng):
    return {
        'hand': some_hand(rng, 0.2, 0.1),
        'megapixels': int(rng.choice([5, 4, 4, 3, 3])), 'on': str(rng.choice(['walnut', 'seat', 'cloth', 'concrete', 'counter', 'carpet'])),
        'pitch': rng.uniform(10, 27), 'yaw': rng.uniform(-16, 16), 'roll': rng.uniform(-15, 15), 'fill': rng.uniform(0.9, 1.06), 'drift': 0.09,
        'warm': rng.uniform(0.4, 1.0), 'light': rng.uniform(0.34, 0.55), 'uneven': rng.uniform(0.35, 0.65), 'shadow': rng.uniform(0.35, 0.6),
        'fold': rng.uniform(7, 15), 'crumple': rng.uniform(0.6, 1.1), 'curl': rng.uniform(0.4, 1.1), 'fade': rng.uniform(0.25, 0.5),
        'blur': rng.uniform(1.0, 1.7), 'motion': rng.uniform(1.5, 4.5), 'noise': rng.uniform(1.1, 1.9), 'quality': int(rng.integers(62, 82)),
    }


MANNERS = {'good': good, 'usual': usual, 'bad': bad}


# The sheet


def noise(shape, cell, rng):
    """Smooth random values around 0, with bumps of about `cell` pixels (or two sizes: down and across)."""
    down, across = cell if isinstance(cell, tuple) else (cell, cell)
    small = rng.standard_normal((max(2, round(shape[0] / down) + 1), max(2, round(shape[1] / across) + 1))).astype(np.float32)
    return resized(small, (shape[1], shape[0]), Image.Resampling.BICUBIC)


def resized(values, size, how=Image.Resampling.BILINEAR):
    return np.asarray(Image.fromarray(values.astype(np.float32)).resize(size, how))


def shape_of(width, height, sheet, manner, rng):
    """How high each point of the sheet lies over the table, in inches, 40 points to the inch."""
    down, across = round(height * 40), round(width * 40)
    y, x = np.mgrid[0:down, 0:across].astype(np.float32) / 40
    z = noise((down, across), 90, rng) * 0.035 * (0.5 + manner['crumple'])

    folds = sheet.get('folds') or ('none' if sheet.get('roll') else str(rng.choice(['letter', 'half', 'quarter', 'none'])))
    tilt = lambda: math.tan(math.radians(manner['fold'] * rng.uniform(0.6, 1.2)))
    if folds == 'letter':
        first, second = height * rng.uniform(0.32, 0.35), height * rng.uniform(0.65, 0.68)
        z += np.maximum(0, first - y) * tilt() + np.maximum(0, y - second) * tilt()
    if folds in ('half', 'quarter'):
        z += np.abs(y - height * rng.uniform(0.49, 0.51)) * tilt() * 0.7
    if folds == 'quarter':
        z += np.abs(x - width * rng.uniform(0.49, 0.51)) * tilt() * 0.6
    if sheet.get('roll'):
        middle = height * rng.uniform(0.35, 0.65)
        z += manner['curl'] * ((y - middle) / max(3, height / 2)) ** 2 * min(1.2, height / 7)
        z += 0.12 * manner['curl'] * ((x - width / 2) / width) ** 2

    creases = int(70 * manner['crumple'])
    for _ in range(creases):
        angle, size = rng.uniform(0, math.pi), rng.uniform(0.35, 2.2)
        cx, cy = rng.uniform(0, width), rng.uniform(0, height)
        far = np.abs((x - cx) * math.cos(angle) + (y - cy) * math.sin(angle))
        near = np.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * size**2))
        z += rng.normal() * 0.16 * manner['crumple'] * far * near
    z = ndimage.gaussian_filter(z, 1.1)
    return z - z.min()


def rgb(color):
    return np.array([int(color[index : index + 2], 16) for index in (1, 3, 5)], np.float32) / 255


def print_page(path, width, height, sheet, manner, camera, rng):
    """The page as ink on paper, in linear light, about as fine as the photo can show it."""
    page = Image.open(path).convert('RGB')
    how = sheet.get('print', 'laser')
    paper = rgb(sheet.get('paper', '#fbfaf7'))

    if how == 'thermal':
        # The head of such a printer has 203 dots per inch, and each is either hot or not.
        dots = page.convert('L').resize((round(width * 203), round(height * 203)), Image.Resampling.BOX)
        ink = (np.asarray(dots, np.float32) < 150).astype(np.float32)
        ink *= 1 - manner['fade'] * (0.55 + 0.45 * np.clip(noise(ink.shape, (400, 90), rng), -1, 1))
        ink *= 1 - 0.25 * manner['fade'] * np.clip(noise((1, ink.shape[1]), (1, 3), rng), 0, 1)
        ink = np.clip(ndimage.gaussian_filter(ink, 0.45), 0, 1)
        dark = rgb(str(rng.choice(['#26262b', '#2b2733', '#31302f'])))
        surface = paper[None, None] * (1 - ink[..., None]) + dark[None, None] * ink[..., None]
        page = Image.fromarray((np.clip(surface, 0, 1) * 255).astype(np.uint8))
    elif how == 'dots':
        page = pins(page, width, height, sheet.get('passes', 2), paper, manner, rng)
    else:
        surface = np.asarray(page, np.float32) / 255
        strength = 1 - manner['fade'] * {'laser': 0.35, 'ink': 0.5, 'copy': 0.7}[how]
        surface = 1 - (1 - surface) * strength
        if how == 'copy':
            # The second sheet of a form without carbon paper shows everything in one violet blue.
            gray = surface.mean(axis=2, keepdims=True)
            surface = gray + (1 - gray) * np.array([0.30, 0.28, 0.55], np.float32)
            surface = ndimage.gaussian_filter(surface, (1.6, 1.6, 0))
        page = Image.fromarray((np.clip(surface * paper, 0, 1) * 255).astype(np.uint8))

    fine = min(1.0, camera['per_inch'] * 1.3 / (page.height / height))
    if fine < 1:
        page = page.resize((max(8, round(page.width * fine)), max(8, round(page.height * fine))), Image.Resampling.LANCZOS)
    elif camera['per_inch'] > page.height / height:
        more = min(3.0, camera['per_inch'] / (page.height / height))
        page = page.resize((round(page.width * more), round(page.height * more)), Image.Resampling.BICUBIC)
    surface = (np.asarray(page, np.float32) / 255) ** 2.2
    grain = noise(surface.shape[:2], 2.2, rng) * 0.012 + noise(surface.shape[:2], 40, rng) * 0.01
    return surface * (1 + grain[..., None])


def pins(page, width, height, passes, paper, manner, rng):
    """Pins hit a ribbon: round dots, 72 to the inch down the page, or 144 if the head goes over each line again."""
    down, across, fine = 72 * passes, 120, 360
    colors = np.asarray(page.resize((round(width * across), round(height * down)), Image.Resampling.BOX), np.float32) / 255
    low, high = colors.min(axis=2), colors.max(axis=2)
    form = (high - low > 0.13) | ((low > 0.68) & (low < 0.97))
    hits = (low < 0.64) & ~form
    if passes == 1:
        # In a quick print the pins can't hit two neighboring places, so lines across are dotted too.
        for column in range(1, hits.shape[1]):
            hits[:, column] &= ~hits[:, column - 1]
    force = 1 - manner['fade'] * (0.55 + 0.35 * noise(hits.shape, (900, 260), rng)) - 0.16 * rng.random(hits.shape)
    force *= 1 - 0.35 * manner['fade'] * ((np.arange(hits.shape[0]) // passes) % 9 == rng.integers(9))[:, None]
    row, column = np.nonzero(hits)
    ink = np.zeros((round(height * fine) + 8, round(width * fine) + 8), np.float32)
    ink[np.round((row + 0.5) * fine / down).astype(int) + 4, np.round((column + 0.5) * fine / across).astype(int) + 4] = force[row, column]
    far = np.hypot(*np.mgrid[-3:4, -3:4].astype(np.float32))
    ink = ndimage.convolve(ink, np.clip(2.35 - far, 0, 1), mode='constant')[4:-4, 4:-4]
    ink = np.clip(ndimage.gaussian_filter(ink, 0.5), 0, 1)[..., None]
    # Lines, colors and gray areas were on the form before it went into the printer.
    below = np.asarray(page.resize((ink.shape[1], ink.shape[0]), Image.Resampling.BICUBIC), np.float32) / 255
    printed = np.asarray(Image.fromarray(form).resize((ink.shape[1], ink.shape[0]), Image.Resampling.NEAREST))[..., None]
    surface = np.where(printed, below, 1) * paper * (1 - ink) + rgb('#2c2a3a') * ink
    return Image.fromarray((np.clip(surface, 0, 1) * 255).astype(np.uint8))


# The camera


def aim(width, height, heights, manner, rng, section):
    """Where the camera is, so that the sheet (or the wanted section of it) fills the picture as it should."""
    across, down = SIZES[manner['megapixels']]
    top, low = section
    # Who needs two photos for one sheet turns the phone to get closer.
    if width > height * (low - top) * (1.1 if low - top == 1 else 0.9):
        across, down = down, across
    pitch, yaw, roll = (math.radians(manner[turn]) for turn in ('pitch', 'yaw', 'roll'))
    toward = np.array([math.sin(yaw) * math.cos(pitch), math.sin(pitch), math.cos(yaw) * math.cos(pitch)])
    forward = -toward
    right = np.cross(np.array([0.0, -1.0, 0.0]), forward)
    right /= np.linalg.norm(right)
    if right[0] < 0:
        right = -right
    below = np.cross(forward, right)
    if below[1] < 0:
        below = -below
    turn = np.array([[math.cos(roll), math.sin(roll)], [-math.sin(roll), math.cos(roll)]])
    right, below = turn[0, 0] * right + turn[0, 1] * below, turn[1, 0] * right + turn[1, 1] * below
    camera = {'across': across, 'down': down, 'focal': 0.74 * max(across, down), 'forward': forward, 'right': right, 'below': below}
    camera['target'] = np.array([0.0, 0.0, 0.0])
    far = 2.0 * max(width, height)
    wanted = corner_points(width, height, heights)
    wanted[:2, 1], wanted[2:, 1] = (top - 0.5) * height, (low - 0.5) * height
    for _ in range(8):
        camera['at'] = camera['target'] + toward * far
        corners = project(camera, wanted)
        low, high = corners.min(axis=0), corners.max(axis=0)
        filled = max((high[0] - low[0]) / across, (high[1] - low[1]) / down)
        far *= filled / manner['fill']
        off = (low + high) / 2 - np.array([across, down]) / 2
        camera['target'] = camera['target'] + (right * off[0] + below * off[1]) * far / camera['focal']
        camera['target'][2] = 0
    drift = rng.uniform(-manner['drift'], manner['drift'], 2) * far * 0.9
    camera['target'] = camera['target'] + np.array([drift[0], drift[1], 0])
    camera['at'] = camera['target'] + toward * far
    camera['far'] = far
    camera['per_inch'] = camera['focal'] / far
    return camera


def laid_down(heights, width, height, camera):
    """A crease that hides what lies behind it would end up as a whirl in the picture. Such a sheet lies flatter."""
    y, x = np.mgrid[0 : heights.shape[0], 0 : heights.shape[1]].astype(np.float32) / 40
    x, y = x - width / 2 - camera['at'][0], y - height / 2 - camera['at'][1]
    dzdy, dzdx = (slope * 40 for slope in np.gradient(heights))
    steepest = float(np.abs((x * dzdx + y * dzdy) / (camera['at'][2] - heights)).max())
    return heights * 0.7 / steepest if steepest > 0.8 else heights


def corner_points(width, height, heights):
    return np.array([
        [-width / 2, -height / 2, heights[0, 0]], [width / 2, -height / 2, heights[0, -1]],
        [width / 2, height / 2, heights[-1, -1]], [-width / 2, height / 2, heights[-1, 0]],
    ])


def project(camera, points):
    away = points - camera['at']
    depth = away @ camera['forward']
    x = away @ camera['right'] / depth * camera['focal'] + camera['across'] / 2
    y = away @ camera['below'] / depth * camera['focal'] + camera['down'] / 2
    return np.stack([x, y], axis=-1)


# The picture


def shoot(printed, width, height, heights, sheet, camera, manner, hand, rng):
    across, down = camera['across'], camera['down']
    cols, rows = across // STEP + 2, down // STEP + 2
    px = ((np.arange(cols, dtype=np.float32) - 1 + 0.5) * STEP - camera['across'] / 2) / camera['focal']
    py = ((np.arange(rows, dtype=np.float32) - 1 + 0.5) * STEP - camera['down'] / 2) / camera['focal']
    rays = camera['forward'] + px[None, :, None] * camera['right'] + py[:, None, None] * camera['below']
    slope_x, slope_y = (rays[..., axis] / rays[..., 2] for axis in (0, 1))

    def hit(level):
        rise = level - camera['at'][2]
        return camera['at'][0] + slope_x * rise, camera['at'][1] + slope_y * rise

    x, y = hit(0.0)
    held = bool(hand) and hand['under'] is not None
    table_x, table_y = hit(-FLOOR) if held else (x, y)
    for _ in range(4):
        level = look_up(heights, (x + width / 2) * 40, (y + height / 2) * 40)
        x, y = hit(level)

    dzdy, dzdx = (slope * 40 for slope in np.gradient(heights))
    lamp = np.array([rng.uniform(-1, 1), rng.uniform(-1, 0.4), 0]) * max(width, height) * 1.3
    lamp[2] = max(width, height) * rng.uniform(1.1, 1.9)
    here_x, here_y = (x + width / 2) * 40, (y + height / 2) * 40
    gone_x, gone_y = look_up(dzdx, here_x, here_y), look_up(dzdy, here_x, here_y)
    to_lamp = np.stack([lamp[0] - x, lamp[1] - y, np.full_like(x, lamp[2])], axis=-1)
    away = np.linalg.norm(to_lamp, axis=-1)
    slanted = (to_lamp[..., 2] - to_lamp[..., 0] * gone_x - to_lamp[..., 1] * gone_y) / away / np.sqrt(1 + gone_x**2 + gone_y**2)
    flat = to_lamp[..., 2] / away
    shade = 0.45 + 0.55 * np.clip(slanted / np.maximum(flat, 0.05), 0, 1.7)
    falloff = (lamp[2] / away) ** 2
    falloff = 1 - manner['uneven'] * (1 - falloff / falloff.max())

    room = falloff * shadows(rows, cols, manner, rng)
    warm = manner['warm']
    tint = np.array([1 + 0.06 * warm, 1 - 0.04 * warm, 1 - 0.34 * warm], np.float32)

    edge = edges(x, y, width, height, sheet, camera, rng)
    cast = drop_shadow(edge['share'], heights, camera, lamp, manner)

    full = lambda values: resized(values, (cols * STEP, rows * STEP), Image.Resampling.BILINEAR)[STEP : STEP + down, STEP : STEP + across]
    share = edges(full(x), full(y), width, height, sheet, camera, rng, edge)['share'].astype(np.float32)
    if held:
        picture = ndimage.gaussian_filter(ground(manner, table_x, table_y, camera, rng, STEP * (1 + FLOOR / camera['far'])), (1.1 * across / 1000, 1.1 * across / 1000, 0))
        picture = np.stack([full(picture[..., channel] * room) for channel in range(3)], axis=-1) * tint
        lay(picture, hand['under'], hand, full(x), full(y), full(room * cast)[..., None] * tint)
    else:
        picture = ground(manner, full(table_x), full(table_y), camera, rng)
        picture *= full(room * cast)[..., None] * tint
    on_sheet = share > 0
    scale_x, scale_y = printed.shape[1] / width, printed.shape[0] / height
    colors = sample(printed, (full(x)[on_sheet] + width / 2) * scale_x - 0.5, (full(y)[on_sheet] + height / 2) * scale_y - 0.5)
    colors *= full(room * shade)[on_sheet][:, None] * tint
    part = share[on_sheet][:, None]
    picture[on_sheet] = picture[on_sheet] * (1 - part) + colors * part
    if hand:
        lay(picture, hand['over'], hand, full(x), full(y), full(room)[..., None] * tint, (lamp[0] / lamp[2], lamp[1] / lamp[2]), share)
    return develop(picture, manner, camera, rng)


# The hand that holds the sheet


def grasp(printed, width, height, manner, rng):
    """Finds a place at the edge where the fingers cover as little print as possible."""
    pose, tone = manner['hand'].split('-')
    marks = int(rng.integers(1 << 30))
    over = skin(f"{manner['things']}/hand-{pose}-{tone}-over.png", marks)
    under = None if pose == 'press' else skin(f"{manner['things']}/hand-{pose}-{tone}-under.png", marks)
    edge = rng.uniform(5.6, 6.1) if pose == 'press' else rng.uniform(2.7, 3.0)
    per = 12
    ink = np.asarray(Image.fromarray((np.clip(printed.min(axis=2), 0, 1) * 255).astype(np.uint8)).resize((round(width * per), round(height * per)), Image.Resampling.BOX), np.float32)
    dark = np.clip((np.percentile(ink, 90) - ink) / 60, 0, 1)
    row, col = np.mgrid[0 : dark.shape[0], 0 : dark.shape[1]].astype(np.float32)
    x, y = (col + 0.5) / per - width / 2, (row + 0.5) / per - height / 2
    best = None
    for _ in range(60):
        side = str(rng.choice(['below', 'left', 'right'], p=[0.4, 0.3, 0.3] if height < 9 else [0.2, 0.4, 0.4]))
        along = rng.uniform(-0.42, 0.42) * width if side == 'below' else rng.uniform(-0.1, 0.42) * height
        hand = {'under': under, 'over': over, 'edge': edge, 'side': side, 'along': along, 'angle': rng.uniform(-0.35, 0.35), 'mirror': bool(rng.random() < 0.5), 'width': width, 'height': height}
        fingers = fetch(over[..., 3:], *on_hand(hand, x, y))[..., 0]
        area = float(fingers.sum()) / per**2
        loss = float((dark * fingers).sum()) + 1000 * max(0, 0.9 - area, area - 2.2)
        if best is None or loss < best[0] - 1:
            best = (loss, hand)
    return best[1]


def skin(path, marks):
    """The drawing of a hand in linear light, its color already multiplied by how much it covers."""
    rng = np.random.default_rng(marks)
    drawn = np.asarray(Image.open(path).convert('RGBA'), np.float32) / 255
    cover = drawn[..., 3]
    color = (drawn[..., :3] ** 2.2) * cover[..., None]
    # The model has few corners. Blurring its outline and sharpening it again makes the fingertips round.
    soft = ndimage.gaussian_filter(cover, 7)
    color = ndimage.gaussian_filter(color, (7, 7, 0)) * (1 - cover[..., None]) + color
    cover = np.clip((soft - 0.5) * 5 + 0.5, 0, 1)
    color = color / np.maximum(np.maximum(soft, drawn[..., 3]), 0.05)[..., None]
    blush = noise(cover.shape, 90, rng)[..., None] * np.array([0.03, 0.055, 0.05], np.float32)
    pores = noise(cover.shape, 3, rng)[..., None] * 0.022
    color = np.clip(color * (1 - blush + pores), 0, 1)
    return np.concatenate([color * cover[..., None], cover[..., None]], axis=-1).astype(np.float32)


def on_hand(hand, x, y):
    """Where a point of the sheet lies in the drawing of the hand, in inches: across the hand and up from its wrist."""
    if hand['side'] == 'below':
        u, v = x - hand['along'], hand['height'] / 2 - y
    elif hand['side'] == 'left':
        u, v = y - hand['along'], x + hand['width'] / 2
    else:
        u, v = hand['along'] - y, hand['width'] / 2 - x
    turn = hand['angle']
    u, v = u * math.cos(turn) - v * math.sin(turn), u * math.sin(turn) + v * math.cos(turn)
    return (-u if hand['mirror'] else u), v + hand['edge']


def fetch(drawn, u, v):
    col, row = (u + 3.1) * 220, (8.0 - v) * 220
    inside = (col > 0) & (col < drawn.shape[1] - 2) & (row > 0) & (row < drawn.shape[0] - 2)
    found = np.zeros((*u.shape, drawn.shape[2]), np.float32)
    if inside.any():
        found[inside] = sample(drawn, col[inside], row[inside])
    return found


def lay(picture, drawn, hand, x, y, light, shadow=None, on=1.0):
    u, v = on_hand(hand, x, y)
    if shadow:
        # The light comes from one side, so the shadow of the fingers falls to the other.
        lift = 0.28
        far_u, far_v = on_hand(hand, x[::STEP, ::STEP] + shadow[0] * lift, y[::STEP, ::STEP] + shadow[1] * lift)
        dark = fetch(drawn[..., 3:], far_u, far_v)[..., 0]
        dark = ndimage.gaussian_filter(dark, max(1.0, 0.09 / max(1e-6, float(np.abs(np.diff(x[0, :2]))[0]) * STEP)))
        picture *= 1 - 0.5 * (resized(dark, (picture.shape[1], picture.shape[0])) * on)[..., None]
    found = fetch(drawn, u, v)
    picture *= 1 - found[..., 3:]
    picture += found[..., :3] * light


def look_up(values, x, y):
    return ndimage.map_coordinates(values, [np.clip(y, 0, values.shape[0] - 1), np.clip(x, 0, values.shape[1] - 1)], order=1, prefilter=False).astype(np.float32)


def sample(picture, x, y):
    x, y = np.clip(x, 0, picture.shape[1] - 1.001), np.clip(y, 0, picture.shape[0] - 1.001)
    left, top = x.astype(np.int32), y.astype(np.int32)
    right, low = (x - left)[:, None], (y - top)[:, None]
    above = picture[top, left] * (1 - right) + picture[top, left + 1] * right
    under = picture[top + 1, left] * (1 - right) + picture[top + 1, left + 1] * right
    return above * (1 - low) + under * low


def edges(x, y, width, height, sheet, camera, rng, known=None):
    """How much of each pixel the sheet covers. Rolls end in the small teeth of the cutter."""
    teeth = (known or {}).get('teeth') or (rng.uniform(0, 1), rng.uniform(0.05, 0.09))
    top, low = y + height / 2, height / 2 - y
    if sheet.get('roll'):
        wave = np.abs(((x / teeth[1] + teeth[0]) % 1) - 0.5) * 0.06
        top, low = top - wave, low - wave
    inside = np.minimum(np.minimum(x + width / 2, width / 2 - x), np.minimum(top, low))
    return {'share': np.clip(inside * camera['per_inch'] + 0.5, 0, 1), 'teeth': teeth}


def drop_shadow(share, heights, camera, lamp, manner):
    lift = float(np.mean([heights[0].mean(), heights[-1].mean(), heights[:, 0].mean(), heights[:, -1].mean()])) + 0.03
    per = camera['per_inch'] / STEP
    move = [-lamp[1] / lamp[2] * lift * per, -lamp[0] / lamp[2] * lift * per]
    dark = ndimage.gaussian_filter(ndimage.shift(share.astype(np.float32), move, order=1), max(1.0, lift * per * 0.5))
    close = ndimage.gaussian_filter(share.astype(np.float32), 0.06 * per + 0.6)
    return (1 - 0.55 * dark) * (1 - 0.3 * close)


def shadows(rows, cols, manner, rng):
    """The phone and the hand that holds it are between the lamp and the paper."""
    light = np.ones((rows, cols), np.float32)
    if not manner['shadow']:
        return light
    y, x = np.mgrid[0:rows, 0:cols].astype(np.float32)
    x, y = x / cols - rng.uniform(0.25, 0.75), y / rows - rng.uniform(0.55, 0.95)
    angle = rng.uniform(-0.5, 0.5)
    x, y = x * math.cos(angle) + y * math.sin(angle), -x * math.sin(angle) + y * math.cos(angle)
    wide, long = rng.uniform(0.16, 0.26), rng.uniform(0.3, 0.45)
    far = np.maximum(np.abs(x) - wide, np.abs(y) - long)
    arm = np.maximum(np.abs(x - rng.uniform(-0.1, 0.1) - 0.4 * y) - wide * 0.55, -y)
    soft = rng.uniform(0.03, 0.09)
    dark = 1 / (1 + np.exp(np.clip(np.minimum(far, arm) / soft * 3, -30, 30)))
    return 1 - manner['shadow'] * dark


# What the sheet lies on


def ground(manner, x, y, camera, rng, coarse=1.0):
    """The color of the table in linear light. The picture of it repeats."""
    kind = manner['on']
    pictures = [one for one in PICTURES.get(kind, []) if os.path.exists(f"{manner['things']}/{one[0]}.jpg")]
    chosen = int(rng.integers(len(pictures) + (kind in DRAWN))) if pictures else 0
    if chosen < len(pictures):
        name, inches = pictures[chosen]
        tile = Image.open(f"{manner['things']}/{name}.jpg").convert('RGB')
    else:
        tile, inches = Image.fromarray((GROUNDS.get(kind, desk)(1536, rng) * 255).astype(np.uint8)), 24
    # A picture finer than the photo would flicker, so it is made as coarse as that first.
    wanted = max(64, round(inches * camera['per_inch'] / coarse))
    if wanted < tile.height:
        tile = tile.resize((wanted, wanted), Image.Resampling.LANCZOS)
    tile = np.asarray(tile)
    per = tile.shape[0] / inches
    angle = rng.uniform(-0.35, 0.35) + (math.pi / 2 if rng.random() < 0.3 else 0)
    drawn = chosen >= len(pictures)
    across = again((x * math.cos(angle) + y * math.sin(angle) + rng.uniform(0, inches)) * per, tile.shape[1] - 1.01, drawn)
    down = again((-x * math.sin(angle) + y * math.cos(angle) + rng.uniform(0, inches)) * per, tile.shape[0] - 1.01, drawn)
    color = (sample(tile, across.ravel(), down.ravel()).reshape(*x.shape, 3).astype(np.float32) / 255) ** 2.2
    # Seats and trousers aren't flat, tables aren't equally clean, and a texture has less detail than a photo.
    waves = {'seat': 0.3, 'cloth': 0.3, 'carpet': 0.15}.get(kind, 0.06)
    color *= np.clip(1 + waves * noise(x.shape, max(x.shape) / 5, rng) + 0.03 * noise(x.shape, 1.6, rng), 0.3, 2)[..., None]
    if kind == 'seat':
        color *= seam_over(x, y, rng)[..., None]
    return color * manner.get('lighter', 1) * rng.uniform(0.85, 1.12) * np.array([rng.uniform(0.96, 1.04), 1, rng.uniform(0.95, 1.03)], np.float32)


def again(places, length, drawn):
    """The photos of materials fit to themselves on all sides. The drawn ones don't, so every other one is mirrored."""
    if not drawn:
        return places % length
    places = places % (2 * length)
    return np.minimum(places, 2 * length - places)


def seam_over(x, y, rng):
    turn, off = rng.uniform(0, math.pi), rng.uniform(2.5, 6) * rng.choice([-1, 1])
    away = np.abs(x * math.cos(turn) + y * math.sin(turn) - off + 0.15 * np.sin((x - y) / 4))
    along = -x * math.sin(turn) + y * math.cos(turn)
    stitch = (np.abs(away - 0.22) < 0.022) & ((along * 5) % 1 < 0.7)
    return np.where(stitch, 3.2, 0.35 + 0.65 * np.clip(away / 0.1, 0, 1)).astype(np.float32)


def between(dark, light, share):
    share = np.clip(share, 0, 1)[..., None]
    return rgb(dark) * (1 - share) + rgb(light) * share


def wood(size, rng, dark, light, planks):
    grain = noise((size, size), (5, 420), rng) * 0.16 + noise((size, size), (2, 160), rng) * 0.09
    bend = noise((size, size), (130, 500), rng) * 1.1
    y = np.mgrid[0:size, 0:size][0].astype(np.float32) / size
    share = 0.5 + grain + 0.16 * np.sin(2 * math.pi * (y * 22 + bend))
    pores = noise((size, size), (1.4, 26), rng)
    share -= 0.3 * np.clip(pores - 1.35, 0, 1)
    color = between(dark, light, share)
    if planks:
        board = np.floor(y * planks)
        color *= (1 + (rng.standard_normal(planks) * 0.07)[board.astype(int) % planks])[..., None]
        gap = np.abs(y * planks - np.round(y * planks)) * size / planks
        color *= (0.35 + 0.65 * np.clip(gap / 2.2, 0, 1))[..., None]
    return np.clip(color, 0, 1).astype(np.float32)


def oak(size, rng):
    return wood(size, rng, '#9a6b3e', '#d2a56e', int(rng.choice([0, 4, 5])))


def walnut(size, rng):
    return wood(size, rng, '#2e1c12', '#6d4a31', int(rng.choice([0, 0, 5])))


def desk(size, rng):
    base = str(rng.choice(['#d9d7d2', '#c9c5bd', '#8d9196', '#e4e2dd']))
    return np.clip(rgb(base) * (1 + 0.012 * noise((size, size), 1.5, rng) + 0.02 * noise((size, size), 200, rng))[..., None], 0, 1).astype(np.float32)


def counter(size, rng):
    base, spots = (('#3b3a3c', '#a59c92') if rng.random() < 0.5 else ('#b9ab98', '#4b4038'))
    share = 0.35 + 0.28 * noise((size, size), 7, rng) + 0.22 * noise((size, size), 2.6, rng) + 0.12 * noise((size, size), 45, rng)
    color = between(base, spots, np.clip(share, 0, 1) ** 1.5)
    flecks = np.clip(noise((size, size), 4, rng) - 1.9, 0, 1)[..., None]
    return np.clip(color + flecks * 0.7, 0, 1).astype(np.float32)


def cloth(size, rng):
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    weave = 0.5 + 0.25 * np.sin(x * math.pi / 3) * np.sin(y * math.pi / 3) + 0.15 * noise((size, size), 2, rng) + 0.12 * noise((size, size), 120, rng)
    pair = [('#23252a', '#4c5057'), ('#5b554c', '#8f8678'), ('#28324a', '#5a6a8a')][int(rng.integers(3))]
    return between(*pair, weave).astype(np.float32)


def seat(size, rng):
    """Dark leather with a seam."""
    pebbles = noise((size, size), 5, rng)
    share = 0.42 + 0.13 * pebbles + 0.18 * noise((size, size), 260, rng)
    color = between('#121214', str(rng.choice(['#4a4a4e', '#5a5148'])), share)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    seam = np.abs(x - size * 0.3 - 14 * np.sin(y / size * 2 * math.pi))
    color *= (0.45 + 0.55 * np.clip(seam / 9, 0, 1))[..., None]
    stitch = (np.abs(seam - 22) < 1.8) & ((y // 13) % 2 == 0)
    color[stitch] = rgb('#a9a6a0')
    return np.clip(color, 0, 1).astype(np.float32)


def concrete(size, rng):
    share = 0.55 + 0.12 * noise((size, size), 2, rng) + 0.14 * noise((size, size), 30, rng) + 0.16 * noise((size, size), 240, rng)
    stain = np.clip(noise((size, size), 190, rng) - 0.9, 0, 1) * 0.5
    return between('#5f5d59', '#b3b0a9', share - stain).astype(np.float32)


FLOOR = 34  # inches below a sheet that somebody holds in the hand
# Which free photos show what, and how many inches of it. The files come from things.ts.
PICTURES = {
    'light oak': [('plywood', 19)],
    'oak': [('fine_grained_wood', 23), ('kitchen_wood', 23), ('wood_table_001', 40), ('wood_table_worn', 21), ('plywood', 19)],
    'walnut': [('walnut_veneer', 44), ('lacquered_cherry_wood', 34), ('wood_table', 34)],
    'desk': [('white_planks_clean', 44), ('marble_01', 40)],
    'counter': [('granite_tile', 56), ('marble_01', 40)],
    'cloth': [('denim_fabric_03', 10.7), ('jogging_melange', 10.8), ('rough_linen', 10.7)],
    'seat': [('fabric_leather_01', 15.7), ('fabric_leather_02', 19.7), ('rough_linen', 10.7)],
    'concrete': [('concrete_floor_02', 56)],
    'carpet': [('dirty_carpet', 23.6)],
    'metal': [('metal_plate', 19.7)],
}
DRAWN = {'desk', 'counter', 'concrete'}
GROUNDS = {'oak': oak, 'walnut': walnut, 'desk': desk, 'counter': counter, 'cloth': cloth, 'seat': seat, 'concrete': concrete}


# From light to file


def develop(picture, manner, camera, rng):
    down, across = picture.shape[:2]
    size = max(down, across) / 4032
    sharper = manner.get('sharper', 1)
    blur = manner['blur'] * (0.55 + 0.75 * size) * (1.6 if manner['blur'] > 1 else 1) / sharper
    picture = ndimage.gaussian_filter(picture, (blur, blur, 0))
    if manner['motion'] > 0.6:
        picture = shaken(picture, manner['motion'] * (0.6 + 1.6 * size) / sharper, rng.uniform(0, math.pi))
    y, x = np.mgrid[0:down, 0:across].astype(np.float32)
    corner = ((x / across - 0.5) ** 2 + (y / down - 0.5) ** 2) / 0.5
    picture *= (1 - 0.22 * corner)[..., None]

    bright = np.percentile(picture[::16, ::16].mean(axis=2), 97)
    picture *= 0.86 * manner['light'] ** 1.6 / max(bright, 1e-3)
    grain = manner['noise']
    speckle = ndimage.gaussian_filter(rng.standard_normal(picture.shape).astype(np.float32), (0.65, 0.65, 0)) * 1.9
    blotch = resized(rng.standard_normal((down // 5, across // 5)).astype(np.float32), (across, down), Image.Resampling.BICUBIC)
    picture += speckle * np.sqrt(np.clip(picture, 0, 1) * 0.00055 + 0.000012) * grain
    picture[..., 0] += blotch * 0.0025 * grain * (0.3 + picture[..., 0])
    picture[..., 2] -= blotch * 0.004 * grain * (0.3 + picture[..., 2])

    shown = np.clip(picture, 0, 1) ** (1 / 2.2)
    shown = shown + 0.10 * np.sin(2 * math.pi * (shown - 0.5)) / 2
    soft = ndimage.gaussian_filter(shown, (1.3, 1.3, 0))
    shown += (shown - soft) * (0.75 if manner['blur'] < 1.1 else 0.4)
    return (np.clip(shown, 0, 1) * 255 + 0.5).astype(np.uint8)


def scan(job, rng):
    """What an office scanner makes of a stack: pictures in a PDF, a little crooked and gray, without any text in it."""
    pages, places = [], []
    for page in job['pages']:
        turn = rng.uniform(-0.55, 0.55)
        gray = Image.open(page).convert('RGB' if job['sheet'].get('colored') else 'L')
        size = (round(job['size'][0] * SCANNED), round(job['size'][1] * SCANNED))
        gray = gray.resize(size, Image.Resampling.LANCZOS).rotate(turn, Image.Resampling.BICUBIC, fillcolor='white')
        seen = np.asarray(gray, np.float32)
        streak = np.zeros(seen.shape[:2], np.float32)
        streak[:, int(rng.integers(20, size[0] - 20))] = rng.uniform(8, 26)
        dust = (noise(seen.shape[:2], 2.4, rng) > 4.2) * 90.0
        plain = seen + rng.standard_normal(seen.shape[:2]).astype(np.float32).reshape(*seen.shape[:2], *[1] * (seen.ndim - 2)) * 2.5
        plain = 250 - (255 - plain) * 0.94 - (streak + dust).reshape(*seen.shape[:2], *[1] * (seen.ndim - 2))
        pages.append(Image.fromarray(np.clip(plain, 0, 255).astype(np.uint8)))
        places.append(math.radians(turn))
    pages[0].save(job['pdf'], save_all=True, append_images=pages[1:], resolution=SCANNED, quality=72, creationDate=time.gmtime(0), modDate=time.gmtime(0))
    turn_pieces(job['pieces'], job['size'], places)
    return os.path.basename(os.path.dirname(job['pdf'])) + '/paper.pdf'


def turn_pieces(path, size, turns):
    with open(path, encoding='utf8') as file:
        pieces = json.load(file)
    width, height = size
    for piece in pieces:
        turn = turns[piece['page']]
        x = np.array([0, 1, 1, 0]) * piece['width'] * width + (piece['x'] - 0.5) * width
        y = np.array([0, 0, 1, 1]) * piece['height'] * height + (piece['y'] - 0.5) * height
        x, y = x * math.cos(turn) + y * math.sin(turn), -x * math.sin(turn) + y * math.cos(turn)
        piece.update(x=round(x.min() / width + 0.5, 5), y=round(y.min() / height + 0.5, 5), width=round(np.ptp(x) / width, 5), height=round(np.ptp(y) / height, 5))
    with open(path, 'w', encoding='utf8', newline='\n') as file:
        json.dump(pieces, file, ensure_ascii=False, indent=1)
        file.write('\n')


def shaken(picture, length, angle):
    reach = int(math.ceil(length))
    kernel = np.zeros((2 * reach + 1, 2 * reach + 1), np.float32)
    for at in np.linspace(-length / 2, length / 2, 40):
        kernel[int(round(reach + at * math.sin(angle))), int(round(reach + at * math.cos(angle)))] += 1
    kernel = ndimage.gaussian_filter(kernel, 0.5)
    kernel /= kernel.sum()
    return np.stack([ndimage.convolve(picture[..., channel], kernel, mode='nearest') for channel in range(3)], axis=-1)


def save(picture, camera, width, height, heights, manner, name, rng):
    corners = project(camera, corner_points(width, height, heights)) / [camera['across'], camera['down']]
    quarters = {0: 0, 270: 1, 180: 2, 90: 3}[manner.get('turned', 0)]
    picture = np.rot90(picture, quarters)
    for _ in range(quarters):
        corners = np.stack([corners[:, 1], 1 - corners[:, 0]], axis=-1)
    exif = Image.Exif()
    exif[0x010F], exif[0x0110] = 'Pretend', 'Phone'
    exif[0x0112] = {0: 1, 1: 6, 2: 3, 3: 8}[quarters] if manner.get('tagged') else 1
    Image.fromarray(picture).save(name + '.jpg', quality=manner['quality'], subsampling=2, exif=exif)
    shown = [{'x': round(float(x), 5), 'y': round(float(y), 5)} if 0 <= x <= 1 and 0 <= y <= 1 else None for x, y in corners]
    with open(name + '.corners.json', 'w', encoding='utf8') as file:
        json.dump(shown, file)
        file.write('\n')


if __name__ == '__main__':
    main(sys.argv[1])
