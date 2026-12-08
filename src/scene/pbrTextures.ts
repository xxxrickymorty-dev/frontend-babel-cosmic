import * as THREE from 'three';

export interface ProceduralPBRSuite {
  // Architectural 1024x1024 multi-channel PBR maps (loaded from /textures/*.png)
  oakAlbedo: THREE.Texture;
  oakNormal: THREE.Texture;
  oakRoughness: THREE.Texture;
  oakBump: THREE.CanvasTexture;

  travertineAlbedo: THREE.Texture;
  travertineNormal: THREE.Texture;
  travertineRoughness: THREE.Texture;
  travertineBump: THREE.CanvasTexture;

  plasterAlbedo: THREE.Texture;
  plasterNormal: THREE.Texture;
  plasterRoughness: THREE.Texture;

  brassAlbedo: THREE.Texture;
  brassNormal: THREE.Texture;
  brassRoughness: THREE.Texture;

  basaltAlbedo: THREE.Texture;
  basaltNormal: THREE.Texture;
  basaltRoughness: THREE.Texture;

  // Specialized celestial & editorial textures
  printedPageAlbedo: THREE.CanvasTexture;
  saturnAlbedo: THREE.CanvasTexture;
  saturnRingMap: THREE.CanvasTexture;
  lunarAlbedo: THREE.CanvasTexture;
  lunarBump: THREE.CanvasTexture;
  earthAlbedo: THREE.CanvasTexture;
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

  // 1. Quarter-sawn Light Oak 1024x1024 PBR Suite (repeat 3, 2)
  const oakAlbedo = loadPBRTexture('/textures/oak_albedo.png', true, 3, 2);
  const oakNormal = loadPBRTexture('/textures/oak_normal.png', false, 3, 2);
  const oakRoughness = loadPBRTexture('/textures/oak_roughness.png', false, 3, 2);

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

  // 2. Honed Porous Travertine 1024x1024 PBR Suite (repeat 3, 3)
  const travertineAlbedo = loadPBRTexture('/textures/travertine_albedo.png', true, 3, 3);
  const travertineNormal = loadPBRTexture('/textures/travertine_normal.png', false, 3, 3);
  const travertineRoughness = loadPBRTexture('/textures/travertine_roughness.png', false, 3, 3);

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

  // 3. Matte Venetian Lime Plaster 1024x1024 PBR Suite (repeat 2, 2)
  const plasterAlbedo = loadPBRTexture('/textures/plaster_albedo.png', true, 2, 2);
  const plasterNormal = loadPBRTexture('/textures/plaster_normal.png', false, 2, 2);
  const plasterRoughness = loadPBRTexture('/textures/plaster_roughness.png', false, 2, 2);

  // 4. Satin Directional Brushed Brass 1024x1024 PBR Suite (repeat 2, 2)
  const brassAlbedo = loadPBRTexture('/textures/brass_albedo.png', true, 2, 2);
  const brassNormal = loadPBRTexture('/textures/brass_normal.png', false, 2, 2);
  const brassRoughness = loadPBRTexture('/textures/brass_roughness.png', false, 2, 2);

  // 5. Weathered Abyssal / Lunar Basalt 1024x1024 PBR Suite (repeat 3, 3)
  const basaltAlbedo = loadPBRTexture('/textures/basalt_albedo.png', true, 3, 3);
  const basaltNormal = loadPBRTexture('/textures/basalt_normal.png', false, 3, 3);
  const basaltRoughness = loadPBRTexture('/textures/basalt_roughness.png', false, 3, 3);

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

  // 8. Saturn Concentric Ring Map (with Cassini Division)
  const [ringC, ringCtx] = makeCanvas(512, 512);
  const cx = 256;
  const cy = 256;
  ringCtx.clearRect(0, 0, 512, 512);
  for (let r = 108; r <= 252; r += 1) {
    const norm = (r - 108) / (252 - 108);
    const cassini = norm > 0.61 && norm < 0.665;
    const encke = norm > 0.875 && norm < 0.892;
    let alpha = 0;
    if (!cassini && !encke) {
      alpha = 0.28 + 0.52 * Math.sin(norm * Math.PI) * (0.75 + 0.25 * Math.sin(r * 0.45));
      if (norm < 0.14) alpha *= 0.45;
    }
    const warm = 212 + Math.round(Math.sin(r * 0.25) * 20);
    ringCtx.strokeStyle = `rgba(${warm}, ${warm - 18}, ${warm - 52}, ${Math.max(0, alpha).toFixed(3)})`;
    ringCtx.lineWidth = 1.6;
    ringCtx.beginPath();
    ringCtx.arc(cx, cy, r, 0, Math.PI * 2);
    ringCtx.stroke();
  }
  const saturnRingMap = finalizeTex(ringC, true, 1, 1);
  saturnRingMap.wrapS = THREE.ClampToEdgeWrapping;
  saturnRingMap.wrapT = THREE.ClampToEdgeWrapping;

  // 9. Lunar Regolith Albedo & Crater Bump
  const [lunC, lunCtx] = makeCanvas(512, 256);
  const [lunBC, lunBCtx] = makeCanvas(512, 256);
  lunCtx.fillStyle = '#C9C5BC';
  lunCtx.fillRect(0, 0, 512, 256);
  lunBCtx.fillStyle = '#808080';
  lunBCtx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 18; i++) {
    const x = (i * 89 + 40) % 512;
    const y = (i * 53 + 25) % 256;
    const r = 24 + (i % 4) * 18;
    const g = lunCtx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(136, 134, 128, 0.48)');
    g.addColorStop(1, 'rgba(136, 134, 128, 0)');
    lunCtx.fillStyle = g;
    lunCtx.beginPath();
    lunCtx.arc(x, y, r, 0, Math.PI * 2);
    lunCtx.fill();
  }
  for (let i = 0; i < 120; i++) {
    const x = (i * 137 + 19) % 512;
    const y = (i * 79 + 13) % 256;
    const r = 3 + (i % 6) * 3.2;
    lunCtx.strokeStyle = 'rgba(236, 233, 226, 0.55)';
    lunCtx.lineWidth = 1.4;
    lunCtx.beginPath();
    lunCtx.arc(x, y, r, 0, Math.PI * 2);
    lunCtx.stroke();
    lunCtx.fillStyle = 'rgba(145, 142, 136, 0.35)';
    lunCtx.fill();

    lunBCtx.strokeStyle = 'rgba(215, 215, 215, 0.7)';
    lunBCtx.lineWidth = 1.8;
    lunBCtx.beginPath();
    lunBCtx.arc(x, y, r, 0, Math.PI * 2);
    lunBCtx.stroke();
    lunBCtx.fillStyle = 'rgba(55, 55, 55, 0.55)';
    lunBCtx.fill();
  }
  const lunarAlbedo = finalizeTex(lunC, true, 1, 1);
  const lunarBump = finalizeTex(lunBC, false, 1, 1);

  // 10. 5F Curved Earth Albedo
  const [earC, earCtx] = makeCanvas(512, 256);
  const earGrad = earCtx.createLinearGradient(0, 0, 0, 256);
  earGrad.addColorStop(0.0, '#DCE8F2');
  earGrad.addColorStop(0.14, '#183C5E');
  earGrad.addColorStop(0.5, '#1D4D75');
  earGrad.addColorStop(0.86, '#153452');
  earGrad.addColorStop(1.0, '#DCE8F2');
  earCtx.fillStyle = earGrad;
  earCtx.fillRect(0, 0, 512, 256);
  earCtx.fillStyle = 'rgba(130, 145, 122, 0.55)';
  for (let i = 0; i < 16; i++) {
    const x = (i * 71 + 20) % 512;
    const y = 45 + ((i * 37) % 165);
    earCtx.beginPath();
    earCtx.ellipse(x, y, 26 + (i % 4) * 12, 12 + (i % 3) * 8, i * 0.4, 0, Math.PI * 2);
    earCtx.fill();
  }
  for (let i = 0; i < 95; i++) {
    const x = (i * 61) % 512;
    const y = 24 + ((i * 29) % 208);
    earCtx.fillStyle = 'rgba(248, 251, 255, 0.36)';
    earCtx.beginPath();
    earCtx.ellipse(x, y, 28 + (i % 5) * 14, 4 + (i % 3) * 2.5, (i % 4) * 0.15, 0, Math.PI * 2);
    earCtx.fill();
  }
  const earthAlbedo = finalizeTex(earC, true, 1, 1);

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
    oakBump,
    travertineAlbedo,
    travertineNormal,
    travertineRoughness,
    travertineBump,
    plasterAlbedo,
    plasterNormal,
    plasterRoughness,
    brassAlbedo,
    brassNormal,
    brassRoughness,
    basaltAlbedo,
    basaltNormal,
    basaltRoughness,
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
