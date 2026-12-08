"""
Generate seamless 1024x1024 multi-channel PBR texture sets (Albedo, Normal, Roughness)
and a 256x128 Radiance RGBE studio skylight HDRI for Frontend Babel Cosmic.

All noise functions are toroidally periodic across [0, W) x [0, H) so textures tile
with zero edge seams, and all finite-difference normals use np.roll for continuity.
"""

from pathlib import Path
import math
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
TEX_DIR = ROOT / "public" / "textures"
HDRI_DIR = ROOT / "public" / "hdri"
SIZE = 1024


def quintic(t: np.ndarray) -> np.ndarray:
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


def periodic_value_noise(
    h: int, w: int, px: int, py: int, rng: np.random.Generator
) -> np.ndarray:
    """Periodic bilinear value noise with quintic interpolation on an exact torus."""
    grid = rng.random((py, px), dtype=np.float32)

    xs = np.linspace(0.0, px, w, endpoint=False, dtype=np.float32)
    ys = np.linspace(0.0, py, h, endpoint=False, dtype=np.float32)

    ix = np.floor(xs).astype(np.int32) % px
    iy = np.floor(ys).astype(np.int32) % py
    ix1 = (ix + 1) % px
    iy1 = (iy + 1) % py

    fx = quintic(xs - np.floor(xs))[None, :]
    fy = quintic(ys - np.floor(ys))[:, None]

    v00 = grid[iy[:, None], ix[None, :]]
    v10 = grid[iy[:, None], ix1[None, :]]
    v01 = grid[iy1[:, None], ix[None, :]]
    v11 = grid[iy1[:, None], ix1[None, :]]

    nx0 = v00 * (1.0 - fx) + v10 * fx
    nx1 = v01 * (1.0 - fx) + v11 * fx
    return nx0 * (1.0 - fy) + nx1 * fy


def periodic_fbm(
    h: int,
    w: int,
    base_px: int,
    base_py: int,
    octaves: int,
    lacunarity: float,
    gain: float,
    seed: int,
) -> np.ndarray:
    """Multi-octave periodic fBm normalized to [0, 1]."""
    rng = np.random.default_rng(seed)
    acc = np.zeros((h, w), dtype=np.float32)
    amp = 1.0
    amp_sum = 0.0
    px, py = float(base_px), float(base_py)
    for _ in range(octaves):
        ipx = max(2, int(round(px)))
        ipy = max(2, int(round(py)))
        acc += amp * periodic_value_noise(h, w, ipx, ipy, rng)
        amp_sum += amp
        amp *= gain
        px *= lacunarity
        py *= lacunarity
    return np.clip(acc / max(amp_sum, 1e-6), 0.0, 1.0)


def periodic_worley(
    h: int, w: int, cells_x: int, cells_y: int, seed: int, aniso_x: float = 1.0
) -> tuple[np.ndarray, np.ndarray]:
    """Toroidal Worley F1 and (F2 - F1) distance fields on an exact periodic grid."""
    rng = np.random.default_rng(seed)
    pts_x = rng.random((cells_y, cells_x), dtype=np.float32)
    pts_y = rng.random((cells_y, cells_x), dtype=np.float32)

    u = np.linspace(0.0, cells_x, w, endpoint=False, dtype=np.float32)[None, :]
    v = np.linspace(0.0, cells_y, h, endpoint=False, dtype=np.float32)[:, None]

    cu = np.floor(u).astype(np.int32)
    cv = np.floor(v).astype(np.int32)
    fu = u - cu
    fv = v - cv

    f1 = np.full((h, w), 1e6, dtype=np.float32)
    f2 = np.full((h, w), 1e6, dtype=np.float32)

    for dy in (-1, 0, 1):
        ny = (cv + dy) % cells_y
        for dx in (-1, 0, 1):
            nx = (cu + dx) % cells_x
            px = dx + pts_x[ny, nx] - fu
            py = dy + pts_y[ny, nx] - fv
            d = np.sqrt((px * aniso_x) ** 2 + py ** 2)
            # Update F1 and F2 cleanly
            mask1 = d < f1
            f2 = np.where(mask1, f1, np.minimum(f2, d))
            f1 = np.where(mask1, d, f1)

    return f1, np.maximum(f2 - f1, 0.0)


def height_to_normal_rgb(height: np.ndarray, strength: float) -> np.ndarray:
    """
    Convert a seamless [0, 1] height map into an OpenGL tangent-space normal map (+Y up).
    Because PIL/Three.js loads PNG with flipY=True (row 0 -> v=1), dH/dv is -(h[y+1] - h[y-1])/2,
    so ny = -dH/dv = +(h[y+1] - h[y-1])/2.
    """
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * 0.5 * strength
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * 0.5 * strength

    nx = -dx
    ny = dy
    nz = np.ones_like(height, dtype=np.float32)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    nx *= inv_len
    ny *= inv_len
    nz *= inv_len

    rgb = np.stack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, nz * 0.5 + 0.5], axis=-1)
    return np.clip(np.round(rgb * 255.0), 0, 255).astype(np.uint8)


def save_rgb(arr_float_01: np.ndarray, path: Path) -> None:
    u8 = np.clip(np.round(arr_float_01 * 255.0), 0, 255).astype(np.uint8)
    Image.fromarray(u8, mode="RGB").save(path, format="PNG", optimize=True)


def save_gray(arr_float_01: np.ndarray, path: Path) -> None:
    u8 = np.clip(np.round(arr_float_01 * 255.0), 0, 255).astype(np.uint8)
    Image.fromarray(u8, mode="L").save(path, format="PNG", optimize=True)


def save_normal(height: np.ndarray, strength: float, path: Path) -> None:
    u8 = height_to_normal_rgb(height, strength)
    Image.fromarray(u8, mode="RGB").save(path, format="PNG", optimize=True)


def mix_rgb(c0: tuple[float, float, float], c1: tuple[float, float, float], t: np.ndarray) -> np.ndarray:
    t3 = t[..., None]
    a = np.array(c0, dtype=np.float32)[None, None, :] / 255.0
    b = np.array(c1, dtype=np.float32)[None, None, :] / 255.0
    return a * (1.0 - t3) + b * t3


def generate_oak() -> None:
    """Crisp architectural quarter-sawn European white oak (#D8BC94) with clean linear grain (no cloudy blotches)."""
    # High-frequency longitudinal fibers along X, minimal broad clouding so bookcase backs read sharp & architectural
    warp_subtle = periodic_fbm(SIZE, SIZE, 2, 12, 2, 2.0, 0.42, seed=101)
    grain_streak = periodic_fbm(SIZE, SIZE, 2, 72, 3, 2.0, 0.48, seed=102)
    grain_fine = periodic_fbm(SIZE, SIZE, 4, 140, 3, 2.0, 0.45, seed=103)

    y_coord = np.linspace(0.0, 1.0, SIZE, endpoint=False, dtype=np.float32)[:, None]

    # 12 subtle quarter-sawn oak planks across 1024px with barely-visible joinery seams
    n_planks = 12.0
    plank_pos = y_coord * n_planks
    plank_idx = np.floor(plank_pos).astype(np.int32)
    plank_frac = plank_pos - plank_idx
    seam_dist = np.minimum(plank_frac, 1.0 - plank_frac)
    plank_seam = np.clip(1.0 - seam_dist / 0.0022, 0.0, 1.0) * 0.12

    plank_tones = np.array([0.992, 1.006, 0.996, 1.004, 0.994, 1.005, 0.997, 1.003, 0.995, 1.004, 0.998, 1.002], dtype=np.float32)[plank_idx]
    plank_phase = np.array([0.0, 0.31, 0.67, 0.19, 0.53, 0.82, 0.11, 0.44, 0.72, 0.25, 0.61, 0.89], dtype=np.float32)[plank_idx]

    # Crisp linear cathedral/quarter-sawn wood fibers running cleanly along U
    growth_u = y_coord * 18.0 + plank_phase + warp_subtle * 0.36 + grain_streak * 0.24
    ring_wave = 0.5 + 0.5 * np.sin(growth_u * (2.0 * math.pi))

    # Elongated fine oak vessel pores along U
    pore_field_a = periodic_value_noise(SIZE, SIZE, 16, 260, np.random.default_rng(104))
    pore_field_b = periodic_value_noise(SIZE, SIZE, 24, 380, np.random.default_rng(105))
    pores_a = np.clip((pore_field_a - 0.72) / 0.14, 0.0, 1.0)
    pores_b = np.clip((pore_field_b - 0.75) / 0.13, 0.0, 1.0)
    pores = np.clip(
        np.maximum(pores_a, pores_b * 0.78) * (0.40 + 0.60 * (1.0 - ring_wave)),
        0.0,
        1.0,
    )

    # Clean warm European white oak centered on #D8BC94
    tone_t = np.clip(0.46 * ring_wave + 0.30 * grain_streak + 0.24 * grain_fine, 0.0, 1.0)
    albedo = mix_rgb((201, 171, 130), (229, 203, 165), tone_t) * plank_tones[..., None]

    pore_col = np.array([170, 138, 99], dtype=np.float32)[None, None, :] / 255.0
    seam_col = np.array([186, 155, 116], dtype=np.float32)[None, None, :] / 255.0
    albedo = albedo * (1.0 - pores[..., None] * 0.28) + pore_col * (pores[..., None] * 0.28)
    albedo = albedo * (1.0 - plank_seam[..., None] * 0.06) + seam_col * (plank_seam[..., None] * 0.06)

    height = np.clip(
        0.58
        + 0.16 * ring_wave
        + 0.14 * grain_streak
        + 0.10 * grain_fine
        - 0.24 * pores
        - 0.14 * plank_seam,
        0.0,
        1.0,
    )

    roughness = np.clip(
        0.66 + 0.09 * (1.0 - ring_wave) + 0.06 * grain_fine + 0.08 * pores,
        0.64,
        0.84,
    )

    save_rgb(albedo, TEX_DIR / "oak_albedo.png")
    save_normal(height, strength=3.0, path=TEX_DIR / "oak_normal.png")
    save_gray(roughness, TEX_DIR / "oak_roughness.png")
    print("[PBR] Generated oak_albedo/normal/roughness.png")


def generate_travertine() -> None:
    """Carlo Scarpa honed porous Roman travertine (#D4CAB8 to #ECE5D7) with crisp lenticular vugs & masonry courses."""
    mineral_cloud = periodic_fbm(SIZE, SIZE, 4, 4, 4, 2.0, 0.52, seed=201)
    bedding_gentle = periodic_fbm(SIZE, SIZE, 2, 10, 3, 2.0, 0.50, seed=202)
    sediment_soft = periodic_fbm(SIZE, SIZE, 4, 24, 3, 2.0, 0.48, seed=203)
    mineral_grain = periodic_fbm(SIZE, SIZE, 36, 48, 3, 2.0, 0.45, seed=204)

    stone_tone = np.clip(
        0.38 * mineral_cloud
        + 0.30 * bedding_gentle
        + 0.20 * sediment_soft
        + 0.12 * mineral_grain,
        0.0,
        1.0,
    )

    # Crisp elongated lenticular sedimentary travertine pores + fine masonry course joints
    vug_a = periodic_value_noise(SIZE, SIZE, 16, 84, np.random.default_rng(205))
    vug_b = periodic_value_noise(SIZE, SIZE, 28, 132, np.random.default_rng(206))
    organic_mask = np.clip((0.55 * mineral_cloud + 0.45 * bedding_gentle - 0.22) / 0.55, 0.30, 1.0)
    vugs = np.maximum(
        np.clip((vug_a - 0.74) / 0.14, 0.0, 1.0),
        np.clip((vug_b - 0.77) / 0.12, 0.0, 1.0) * 0.82,
    ) * organic_mask

    pit_a = periodic_value_noise(SIZE, SIZE, 140, 210, np.random.default_rng(207))
    pit_b = periodic_value_noise(SIZE, SIZE, 220, 290, np.random.default_rng(208))
    micro_pits = np.maximum(
        np.clip((pit_a - 0.78) / 0.11, 0.0, 1.0),
        np.clip((pit_b - 0.81) / 0.10, 0.0, 1.0) * 0.80,
    )

    pores = np.clip(np.maximum(vugs * 0.96, micro_pits * 0.32), 0.0, 1.0)

    # Subtle 4-course horizontal ashlar masonry joints per tile
    y_coord = np.linspace(0.0, 1.0, SIZE, endpoint=False, dtype=np.float32)[:, None]
    course_pos = y_coord * 4.0
    course_frac = course_pos - np.floor(course_pos)
    joint_dist = np.minimum(course_frac, 1.0 - course_frac)
    ashlar_joint = np.clip(1.0 - joint_dist / 0.0025, 0.0, 1.0)

    albedo = mix_rgb((212, 202, 184), (236, 229, 215), stone_tone)
    pit_col = np.array([148, 136, 118], dtype=np.float32)[None, None, :] / 255.0
    joint_col = np.array([162, 150, 132], dtype=np.float32)[None, None, :] / 255.0
    albedo = albedo * (1.0 - pores[..., None] * 0.50) + pit_col * (pores[..., None] * 0.50)
    albedo = albedo * (1.0 - ashlar_joint[..., None] * 0.24) + joint_col * (ashlar_joint[..., None] * 0.24)

    height = np.clip(
        0.92 + 0.05 * sediment_soft + 0.03 * mineral_grain - 0.50 * pores - 0.22 * ashlar_joint,
        0.0,
        1.0,
    )
    roughness = np.clip(
        0.76 + 0.05 * mineral_grain + 0.04 * (1.0 - mineral_cloud) + 0.14 * pores,
        0.75,
        0.94,
    )

    save_rgb(albedo, TEX_DIR / "travertine_albedo.png")
    save_normal(height, strength=3.8, path=TEX_DIR / "travertine_normal.png")
    save_gray(roughness, TEX_DIR / "travertine_roughness.png")
    print("[PBR] Generated travertine_albedo/normal/roughness.png")


def generate_plaster() -> None:
    """Matte Venetian lime plaster (#F6F5F0) with subtle trowel clouding and fine mineral grain."""
    cloud = periodic_fbm(SIZE, SIZE, 4, 4, 4, 2.0, 0.55, seed=301)
    trowel = periodic_fbm(SIZE, SIZE, 8, 8, 3, 2.1, 0.52, seed=302)
    lime_grain = periodic_fbm(SIZE, SIZE, 48, 48, 3, 2.0, 0.5, seed=303)

    trowel_sweep = np.clip(0.55 * cloud + 0.45 * trowel, 0.0, 1.0)
    albedo = mix_rgb((238, 236, 229), (251, 250, 246), trowel_sweep * 0.8 + lime_grain * 0.2)

    height = np.clip(0.50 + 0.24 * trowel_sweep + 0.22 * lime_grain, 0.0, 1.0)
    roughness = np.clip(0.85 + 0.07 * lime_grain + 0.04 * (1.0 - trowel_sweep), 0.85, 0.96)

    save_rgb(albedo, TEX_DIR / "plaster_albedo.png")
    save_normal(height, strength=2.2, path=TEX_DIR / "plaster_normal.png")
    save_gray(roughness, TEX_DIR / "plaster_roughness.png")
    print("[PBR] Generated plaster_albedo/normal/roughness.png")


def generate_brass() -> None:
    """Satin directional brushed brass (#C6A96C) with anisotropic micro-brushing."""
    brush_fine = periodic_fbm(SIZE, SIZE, 4, 256, 3, 2.0, 0.55, seed=401)
    brush_ultra = periodic_fbm(SIZE, SIZE, 12, 384, 2, 2.0, 0.5, seed=402)
    patina = periodic_fbm(SIZE, SIZE, 5, 5, 4, 2.0, 0.5, seed=403)

    streak = np.clip(0.62 * brush_fine + 0.38 * brush_ultra, 0.0, 1.0)
    tone = np.clip(0.65 * streak + 0.35 * patina, 0.0, 1.0)

    # Base #C6A96C (198, 169, 108)
    albedo = mix_rgb((180, 150, 91), (216, 189, 130), tone)

    height = np.clip(0.45 + 0.42 * streak + 0.10 * patina, 0.0, 1.0)
    roughness = np.clip(0.25 + 0.11 * (1.0 - streak) + 0.04 * (1.0 - patina), 0.25, 0.40)

    save_rgb(albedo, TEX_DIR / "brass_albedo.png")
    save_normal(height, strength=1.8, path=TEX_DIR / "brass_normal.png")
    save_gray(roughness, TEX_DIR / "brass_roughness.png")
    print("[PBR] Generated brass_albedo/normal/roughness.png")


def generate_basalt() -> None:
    """Smooth natural volcanic basalt (#3B4248) with fine mineral grain (zero Voronoi polygons)."""
    macro = periodic_fbm(SIZE, SIZE, 5, 5, 5, 2.0, 0.54, seed=501)
    grain = periodic_fbm(SIZE, SIZE, 24, 24, 4, 2.1, 0.52, seed=502)
    micro_crystal = periodic_fbm(SIZE, SIZE, 96, 96, 3, 2.0, 0.5, seed=505)
    vesicle_field = periodic_fbm(SIZE, SIZE, 48, 48, 3, 2.0, 0.5, seed=504)
    fine_vesicles = np.clip((vesicle_field - 0.74) / 0.10, 0.0, 1.0) * 0.45

    tone = np.clip(0.50 * macro + 0.34 * grain + 0.16 * micro_crystal, 0.0, 1.0)
    # Smooth mineral basalt centered around #3B4248 (59, 66, 72)
    albedo = mix_rgb((46, 52, 58), (76, 84, 91), tone)
    albedo = albedo * (1.0 - fine_vesicles[..., None] * 0.22)

    height = np.clip(0.55 + 0.22 * macro + 0.15 * grain + 0.08 * micro_crystal - 0.18 * fine_vesicles, 0.0, 1.0)
    roughness = np.clip(0.79 + 0.08 * grain + 0.04 * micro_crystal + 0.04 * fine_vesicles, 0.78, 0.93)

    save_rgb(albedo, TEX_DIR / "basalt_albedo.png")
    save_normal(height, strength=3.0, path=TEX_DIR / "basalt_normal.png")
    save_gray(roughness, TEX_DIR / "basalt_roughness.png")
    print("[PBR] Generated basalt_albedo/normal/roughness.png")


def float_rgb_to_rgbe(rgb: np.ndarray) -> np.ndarray:
    """Convert HxWx3 linear float32 RGB to HxWx4 uint8 Radiance RGBE bytes."""
    h, w, _ = rgb.shape
    max_v = np.max(rgb, axis=-1)
    rgbe = np.zeros((h, w, 4), dtype=np.uint8)

    valid = max_v >= 1e-32
    # np.frexp returns mantissa in [0.5, 1.0) and exponent such that max_v = mantissa * 2**exp
    _, exp = np.frexp(np.where(valid, max_v, 1.0))
    scale = np.ldexp(1.0, exp)  # 2**exp

    # Matches Three.js RGBELoader: val = byte * 2**(e - 128) / 255
    encoded_rgb = np.clip(np.round((rgb / scale[..., None]) * 255.0), 0, 255).astype(np.uint8)
    rgbe[valid, :3] = encoded_rgb[valid]
    rgbe[valid, 3] = np.clip(exp[valid] + 128, 0, 255).astype(np.uint8)
    return rgbe


def generate_studio_skylight_hdr() -> None:
    """
    Generate 256x128 uncompressed Radiance .hdr equirectangular environment map:
    - Soft warm architectural skylight oculus at zenith (+Y)
    - Two asymmetric architectural clerestory window softboxes (warm key + cool fill)
      separated by darker wall contrast so brass/metals read crisply instead of plastic
    - Subtle warm travertine ground bounce at nadir (-Y)
    """
    w, h = 256, 128
    # Row 0 -> zenith (+Y, phi = 0), Row h-1 -> nadir (-Y, phi = pi)
    u = np.linspace(0.0, 1.0, w, endpoint=False, dtype=np.float32)[None, :]
    v = np.linspace(0.5 / h, 1.0 - 0.5 / h, h, dtype=np.float32)[:, None]

    theta = u * 2.0 * math.pi  # azimuth
    phi = v * math.pi          # polar angle from +Y zenith

    dir_x = np.sin(phi) * np.cos(theta)
    dir_y = np.cos(phi)
    dir_z = np.sin(phi) * np.sin(theta)

    # Base architectural interior ambient gradient
    sky_t = np.clip(dir_y * 0.5 + 0.5, 0.0, 1.0)
    up_weight = np.clip(dir_y, 0.0, 1.0)
    down_weight = np.clip(-dir_y, 0.0, 1.0)

    # Cool-neutral ambient wall base + warm skylight above + travertine ground bounce below
    rad = np.zeros((h, w, 3), dtype=np.float32)
    rad[..., 0] = 0.18 + 0.72 * np.power(up_weight, 0.75) + 0.24 * np.power(down_weight, 0.7)
    rad[..., 1] = 0.19 + 0.70 * np.power(up_weight, 0.75) + 0.22 * np.power(down_weight, 0.7)
    rad[..., 2] = 0.22 + 0.66 * np.power(up_weight, 0.75) + 0.18 * np.power(down_weight, 0.7)

    # Overhead Museum Skylight Oculus (zenith softbox)
    zenith_cone = np.clip((dir_y - 0.74) / 0.26, 0.0, 1.0)
    zenith_soft = zenith_cone * zenith_cone * (3.0 - 2.0 * zenith_cone)
    rad[..., 0] += zenith_soft * 1.95
    rad[..., 1] += zenith_soft * 1.85
    rad[..., 2] += zenith_soft * 1.65

    # Warm Key Clerestory Window Softbox (azimuth 45 deg, elevation ~28 deg)
    kx, ky, kz = math.cos(0.78) * 0.88, 0.47, math.sin(0.78) * 0.88
    dot_k = np.clip(dir_x * kx + dir_y * ky + dir_z * kz, 0.0, 1.0)
    win_key = np.power(dot_k, 10.0)
    rad[..., 0] += win_key * 2.55
    rad[..., 1] += win_key * 2.35
    rad[..., 2] += win_key * 1.95

    # Cool Architectural Fill Window (azimuth -135 deg, elevation ~18 deg)
    fx, fy, fz = math.cos(-2.35) * 0.95, 0.31, math.sin(-2.35) * 0.95
    dot_f = np.clip(dir_x * fx + dir_y * fy + dir_z * fz, 0.0, 1.0)
    win_fill = np.power(dot_f, 8.0)
    rad[..., 0] += win_fill * 1.05
    rad[..., 1] += win_fill * 1.18
    rad[..., 2] += win_fill * 1.38

    # Subtle horizon rim accent
    horizon_glow = np.exp(-((dir_y - 0.05) ** 2) / 0.045) * (0.5 + 0.5 * np.cos(theta - 0.78))
    rad[..., 0] += horizon_glow * 0.28
    rad[..., 1] += horizon_glow * 0.26
    rad[..., 2] += horizon_glow * 0.24

    # Clamp to reasonable HDR peak so ACES Filmic stays natural
    rad = np.clip(rad, 0.01, 4.8)
    rgbe = float_rgb_to_rgbe(rad)

    # Guard against Three.js RGBELoader's RLE magic check on first 4 bytes ([2, 2, <128, ...])
    if rgbe[0, 0, 0] == 2 and rgbe[0, 0, 1] == 2 and (rgbe[0, 0, 2] & 0x80) == 0:
        rgbe[0, 0, 0] = 3

    out_path = HDRI_DIR / "studio_skylight.hdr"
    header = f"#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y {h} +X {w}\n".encode("ascii")
    with open(out_path, "wb") as f:
        f.write(header)
        f.write(rgbe.tobytes())
    print(f"[HDRI] Generated {out_path.name} ({w}x{h}, {out_path.stat().st_size} bytes)")


def main() -> None:
    TEX_DIR.mkdir(parents=True, exist_ok=True)
    HDRI_DIR.mkdir(parents=True, exist_ok=True)
    generate_oak()
    generate_travertine()
    generate_plaster()
    generate_brass()
    generate_basalt()
    generate_studio_skylight_hdr()
    print("[PBR] All 15 PNG textures + 1 HDRI generated successfully.")


if __name__ == "__main__":
    main()
