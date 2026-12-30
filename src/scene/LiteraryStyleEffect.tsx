import { forwardRef, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { BlendFunction, Effect } from 'postprocessing';
import { ART_STYLE_INDEX, pilgrimTelemetry } from '../world/contracts';
import { useWorldStore } from '../store/useWorldStore';

const LITERARY_STYLE_FRAGMENT = /* glsl */ `
uniform int uStyleId;
uniform float uIntensity;
uniform float uOutlineStrength;
uniform float uPainterlyRadius;
uniform float uSaturation;
uniform float uWarmShadowShift;
uniform float uPaperGrain;
uniform float uHalftoneScale;
uniform float uPrismStrength;
uniform float uWaveActive;
uniform float uWaveProgress;
uniform vec2 uWaveOrigin;
uniform int uWaveFromStyle;
uniform int uWaveToStyle;
uniform vec2 uResolution;

float litLuma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

float litHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float litNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(litHash(i), litHash(i + vec2(1.0, 0.0)), u.x),
    mix(litHash(i + vec2(0.0, 1.0)), litHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

vec3 litSanitize(vec3 c) {
  return vec3(
    (c.r >= 0.0 && c.r < 64.0) ? c.r : 0.0,
    (c.g >= 0.0 && c.g < 64.0) ? c.g : 0.0,
    (c.b >= 0.0 && c.b < 64.0) ? c.b : 0.0
  );
}

vec3 litToPerceptual(vec3 linearC) {
  return sqrt(clamp(litSanitize(linearC), vec3(0.0), vec3(1.0)));
}

vec3 litToLinear(vec3 srgbC) {
  vec3 c = clamp(litSanitize(srgbC), vec3(0.0), vec3(1.0));
  return c * c;
}

float litEdgeLuma(vec2 uv) {
  vec3 c = clamp(litSanitize(texture2D(inputBuffer, uv).rgb), vec3(0.0), vec3(1.0));
  return dot(sqrt(c), vec3(0.2126, 0.7152, 0.0722));
}

// Fast 4-tap cross gradient edge detector (half the bandwidth of 8-tap Sobel, crisp thin contours)
float litEdge4(vec2 uv) {
  vec2 tx = texelSize * 1.15;
  float l = litEdgeLuma(uv + vec2(-tx.x, 0.0));
  float r = litEdgeLuma(uv + vec2( tx.x, 0.0));
  float b = litEdgeLuma(uv + vec2(0.0, -tx.y));
  float t = litEdgeLuma(uv + vec2(0.0,  tx.y));
  float gx = r - l;
  float gy = t - b;
  return clamp(sqrt(gx * gx + gy * gy) * 2.1, 0.0, 1.0);
}

// Fast 4-sector directional Kuwahara-lite (12 samples total) for crisp painterly brushstrokes
vec3 litKuwaharaLite(vec2 uv, float radiusPx) {
  vec2 tx = texelSize * max(1.0, radiusPx);
  vec3 c0 = litToPerceptual(texture2D(inputBuffer, uv + tx * vec2(-0.5, -0.5)).rgb);
  vec3 c1 = litToPerceptual(texture2D(inputBuffer, uv + tx * vec2(-1.0, -0.35)).rgb);
  vec3 c2 = litToPerceptual(texture2D(inputBuffer, uv + tx * vec2(-0.35, -1.0)).rgb);
  vec3 m0 = (c0 + c1 + c2) * 0.3333;
  float v0 = dot(abs(c0 - m0) + abs(c1 - m0) + abs(c2 - m0), vec3(1.0));

  vec3 c3 = litToPerceptual(texture2D(inputBuffer, uv + tx * vec2( 0.5, -0.5)).rgb);
  vec3 c4 = litToPerceptual(texture2D(inputBuffer, uv + tx * vec2( 1.0, -0.35)).rgb);
  vec3 c5 = litToPerceptual(texture2D(inputBuffer, uv + tx * vec2( 0.35, -1.0)).rgb);
  vec3 m1 = (c3 + c4 + c5) * 0.3333;
  float v1 = dot(abs(c3 - m1) + abs(c4 - m1) + abs(c5 - m1), vec3(1.0));

  vec3 c6 = litToPerceptual(texture2D(inputBuffer, uv + tx * vec2(-0.5,  0.5)).rgb);
  vec3 c7 = litToPerceptual(texture2D(inputBuffer, uv + tx * vec2(-1.0,  0.35)).rgb);
  vec3 c8 = litToPerceptual(texture2D(inputBuffer, uv + tx * vec2(-0.35,  1.0)).rgb);
  vec3 m2 = (c6 + c7 + c8) * 0.3333;
  float v2 = dot(abs(c6 - m2) + abs(c7 - m2) + abs(c8 - m2), vec3(1.0));

  vec3 c9  = litToPerceptual(texture2D(inputBuffer, uv + tx * vec2( 0.5,  0.5)).rgb);
  vec3 c10 = litToPerceptual(texture2D(inputBuffer, uv + tx * vec2( 1.0,  0.35)).rgb);
  vec3 c11 = litToPerceptual(texture2D(inputBuffer, uv + tx * vec2( 0.35,  1.0)).rgb);
  vec3 m3 = (c9 + c10 + c11) * 0.3333;
  float v3 = dot(abs(c9 - m3) + abs(c10 - m3) + abs(c11 - m3), vec3(1.0));

  vec3 best = m0;
  float minV = v0;
  if (v1 < minV) { minV = v1; best = m1; }
  if (v2 < minV) { minV = v2; best = m2; }
  if (v3 < minV) { best = m3; }
  return best;
}

vec3 litAdjustSat(vec3 c, float sat) {
  float l = litLuma(c);
  return mix(vec3(l), c, sat);
}

vec3 litSoftClamp(vec3 c) {
  // Guard against any stray NaN/Inf pixel poisoning Kuwahara or Bloom black
  vec3 pos = litSanitize(c);
  // Tame extreme specular sparks while keeping emissives (lantern, portal, stars) above Bloom threshold (1.35)
  vec3 excess = max(pos - vec3(1.58), vec3(0.0));
  return min(pos, vec3(1.58)) + excess / (1.0 + excess * 2.2);
}

vec3 applyLiteraryStyle(vec3 linearIn, vec2 uv, int styleId) {
  vec3 safeIn = litSoftClamp(linearIn);

  // Style 4: Cinematic PBR — ultra-lean linear dynamic contrast protecting stars & HDR emissives
  if (styleId == 4) {
    float linLum = litLuma(safeIn);
    float starProtect = smoothstep(0.18, 0.72, linLum);
    vec3 contrast = litAdjustSat(safeIn, clamp(uSaturation, 0.7, 1.25));
    // Gentle cool-velvet shadow toe strictly on low dark tones, never muddying stars
    float shadowMask = (1.0 - smoothstep(0.02, 0.16, linLum)) * (1.0 - starProtect);
    vec3 toe = contrast * mix(vec3(1.0), vec3(0.91, 0.94, 1.01), shadowMask);
    return mix(toe, safeIn, starProtect * 0.85);
  }

  // Preserve HDR emissive excess above 1.0 through the [0..1] perceptual artistic stylization
  vec3 hdrExcess = max(safeIn - vec3(1.0), vec3(0.0));
  vec3 srgb = litToPerceptual(safeIn);
  vec2 px = uv * uResolution;
  float lum = litLuma(srgb);

  // Style 0: Ink Blueprint (crisp selective ink contours + gentle isotropic parchment tooth, zero diagonal banding)
  if (styleId == 0) {
    float effOutline = clamp(uOutlineStrength, 0.0, 2.0);
    float outline = effOutline > 0.005 ? smoothstep(0.18, 0.42, litEdge4(uv)) * effOutline : 0.0;
    float grain = 0.0;
    if (uPaperGrain > 0.005) {
      float tooth = (litNoise(px * 0.21) - 0.5) * 0.018
                  + (litNoise(px * 0.49 + vec2(13.7, 7.3)) - 0.5) * 0.012;
      grain = tooth * max(0.0, uPaperGrain);
    }
    vec3 muted = litAdjustSat(srgb, clamp(0.76 * uSaturation, 0.4, 1.3));
    vec3 paperTint = mix(vec3(0.065, 0.12, 0.20), vec3(0.968, 0.942, 0.888), smoothstep(0.08, 0.92, lum));
    vec3 washed = mix(muted, paperTint, 0.18) + grain;
    vec3 inkCol = vec3(0.075, 0.108, 0.172);
    vec3 outSrgb = mix(washed, inkCol, clamp(outline * 0.40, 0.0, 0.52));
    return litToLinear(outSrgb) + hdrExcess * 0.88;
  }

  // Style 1: Ukiyo-e Woodblock (soft woodblock color stepping + warm washi fiber + restrained sumi edge)
  if (styleId == 1) {
    float sumi = uOutlineStrength > 0.005
      ? smoothstep(0.16, 0.40, litEdge4(uv)) * clamp(uOutlineStrength * 0.68, 0.0, 1.25)
      : 0.0;
    float bands = 6.0;
    float q = floor(lum * bands) / bands;
    float frac = fract(lum * bands);
    float softLum = q + smoothstep(0.28, 0.72, frac) / bands;
    vec3 chroma = lum > 0.005 ? srgb * (softLum / lum) : srgb;
    chroma = litAdjustSat(mix(srgb, chroma, 0.58), clamp(1.16 * uSaturation, 0.5, 1.5));
    float washi = 0.0;
    if (uPaperGrain > 0.005) {
      float washiLong = (litNoise(px * vec2(0.09, 0.26) + vec2(3.1, 1.7)) - 0.5) * 0.014;
      float washiFine = (litNoise(px * 0.37 + vec2(9.4, 5.2)) - 0.5) * 0.010;
      washi = (washiLong + washiFine) * max(0.0, uPaperGrain);
    }
    vec3 graded = mix(
      chroma * vec3(0.87, 0.92, 1.07),
      chroma * vec3(1.06, 1.00, 0.88),
      smoothstep(0.24, 0.84, lum)
    ) + vec3(washi * 1.08, washi * 1.02, washi * 0.84);
    vec3 outSrgb = mix(graded, vec3(0.10, 0.098, 0.125), clamp(sumi * 0.38, 0.0, 0.46));
    return litToLinear(outSrgb) + hdrExcess * 0.84;
  }

  // Style 2: Impressionist Painterly (crisp Kuwahara-lite + warm sunlit highlights vs cool violet-blue shadows + canvas grain)
  if (styleId == 2) {
    float effRad = max(0.0, uPainterlyRadius);
    vec3 painted = srgb;
    if (effRad > 0.05) {
      float rad = clamp(effRad * 0.82, 0.6, 3.2);
      vec3 kuw = litKuwaharaLite(uv, rad);
      painted = mix(srgb, kuw, clamp(0.70 * smoothstep(0.05, 0.85, effRad), 0.0, 0.78));
    }
    float pLum = litLuma(painted);
    float warmShift = max(0.0, uWarmShadowShift);
    vec3 shadowLift = mix(
      painted,
      painted * vec3(0.82, 0.85, 1.15) + vec3(0.018, 0.004, 0.042),
      (1.0 - smoothstep(0.12, 0.52, pLum)) * clamp(warmShift * 0.72, 0.0, 0.85)
    );
    vec3 highlightLift = shadowLift + vec3(0.054, 0.032, -0.022) * smoothstep(0.54, 0.94, pLum) * clamp(warmShift, 0.0, 1.1);
    highlightLift = litAdjustSat(highlightLift, clamp(1.18 * uSaturation, 0.5, 1.55));
    float weave = 0.0;
    if (uPaperGrain > 0.005) {
      weave = ((litNoise(vec2(px.x * 0.68, px.y * 0.22)) - 0.5)
             + (litNoise(vec2(px.x * 0.22, px.y * 0.68)) - 0.5)) * 0.010 * max(0.0, uPaperGrain);
    }
    vec3 outSrgb = highlightLift + weave;
    return litToLinear(outSrgb) + hdrExcess * 0.92;
  }

  // Style 3: Bauhaus Halftone (crisp architectural contrast + refined shadow-band 45 deg micro-halftone screen)
  if (styleId == 3) {
    float edge = uOutlineStrength > 0.005 ? litEdge4(uv) : 0.0;
    vec3 satCol = litAdjustSat(srgb, clamp(1.14 * uSaturation, 0.5, 1.45));
    vec3 sCurve = satCol * satCol * (3.0 - 2.0 * satCol);
    vec3 crisp = mix(satCol, sCurve, 0.30);
    crisp = mix(crisp, crisp * vec3(1.03, 0.995, 0.96), 0.08);
    // Gate micro-halftone strictly to neutral mid-low architectural shadows:
    // keeps pilgrim's red cloak, warm headlight beam, and dark sky clean & stipple-free.
    float shadowBand = smoothstep(0.20, 0.32, lum) * (1.0 - smoothstep(0.46, 0.62, lum));
    float warmProtect = 1.0 - smoothstep(0.10, 0.24, srgb.r - srgb.g);
    float coolSkyProtect = 1.0 - smoothstep(0.04, 0.14, srgb.b - srgb.r) * (1.0 - smoothstep(0.18, 0.42, lum));
    float htMask = shadowBand * warmProtect * coolSkyProtect;
    if (htMask > 0.004 && uHalftoneScale > 0.05) {
      float scale = clamp(uHalftoneScale * 4.2, 2.6, 10.0);
      vec2 rotPx = vec2(px.x * 0.7071 - px.y * 0.7071, px.x * 0.7071 + px.y * 0.7071) / scale;
      vec2 cell = fract(rotPx) - 0.5;
      float dotDist = length(cell);
      float dotRadius = mix(0.24, 0.12, smoothstep(0.20, 0.58, lum));
      float dotMask = smoothstep(dotRadius + 0.06, dotRadius - 0.06, dotDist);
      crisp *= 1.0 - dotMask * htMask * 0.055;
    }
    float inkEdge = smoothstep(0.20, 0.45, edge) * clamp(uOutlineStrength * 0.9, 0.0, 0.50);
    vec3 outSrgb = mix(crisp, vec3(0.09, 0.095, 0.115), inkEdge);
    return litToLinear(outSrgb) + hdrExcess * 0.92;
  }

  // Style 5: Cubist Prism (subtle edge-gated crystalline RGB shift & edge-bound faceted cool/warm split)
  if (styleId == 5) {
    float edge = litEdge4(uv);
    float edgeGate = smoothstep(0.08, 0.34, edge);
    vec3 dispersed = srgb;
    if (edgeGate > 0.005 && uPrismStrength > 0.005) {
      float prismAmt = 0.0017 * clamp(uPrismStrength, 0.0, 2.0);
      vec2 disp = normalize(uv - vec2(0.5) + vec2(0.0001)) * prismAmt * (edgeGate * 1.45);
      float rCh = litToPerceptual(litSoftClamp(texture2D(inputBuffer, uv + disp).rgb)).r;
      float bCh = litToPerceptual(litSoftClamp(texture2D(inputBuffer, uv - disp).rgb)).b;
      dispersed = vec3(rCh, srgb.g, bCh);
    }
    // Faceted cool/warm split strictly bound to architectural edges (zero stripes across smooth fog/sky!)
    float midMask = smoothstep(0.08, 0.26, lum) * (1.0 - smoothstep(0.68, 0.92, lum));
    float facetWave = sin((uv.x * 1.65 - uv.y * 1.25) * 14.0) * 0.5 + 0.5;
    vec3 facetTint = mix(vec3(-0.020, 0.004, 0.028), vec3(0.030, 0.015, -0.016), smoothstep(0.15, 0.85, facetWave));
    vec3 faceted = clamp(dispersed + facetTint * edgeGate * midMask, 0.0, 1.0);
    vec3 contrasted = litAdjustSat(smoothstep(0.015, 0.985, faceted), clamp(uSaturation, 0.6, 1.3));
    vec3 outSrgb = mix(contrasted, vec3(0.95, 0.91, 0.83), smoothstep(0.30, 0.62, edge) * 0.16);
    return litToLinear(outSrgb) + hdrExcess * 0.92;
  }

  // Style 6: Pure Sanctuary (sculptural museum depth preserving recessed coffer shadows & sunlit golden warmth)
  if (styleId == 6) {
    float hiRoll = smoothstep(0.78, 1.0, lum);
    vec3 sCurve = srgb * srgb * (3.0 - 2.0 * srgb);
    vec3 sculpted = mix(srgb, sCurve, 0.24);
    // Cool subtle shadow bias for deep dome coffers & plinth bases vs warm sunlit travertine pools
    float shadowMask = 1.0 - smoothstep(0.18, 0.56, lum);
    sculpted *= mix(vec3(1.0), vec3(0.92, 0.94, 0.99), shadowMask * 0.45);
    sculpted = mix(sculpted, sculpted * vec3(1.03, 0.995, 0.94), smoothstep(0.55, 0.92, lum) * 0.55);
    sculpted = mix(sculpted, vec3(0.985, 0.962, 0.918), hiRoll * 0.10);
    sculpted = litAdjustSat(sculpted, clamp(uSaturation, 0.78, 1.2));
    return litToLinear(sculpted) + hdrExcess * 0.76;
  }

  return safeIn;
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 safeBase = litSoftClamp(inputColor.rgb);
  if (uIntensity <= 0.001) {
    outputColor = vec4(safeBase, inputColor.a);
    return;
  }

  vec3 styled;
  if (uWaveActive > 0.5) {
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 diff = (uv - uWaveOrigin) * vec2(aspect, 1.0);
    float dist = length(diff);
    float waveR = uWaveProgress * max(aspect, 1.0) * 1.45;
    float edgeMask = smoothstep(waveR - 0.18, waveR + 0.12, dist);
    vec3 fromCol = applyLiteraryStyle(inputColor.rgb, uv, uWaveFromStyle);
    vec3 toCol = applyLiteraryStyle(inputColor.rgb, uv, uWaveToStyle);
    styled = mix(toCol, fromCol, edgeMask);
    // Whisper-subtle warm gold atmospheric veil instead of a harsh white donut
    float rim = exp(-pow((dist - waveR) / 0.065, 2.0)) * (1.0 - smoothstep(0.75, 1.0, uWaveProgress));
    styled += vec3(0.95, 0.85, 0.62) * rim * 0.075;
  } else {
    styled = applyLiteraryStyle(inputColor.rgb, uv, uStyleId);
  }

  vec3 finalRgb = mix(safeBase, styled, clamp(uIntensity, 0.0, 1.0));
  outputColor = vec4(finalRgb, inputColor.a);
}
`;

export class LiteraryStyleEffectImpl extends Effect {
  constructor() {
    super('LiteraryStyleEffect', LITERARY_STYLE_FRAGMENT, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, THREE.Uniform<unknown>>([
        ['uStyleId', new THREE.Uniform(0)],
        ['uIntensity', new THREE.Uniform(1.0)],
        ['uOutlineStrength', new THREE.Uniform(0.8)],
        ['uPainterlyRadius', new THREE.Uniform(2.6)],
        ['uSaturation', new THREE.Uniform(1.0)],
        ['uWarmShadowShift', new THREE.Uniform(0.8)],
        ['uPaperGrain', new THREE.Uniform(0.7)],
        ['uHalftoneScale', new THREE.Uniform(5.5)],
        ['uPrismStrength', new THREE.Uniform(0.8)],
        ['uWaveActive', new THREE.Uniform(0.0)],
        ['uWaveProgress', new THREE.Uniform(1.0)],
        ['uWaveOrigin', new THREE.Uniform(new THREE.Vector2(0.5, 0.5))],
        ['uWaveFromStyle', new THREE.Uniform(0)],
        ['uWaveToStyle', new THREE.Uniform(0)],
        ['uResolution', new THREE.Uniform(new THREE.Vector2(1440, 900))],
      ]),
    });
  }
}

export const LiteraryStyleEffect = forwardRef<LiteraryStyleEffectImpl>(
  (_, ref) => {
    const effect = useMemo(() => new LiteraryStyleEffectImpl(), []);
    const bufSize = useMemo(() => new THREE.Vector2(1440, 900), []);

    useEffect(() => {
      return () => {
        LiteraryStyleEffectImpl.prototype.dispose.call(effect);
      };
    }, [effect]);

    useFrame(({ gl }, delta) => {
      const store = useWorldStore.getState();
      const d = store.debugSettings;
      const styleEnabled = d.styleEnabled;
      const floor = store.worldPack.floors[pilgrimTelemetry.currentFloorIndex] ?? store.worldPack.floors[0];
      const activeStyleId =
        store.artStyleOverride === 'auto' ? floor.artStyle : store.artStyleOverride;
      const styleIdx = ART_STYLE_INDEX[activeStyleId];
      const sp = floor.styleParams;

      const isOverride = store.artStyleOverride !== 'auto';
      const baseIntensity = isOverride ? 1.0 : sp.intensity;
      const u = effect.uniforms;
      (u.get('uStyleId') as THREE.Uniform<number>).value = styleIdx;
      (u.get('uIntensity') as THREE.Uniform<number>).value = styleEnabled
        ? store.styleIntensity * baseIntensity
        : 0.0;
      (u.get('uOutlineStrength') as THREE.Uniform<number>).value =
        sp.outlineStrength * d.outlineStrengthMul;
      (u.get('uPainterlyRadius') as THREE.Uniform<number>).value =
        sp.painterlyRadius * d.painterlyRadiusMul;
      (u.get('uSaturation') as THREE.Uniform<number>).value = sp.saturation;
      (u.get('uWarmShadowShift') as THREE.Uniform<number>).value = sp.warmShadowShift;
      (u.get('uPaperGrain') as THREE.Uniform<number>).value = sp.paperGrain * d.paperGrainMul;
      (u.get('uHalftoneScale') as THREE.Uniform<number>).value =
        sp.halftoneScale * d.halftoneScaleMul;
      (u.get('uPrismStrength') as THREE.Uniform<number>).value =
        sp.prismStrength * d.prismStrengthMul;
      gl.getDrawingBufferSize(bufSize);
      (u.get('uResolution') as THREE.Uniform<THREE.Vector2>).value.set(
        Math.max(1, bufSize.x),
        Math.max(1, bufSize.y)
      );

      // Advance active radial portal wave when crossing ThresholdArches
      if (pilgrimTelemetry.waveActive) {
        pilgrimTelemetry.waveProgress += Math.min(delta, 0.05) * 0.92;
        if (pilgrimTelemetry.waveProgress >= 1.0) {
          pilgrimTelemetry.waveProgress = 1.0;
          pilgrimTelemetry.waveActive = false;
        }
      }
      (u.get('uWaveActive') as THREE.Uniform<number>).value = pilgrimTelemetry.waveActive ? 1.0 : 0.0;
      (u.get('uWaveProgress') as THREE.Uniform<number>).value = pilgrimTelemetry.waveProgress;
      (u.get('uWaveOrigin') as THREE.Uniform<THREE.Vector2>).value.set(
        pilgrimTelemetry.waveOriginScreen[0],
        pilgrimTelemetry.waveOriginScreen[1]
      );
      (u.get('uWaveFromStyle') as THREE.Uniform<number>).value = pilgrimTelemetry.waveFromStyle;
      (u.get('uWaveToStyle') as THREE.Uniform<number>).value = pilgrimTelemetry.waveToStyle;
    });

    return <primitive ref={ref} object={effect} dispose={null} />;
  }
);

LiteraryStyleEffect.displayName = 'LiteraryStyleEffect';
