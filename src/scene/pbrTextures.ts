import * as THREE from 'three';

export interface ProceduralPBRSuite {
  // Architectural 1024x1024 multi-channel PBR maps (loaded from /textures/*.png)
  oakAlbedo: THREE.Texture;
  oakNormal: THREE.Texture;
  oakRoughness: THREE.Texture;
  oakAO: THREE.Texture;
  oakBump: THREE.CanvasTexture;

  travertineAlbedo: THREE.Texture;
  travertineNormal: THREE.Texture;
  travertineRoughness: THREE.Texture;
  travertineAO: THREE.Texture;
  travertineBump: THREE.CanvasTexture;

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
  repeatY: number
): THREE.Texture {
  const tex = textureLoader.load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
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
  const oakAlbedo = loadPBRTexture('/textures/oak_albedo.png', true, 3, 2);
  const oakNormal = loadPBRTexture('/textures/oak_normal.png', false, 3, 2);
  const oakRoughness = loadPBRTexture('/textures/oak_roughness.png', false, 3, 2);
  const oakAO = loadPBRTexture('/textures/oak_ao.png', false, 3, 2);

  // Legacy bump fallback kept for callers using bumpMap={pbr.oakBump}
  const [oakBC, oakBCtx] = makeCanvas(512, 256);
  oakBCtx.fillStyle = '#808080';
  oakBCtx.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 2) {
    const wave = Math.sin(y * 0.22) * 8 + Math.sin(y * 0.71) * 4;
    const bVal = 128 + Math.round(wave) * 2;
    oakBCtx.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
    oakBCtx.fillRect(0, y, 512, 2);
  }
  for (let i = 0; i < 420; i++) {
    const x = (i * 73) % 512;
    const y = (i * 41) % 256;
    const len = 36 + (i % 5) * 18;
    oakBCtx.fillStyle = i % 2 === 0 ? 'rgba(95,95,95,0.35)' : 'rgba(165,165,165,0.35)';
    oakBCtx.fillRect(x, y, len, 1.5);
  }
  const oakBump = finalizeTex(oakBC, false, 6, 2);

  // 2. Honed Porous Travertine 1024x1024 PBR Suite (real CC0 scan, repeat 3, 3)
  const travertineAlbedo = loadPBRTexture('/textures/travertine_albedo.png', true, 3, 3);
  const travertineNormal = loadPBRTexture('/textures/travertine_normal.png', false, 3, 3);
  const travertineRoughness = loadPBRTexture('/textures/travertine_roughness.png', false, 3, 3);
  const travertineAO = loadPBRTexture('/textures/travertine_ao.png', false, 3, 3);

  const [travBC, travBCtx] = makeCanvas(512, 512);
  travBCtx.fillStyle = '#848484';
  travBCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) {
    const x = (i * 97) % 512;
    const y = (i * 59) % 512;
    const w = 4 + (i % 14);
    travBCtx.fillStyle = 'rgba(70, 70, 70, 0.35)';
    travBCtx.fillRect(x, y, w, 1.5);
  }
  const travertineBump = finalizeTex(travBC, false, 3, 3);

  // 3. Matte Venetian Lime Plaster 1024x1024 PBR Suite (real CC0 scan, repeat 2, 2)
  const plasterAlbedo = loadPBRTexture('/textures/plaster_albedo.png', true, 2, 2);
  const plasterNormal = loadPBRTexture('/textures/plaster_normal.png', false, 2, 2);
  const plasterRoughness = loadPBRTexture('/textures/plaster_roughness.png', false, 2, 2);
  const plasterAO = loadPBRTexture('/textures/plaster_ao.png', false, 2, 2);

  // 4. Satin Directional Brushed Brass 1024x1024 PBR Suite (real CC0 scan, repeat 2, 2)
  const brassAlbedo = loadPBRTexture('/textures/brass_albedo.png', true, 2, 2);
  const brassNormal = loadPBRTexture('/textures/brass_normal.png', false, 2, 2);
  const brassRoughness = loadPBRTexture('/textures/brass_roughness.png', false, 2, 2);

  // 5. Weathered Abyssal / Lunar Basalt 1024x1024 PBR Suite (real CC0 scan, repeat 3, 3)
  const basaltAlbedo = loadPBRTexture('/textures/basalt_albedo.png', true, 3, 3);
  const basaltNormal = loadPBRTexture('/textures/basalt_normal.png', false, 3, 3);
  const basaltRoughness = loadPBRTexture('/textures/basalt_roughness.png', false, 3, 3);
  const basaltAO = loadPBRTexture('/textures/basalt_ao.png', false, 3, 3);

  // 6. Crisp 512x512 Double-Page Archival Codex Manuscript (bold iron-gall ink, crimson rubric & crimson ribbon)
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

  // 7. Saturn Atmospheric Bands Albedo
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

  // 8. Saturn Concentric Ring Map (with smooth optical-density Cassini & Encke divisions)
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

  // 9. Lunar Regolith Albedo & Crater Bump (1024x512 seamless spherical 3D fBm + natural craters)
  const lunarAlbedo = loadPBRTexture('/textures/lunar_albedo.png', true, 1, 1);
  const lunarBump = loadPBRTexture('/textures/lunar_bump.png', false, 1, 1);

  // 10. 5F/6F Curved Earth Albedo (1024x512 seamless spherical oceans, continents, clouds)
  const earthAlbedo = loadPBRTexture('/textures/earth_albedo.png', true, 1, 1);

  // 11. Soft Gaussian Star / Stardust Glow Sprite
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
    oakBump,
    travertineAlbedo,
    travertineNormal,
    travertineRoughness,
    travertineAO,
    travertineBump,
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
