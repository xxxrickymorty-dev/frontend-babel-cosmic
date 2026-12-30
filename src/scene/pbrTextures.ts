import * as THREE from 'three';

export interface ProceduralPBRSuite {
  // Architectural 1024x1024 multi-channel PBR maps (loaded from /textures/*.webp)
  oakAlbedo: THREE.Texture;
  oakNormal: THREE.Texture;
  oakRoughness: THREE.Texture;
  oakAO: THREE.Texture;
  oakBump?: THREE.CanvasTexture;

  travertineAlbedo: THREE.Texture;
  travertineNormal: THREE.Texture;
  travertineRoughness: THREE.Texture;
  travertineAO: THREE.Texture;
  travertineBump?: THREE.CanvasTexture;

  plasterAlbedo: THREE.Texture;
  plasterNormal: THREE.Texture;
  plasterRoughness: THREE.Texture;
  plasterAO: THREE.Texture;

  brassAlbedo: THREE.Texture;
  brassNormal: THREE.Texture;
  brassRoughness: THREE.Texture;

  basaltAlbedo: THREE.Texture;
  basaltNormal: THREE.Texture;
  basaltRoughness: THREE.Texture;
  basaltAO: THREE.Texture;

  // CC0 scan channels (channel-only philosophy: mineral/fiber/weathering relief & roughness)
  concreteWallAlbedo: THREE.Texture;
  concreteWallNormal: THREE.Texture;
  concreteWallRoughness: THREE.Texture;

  graniteTileAlbedo: THREE.Texture;
  graniteTileNormal: THREE.Texture;
  graniteTileRoughness: THREE.Texture;

  leafyGrassAlbedo: THREE.Texture;
  leafyGrassNormal: THREE.Texture;

  lunarGravelAlbedo: THREE.Texture;
  lunarGravelNormal: THREE.Texture;
  lunarGravelRoughness: THREE.Texture;

  fabricNormal: THREE.Texture;
  fabricRoughness: THREE.Texture;

  metalWearNormal: THREE.Texture;
  metalWearRoughness: THREE.Texture;

  // CC0 ambientCG terrain & dual-flow water normal maps (/textures/terrain/*.webp)
  terrainSnowAlbedo: THREE.Texture;
  terrainSnowNormal: THREE.Texture;
  terrainSnowRoughness: THREE.Texture;

  terrainCliffAlbedo: THREE.Texture;
  terrainCliffNormal: THREE.Texture;
  terrainCliffRoughness: THREE.Texture;

  terrainMossAlbedo: THREE.Texture;
  terrainMossNormal: THREE.Texture;
  terrainMossRoughness: THREE.Texture;

  terrainRiverPebblesAlbedo: THREE.Texture;
  terrainRiverPebblesNormal: THREE.Texture;
  terrainRiverPebblesRoughness: THREE.Texture;

  terrainMudBankAlbedo: THREE.Texture;
  terrainMudBankNormal: THREE.Texture;
  terrainMudBankRoughness: THREE.Texture;

  // Poly Haven CC0 bark PBR sets (/textures/bark/*.webp)
  barkWillowAlbedo: THREE.Texture;
  barkWillowNormal: THREE.Texture;
  barkWillowRoughness: THREE.Texture;

  barkPineAlbedo: THREE.Texture;
  barkPineNormal: THREE.Texture;
  barkPineRoughness: THREE.Texture;

  waterNormalA: THREE.Texture;
  waterNormalB: THREE.Texture;

  // High-res feathered RGBA botanical atlases (tailored for alphaToCoverage: true)
  botanicalWisteria: THREE.Texture;
  botanicalWillow: THREE.Texture;
  botanicalWillowHD: THREE.Texture;
  botanicalLilyPad: THREE.Texture;
  botanicalPineBough: THREE.Texture;
  botanicalSakura: THREE.Texture;
  botanicalSnowSpruce: THREE.Texture;
  botanicalMarshReeds: THREE.Texture;

  // Specialized celestial & editorial textures
  printedPageAlbedo: THREE.CanvasTexture;
  saturnAlbedo: THREE.CanvasTexture;
  saturnRingMap: THREE.CanvasTexture;
  lunarAlbedo: THREE.Texture;
  lunarBump: THREE.Texture;
  earthAlbedo: THREE.Texture;
  softGlowSprite: THREE.CanvasTexture;
}

let cachedSuite: ProceduralPBRSuite | null = null;
const textureLoader = new THREE.TextureLoader();

function loadPBRTexture(
  url: string,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  clamp = false
): THREE.Texture {
  const tex = textureLoader.load(url);
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function getProceduralPBRSuite(): ProceduralPBRSuite {
  if (cachedSuite) return cachedSuite;

  // 1. Quarter-sawn Light Oak 1024x1024 PBR Suite (real CC0 scan, repeat 3, 2)
  const oakAlbedo = loadPBRTexture('/textures/oak_albedo.webp', true, 3, 2);
  const oakNormal = loadPBRTexture('/textures/oak_normal.webp', false, 3, 2);
  const oakRoughness = loadPBRTexture('/textures/oak_roughness.webp', false, 3, 2);
  const oakAO = loadPBRTexture('/textures/oak_ao.webp', false, 3, 2);

  // 2. Honed Porous Travertine 1024x1024 PBR Suite (real CC0 scan + repaired mineral normal, repeat 3, 3)
  const travertineAlbedo = loadPBRTexture('/textures/travertine_albedo.webp', true, 3, 3);
  const travertineNormal = loadPBRTexture('/textures/travertine_normal.webp', false, 3, 3);
  const travertineRoughness = loadPBRTexture('/textures/travertine_roughness.webp', false, 3, 3);
  const travertineAO = loadPBRTexture('/textures/travertine_ao.webp', false, 3, 3);

  // 3. Matte Venetian Lime Plaster 1024x1024 PBR Suite (real CC0 scan, repeat 2, 2)
  const plasterAlbedo = loadPBRTexture('/textures/plaster_albedo.webp', true, 2, 2);
  const plasterNormal = loadPBRTexture('/textures/plaster_normal.webp', false, 2, 2);
  const plasterRoughness = loadPBRTexture('/textures/plaster_roughness.webp', false, 2, 2);
  const plasterAO = loadPBRTexture('/textures/plaster_ao.webp', false, 2, 2);

  // 4. Satin Directional Brushed Brass 1024x1024 PBR Suite (real CC0 scan, repeat 2, 2)
  const brassAlbedo = loadPBRTexture('/textures/brass_albedo.webp', true, 2, 2);
  const brassNormal = loadPBRTexture('/textures/brass_normal.webp', false, 2, 2);
  const brassRoughness = loadPBRTexture('/textures/brass_roughness.webp', false, 2, 2);

  // 5. Weathered Abyssal / Lunar Basalt 1024x1024 PBR Suite (real CC0 scan, repeat 3, 3)
  const basaltAlbedo = loadPBRTexture('/textures/basalt_albedo.webp', true, 3, 3);
  const basaltNormal = loadPBRTexture('/textures/basalt_normal.webp', false, 3, 3);
  const basaltRoughness = loadPBRTexture('/textures/basalt_roughness.webp', false, 3, 3);
  const basaltAO = loadPBRTexture('/textures/basalt_ao.webp', false, 3, 3);

  // 6. CC0 Poly Haven Scan Channels (/textures/scans/*.webp)
  const concreteWallAlbedo = loadPBRTexture('/textures/scans/concrete_wall_albedo.webp', true, 2, 2);
  const concreteWallNormal = loadPBRTexture('/textures/scans/concrete_wall_normal.webp', false, 2, 2);
  const concreteWallRoughness = loadPBRTexture('/textures/scans/concrete_wall_roughness.webp', false, 2, 2);

  const graniteTileAlbedo = loadPBRTexture('/textures/scans/granite_tile_albedo.webp', true, 2, 2);
  const graniteTileNormal = loadPBRTexture('/textures/scans/granite_tile_normal.webp', false, 2, 2);
  const graniteTileRoughness = loadPBRTexture('/textures/scans/granite_tile_roughness.webp', false, 2, 2);

  const leafyGrassAlbedo = loadPBRTexture('/textures/scans/leafy_grass_albedo.webp', true, 4, 4);
  const leafyGrassNormal = loadPBRTexture('/textures/scans/leafy_grass_normal.webp', false, 4, 4);

  const lunarGravelAlbedo = loadPBRTexture('/textures/scans/lunar_gravel_albedo.webp', true, 4, 4);
  const lunarGravelNormal = loadPBRTexture('/textures/scans/lunar_gravel_normal.webp', false, 4, 4);
  const lunarGravelRoughness = loadPBRTexture('/textures/scans/lunar_gravel_roughness.webp', false, 4, 4);

  const fabricNormal = loadPBRTexture('/textures/scans/fabric_wool_normal.webp', false, 4, 4);
  const fabricRoughness = loadPBRTexture('/textures/scans/fabric_wool_roughness.webp', false, 4, 4);

  const metalWearNormal = loadPBRTexture('/textures/scans/metal_wear_normal.webp', false, 3, 3);
  const metalWearRoughness = loadPBRTexture('/textures/scans/metal_wear_roughness.webp', false, 3, 3);

  // 6b. ambientCG CC0 terrain & dual-flow water normal maps (/textures/terrain/*.webp)
  const terrainSnowAlbedo = loadPBRTexture('/textures/terrain/snow_albedo.webp', true, 4, 4);
  const terrainSnowNormal = loadPBRTexture('/textures/terrain/snow_normal.webp', false, 4, 4);
  const terrainSnowRoughness = loadPBRTexture('/textures/terrain/snow_roughness.webp', false, 4, 4);

  const terrainCliffAlbedo = loadPBRTexture('/textures/terrain/cliff_rock_albedo.webp', true, 3, 3);
  const terrainCliffNormal = loadPBRTexture('/textures/terrain/cliff_rock_normal.webp', false, 3, 3);
  const terrainCliffRoughness = loadPBRTexture('/textures/terrain/cliff_rock_roughness.webp', false, 3, 3);

  const terrainMossAlbedo = loadPBRTexture('/textures/terrain/moss_ground_albedo.webp', true, 4, 4);
  const terrainMossNormal = loadPBRTexture('/textures/terrain/moss_ground_normal.webp', false, 4, 4);
  const terrainMossRoughness = loadPBRTexture('/textures/terrain/moss_ground_roughness.webp', false, 4, 4);

  const terrainRiverPebblesAlbedo = loadPBRTexture('/textures/terrain/river_pebbles_albedo.webp', true, 3, 3);
  const terrainRiverPebblesNormal = loadPBRTexture('/textures/terrain/river_pebbles_normal.webp', false, 3, 3);
  const terrainRiverPebblesRoughness = loadPBRTexture('/textures/terrain/river_pebbles_roughness.webp', false, 3, 3);

  const terrainMudBankAlbedo = loadPBRTexture('/textures/terrain/mud_bank_albedo.webp', true, 3, 3);
  const terrainMudBankNormal = loadPBRTexture('/textures/terrain/mud_bank_normal.webp', false, 3, 3);
  const terrainMudBankRoughness = loadPBRTexture('/textures/terrain/mud_bank_roughness.webp', false, 3, 3);

  const barkWillowAlbedo = loadPBRTexture('/textures/bark/bark_willow_albedo.webp', true, 1, 1);
  const barkWillowNormal = loadPBRTexture('/textures/bark/bark_willow_normal.webp', false, 1, 1);
  const barkWillowRoughness = loadPBRTexture('/textures/bark/bark_willow_roughness.webp', false, 1, 1);

  const barkPineAlbedo = loadPBRTexture('/textures/bark/bark_pine_albedo.webp', true, 1, 1);
  const barkPineNormal = loadPBRTexture('/textures/bark/bark_pine_normal.webp', false, 1, 1);
  const barkPineRoughness = loadPBRTexture('/textures/bark/bark_pine_roughness.webp', false, 1, 1);

  const waterNormalA = loadPBRTexture('/textures/terrain/water_normal_a.webp', false, 4, 4);
  const waterNormalB = loadPBRTexture('/textures/terrain/water_normal_b.webp', false, 4, 4);

  // 7. Feathered RGBA Botanical Alpha Atlases (ClampToEdge for clean alphaToCoverage silhouettes)
  const botanicalWisteria = loadPBRTexture('/textures/botanical/wisteria_cluster.webp', true, 1, 1, true);
  const botanicalWillow = loadPBRTexture('/textures/botanical/willow_frond.webp', true, 1, 1, true);
  const botanicalWillowHD = loadPBRTexture('/textures/botanical/willow_curtain_hd.webp', true, 1, 1, true);
  const botanicalLilyPad = loadPBRTexture('/textures/botanical/lily_pad_veined.webp', true, 1, 1, true);
  const botanicalPineBough = loadPBRTexture('/textures/botanical/ukiyoe_pine_bough.webp', true, 1, 1, true);
  const botanicalSakura = loadPBRTexture('/textures/botanical/sakura_bough.webp', true, 1, 1, true);
  const botanicalSnowSpruce = loadPBRTexture('/textures/botanical/snow_spruce_bough.webp', true, 1, 1, true);
  const botanicalMarshReeds = loadPBRTexture('/textures/botanical/marsh_reeds.webp', true, 1, 1, true);

  // 8. Crisp 512x512 Double-Page Archival Codex Manuscript (bold iron-gall ink, crimson rubric & crimson ribbon)
  const [pgC, pgCtx] = makeCanvas(512, 512);
  pgCtx.fillStyle = '#F3EBDA';
  pgCtx.fillRect(0, 0, 512, 512);
  // Subtle central gutter crease shading + crimson silk bookmark ribbon
  const gGrad = pgCtx.createLinearGradient(236, 0, 276, 0);
  gGrad.addColorStop(0.0, 'rgba(90, 72, 52, 0)');
  gGrad.addColorStop(0.5, 'rgba(55, 40, 28, 0.32)');
  gGrad.addColorStop(1.0, 'rgba(90, 72, 52, 0)');
  pgCtx.fillStyle = gGrad;
  pgCtx.fillRect(236, 0, 40, 512);
  pgCtx.fillStyle = 'rgba(140, 36, 24, 0.88)';
  pgCtx.fillRect(253, 18, 6, 486);
  // Page border rules & red rubric headers
  pgCtx.strokeStyle = 'rgba(140, 36, 24, 0.68)';
  pgCtx.lineWidth = 2.6;
  pgCtx.strokeRect(26, 30, 206, 452);
  pgCtx.strokeRect(280, 30, 206, 452);
  pgCtx.fillStyle = 'rgba(140, 36, 24, 0.90)';
  pgCtx.fillRect(46, 50, 128, 12);
  pgCtx.fillRect(298, 50, 136, 12);
  // Drop cap illumination block
  pgCtx.fillStyle = 'rgba(140, 36, 24, 0.86)';
  pgCtx.fillRect(46, 76, 40, 40);
  pgCtx.strokeStyle = 'rgba(182, 138, 64, 0.95)';
  pgCtx.lineWidth = 2.5;
  pgCtx.strokeRect(46, 76, 40, 40);
  // Bold dark iron-gall sepia ink double-column serif lines
  pgCtx.fillStyle = 'rgba(28, 20, 14, 0.92)';
  for (let row = 0; row < 24; row++) {
    const y = 78 + row * 15;
    const xStart = row < 3 ? 96 : 46;
    const maxW = row < 3 ? 118 : 168;
    const w = maxW - ((row * 19) % 24);
    pgCtx.fillRect(xStart, y, w, 6.5);
  }
  // Right folio bold geometric armillary / celestial engraving diagram
  pgCtx.strokeStyle = 'rgba(28, 20, 14, 0.90)';
  pgCtx.lineWidth = 3.2;
  for (const rad of [70, 52, 32]) {
    pgCtx.beginPath();
    pgCtx.arc(382, 178, rad, 0, Math.PI * 2);
    pgCtx.stroke();
  }
  pgCtx.beginPath();
  pgCtx.moveTo(300, 178);
  pgCtx.lineTo(464, 178);
  pgCtx.moveTo(382, 96);
  pgCtx.lineTo(382, 260);
  pgCtx.moveTo(324, 120);
  pgCtx.lineTo(440, 236);
  pgCtx.stroke();
  pgCtx.fillStyle = 'rgba(28, 20, 14, 0.88)';
  for (let row = 0; row < 10; row++) {
    const y = 284 + row * 16;
    const w = 166 - ((row * 23) % 28);
    pgCtx.fillRect(298, y, w, 6.5);
  }
  const printedPageAlbedo = finalizeTex(pgC, true, 1, 1);
  printedPageAlbedo.wrapS = THREE.ClampToEdgeWrapping;
  printedPageAlbedo.wrapT = THREE.ClampToEdgeWrapping;

  // 9. Saturn Atmospheric Bands Albedo
  const [satC, satCtx] = makeCanvas(512, 256);
  const satGrad = satCtx.createLinearGradient(0, 0, 0, 256);
  satGrad.addColorStop(0.0, '#A9926E');
  satGrad.addColorStop(0.18, '#D7BE96');
  satGrad.addColorStop(0.32, '#EAD8B7');
  satGrad.addColorStop(0.48, '#C8AC7E');
  satGrad.addColorStop(0.55, '#F2E5CA');
  satGrad.addColorStop(0.72, '#D3B78A');
  satGrad.addColorStop(0.88, '#B89B71');
  satGrad.addColorStop(1.0, '#9B8361');
  satCtx.fillStyle = satGrad;
  satCtx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 64; i++) {
    const y = (i * 4) % 256;
    satCtx.fillStyle = i % 2 === 0 ? 'rgba(255,248,232,0.08)' : 'rgba(110,85,55,0.08)';
    satCtx.fillRect(0, y, 512, 2);
  }
  const saturnAlbedo = finalizeTex(satC, true, 1, 1);

  // 10. Saturn Concentric Ring Map (with smooth optical-density Cassini & Encke divisions)
  const [ringC, ringCtx] = makeCanvas(512, 512);
  const cx = 256;
  const cy = 256;
  ringCtx.clearRect(0, 0, 512, 512);
  for (let r = 108; r <= 252; r += 0.75) {
    const norm = (r - 108) / (252 - 108);
    const cassiniDip = 1.0 - 0.88 * Math.exp(-Math.pow((norm - 0.635) / 0.022, 2));
    const enckeDip = 1.0 - 0.72 * Math.exp(-Math.pow((norm - 0.882) / 0.008, 2));
    const bRingBoost = norm > 0.22 && norm < 0.60 ? 1.18 : 0.76;
    const fineBand = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(r * 0.52) * Math.cos(r * 0.17));
    const edgeFade = Math.min(1, norm / 0.12) * Math.min(1, (1 - norm) / 0.08);
    const alpha = Math.min(0.84, 0.42 * bRingBoost * fineBand * cassiniDip * enckeDip * edgeFade);
    const warm = 216 + Math.round(Math.sin(r * 0.19) * 18);
    ringCtx.strokeStyle = `rgba(${warm}, ${warm - 19}, ${warm - 48}, ${Math.max(0, alpha).toFixed(3)})`;
    ringCtx.lineWidth = 1.35;
    ringCtx.beginPath();
    ringCtx.arc(cx, cy, r, 0, Math.PI * 2);
    ringCtx.stroke();
  }
  const saturnRingMap = finalizeTex(ringC, true, 1, 1);
  saturnRingMap.wrapS = THREE.ClampToEdgeWrapping;
  saturnRingMap.wrapT = THREE.ClampToEdgeWrapping;

  // 11. Lunar Regolith Albedo & Crater Bump (1024x512 seamless spherical 3D fBm + natural craters)
  const lunarAlbedo = loadPBRTexture('/textures/lunar_albedo.webp', true, 1, 1);
  const lunarBump = loadPBRTexture('/textures/lunar_bump.webp', false, 1, 1);

  // 12. 5F/6F Curved Earth Albedo (1024x512 seamless spherical oceans, continents, clouds)
  const earthAlbedo = loadPBRTexture('/textures/earth_albedo.webp', true, 1, 1);

  // 13. Soft Gaussian Star / Stardust Glow Sprite
  const [spC, spCtx] = makeCanvas(64, 64);
  const spGrad = spCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
  spGrad.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
  spGrad.addColorStop(0.25, 'rgba(255, 250, 240, 0.85)');
  spGrad.addColorStop(0.6, 'rgba(255, 244, 224, 0.22)');
  spGrad.addColorStop(1.0, 'rgba(255, 244, 224, 0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 64, 64);
  const softGlowSprite = finalizeTex(spC, true, 1, 1);
  softGlowSprite.wrapS = THREE.ClampToEdgeWrapping;
  softGlowSprite.wrapT = THREE.ClampToEdgeWrapping;

  cachedSuite = {
    oakAlbedo,
    oakNormal,
    oakRoughness,
    oakAO,
    travertineAlbedo,
    travertineNormal,
    travertineRoughness,
    travertineAO,
    plasterAlbedo,
    plasterNormal,
    plasterRoughness,
    plasterAO,
    brassAlbedo,
    brassNormal,
    brassRoughness,
    basaltAlbedo,
    basaltNormal,
    basaltRoughness,
    basaltAO,
    concreteWallAlbedo,
    concreteWallNormal,
    concreteWallRoughness,
    graniteTileAlbedo,
    graniteTileNormal,
    graniteTileRoughness,
    leafyGrassAlbedo,
    leafyGrassNormal,
    lunarGravelAlbedo,
    lunarGravelNormal,
    lunarGravelRoughness,
    fabricNormal,
    fabricRoughness,
    metalWearNormal,
    metalWearRoughness,
    terrainSnowAlbedo,
    terrainSnowNormal,
    terrainSnowRoughness,
    terrainCliffAlbedo,
    terrainCliffNormal,
    terrainCliffRoughness,
    terrainMossAlbedo,
    terrainMossNormal,
    terrainMossRoughness,
    terrainRiverPebblesAlbedo,
    terrainRiverPebblesNormal,
    terrainRiverPebblesRoughness,
    terrainMudBankAlbedo,
    terrainMudBankNormal,
    terrainMudBankRoughness,
    barkWillowAlbedo,
    barkWillowNormal,
    barkWillowRoughness,
    barkPineAlbedo,
    barkPineNormal,
    barkPineRoughness,
    waterNormalA,
    waterNormalB,
    botanicalWisteria,
    botanicalWillow,
    botanicalWillowHD,
    botanicalLilyPad,
    botanicalPineBough,
    botanicalSakura,
    botanicalSnowSpruce,
    botanicalMarshReeds,
    printedPageAlbedo,
    saturnAlbedo,
    saturnRingMap,
    lunarAlbedo,
    lunarBump,
    earthAlbedo,
    softGlowSprite,
  };
  return cachedSuite;
}
