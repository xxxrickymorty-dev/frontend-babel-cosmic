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

vec3 litToPerceptual(vec3 linearC) {
  vec3 soft = linearC / (1.0 + max(linearC, vec3(0.0)) * 0.25);
  return clamp(pow(max(soft, vec3(0.0)), vec3(1.0 / 2.2)), 0.0, 1.0);
}

vec3 litToLinear(vec3 srgbC) {
  return pow(clamp(srgbC, vec3(0.0), vec3(1.0)), vec3(2.2));
}

float litSobelEdge(vec2 uv) {
  vec2 tx = texelSize * 1.15;
  float tl = litLuma(litToPerceptual(texture2D(inputBuffer, uv + tx * vec2(-1.0,  1.0)).rgb));
  float t  = litLuma(litToPerceptual(texture2D(inputBuffer, uv + tx * vec2( 0.0,  1.0)).rgb));
  float tr = litLuma(litToPerceptual(texture2D(inputBuffer, uv + tx * vec2( 1.0,  1.0)).rgb));
  float l  = litLuma(litToPerceptual(texture2D(inputBuffer, uv + tx * vec2(-1.0,  0.0)).rgb));
  float r  = litLuma(litToPerceptual(texture2D(inputBuffer, uv + tx * vec2( 1.0,  0.0)).rgb));
  float bl = litLuma(litToPerceptual(texture2D(inputBuffer, uv + tx * vec2(-1.0, -1.0)).rgb));
  float b  = litLuma(litToPerceptual(texture2D(inputBuffer, uv + tx * vec2( 0.0, -1.0)).rgb));
  float br = litLuma(litToPerceptual(texture2D(inputBuffer, uv + tx * vec2( 1.0, -1.0)).rgb));
  float gx = -tl - 2.0 * l - bl + tr + 2.0 * r + br;
  float gy = -tl - 2.0 * t - tr + bl + 2.0 * b + br;
  return clamp(sqrt(gx * gx + gy * gy), 0.0, 1.0);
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

vec3 applyLiteraryStyle(vec3 linearIn, vec2 uv, int styleId) {
  // Style 4: Cinematic PBR pure pass-through (zero degradation!)
  if (styleId == 4) {
    return linearIn;
  }

  vec3 srgb = litToPerceptual(linearIn);
  vec2 px = uv * uResolution;
  float lum = litLuma(srgb);

  // Style 0: Ink Blueprint (Tang-Song Shanshui + classical architectural etching)
  if (styleId == 0) {
    float edge = litSobelEdge(uv);
    float outline = smoothstep(0.10, 0.30, edge) * max(0.55, uOutlineStrength);
    float fiber = (litNoise(px * vec2(0.08, 0.35)) - 0.5) * 0.045
                + (litNoise(px * vec2(0.32, 0.07)) - 0.5) * 0.03;
    float grain = fiber * max(0.5, uPaperGrain);
    // Subtle parchment/cyan-wash desaturation preserving architectural depth
    vec3 muted = litAdjustSat(srgb, 0.56);
    vec3 paperTint = mix(vec3(0.09, 0.14, 0.21), vec3(0.95, 0.92, 0.85), smoothstep(0.08, 0.92, lum));
    vec3 washed = mix(muted, paperTint, 0.34) + grain;
    // Crisp dark indigo/sumi-e contours
    vec3 inkCol = vec3(0.07, 0.10, 0.17);
    vec3 outSrgb = mix(washed, inkCol, clamp(outline * 0.78, 0.0, 0.85));
    return litToLinear(outSrgb);
  }

  // Style 1: Ukiyo-e Woodblock (smooth 5-6 band quantization + sumi-e contour + warm washi)
  if (styleId == 1) {
    float edge = litSobelEdge(uv);
    float sumi = smoothstep(0.11, 0.28, edge) * max(0.6, uOutlineStrength);
    // Soft woodblock luminance banding (zero harsh blocky stair-stepping)
    float bands = 5.5;
    float q = floor(lum * bands) / bands;
    float frac = fract(lum * bands);
    float softLum = q + smoothstep(0.32, 0.68, frac) / bands;
    vec3 chroma = lum > 0.005 ? srgb * (softLum / lum) : srgb;
    chroma = litAdjustSat(mix(srgb, chroma, 0.62), 1.18);
    // Warm washi paper lift & subtle vermilion/indigo balance
    float washi = (litNoise(px * vec2(0.22, 0.09)) - 0.5) * 0.038 * max(0.5, uPaperGrain);
    vec3 graded = mix(
      chroma * vec3(0.91, 0.94, 1.04),
      chroma * vec3(1.05, 0.99, 0.89),
      smoothstep(0.25, 0.85, lum)
    ) + washi;
    vec3 outSrgb = mix(graded, vec3(0.08, 0.07, 0.08), clamp(sumi * 0.82, 0.0, 0.88));
    return litToLinear(outSrgb);
  }

  // Style 2: Impressionist Painterly (Kuwahara-lite + simultaneous contrast + linen weave)
  if (styleId == 2) {
    float rad = clamp(uPainterlyRadius > 0.5 ? uPainterlyRadius : 2.6, 1.6, 3.2);
    vec3 painted = litKuwaharaLite(uv, rad);
    float pLum = litLuma(painted);
    // Simultaneous contrast: cool lavender-violet shadows, warm golden-cream highlights
    float warmShift = max(0.5, uWarmShadowShift);
    vec3 shadowLift = painted + vec3(0.035, 0.005, 0.075) * (1.0 - smoothstep(0.08, 0.52, pLum)) * warmShift;
    vec3 highlightLift = shadowLift + vec3(0.075, 0.045, -0.025) * smoothstep(0.48, 0.94, pLum) * warmShift;
    highlightLift = litAdjustSat(highlightLift, 1.18);
    // Subtle diagonal linen canvas weave
    float weave = (sin(px.x * 1.15 + px.y * 0.35) * 0.5 + sin(px.y * 1.15 - px.x * 0.35) * 0.5) * 0.018;
    vec3 outSrgb = clamp(highlightLift + weave * max(0.4, uPaperGrain), 0.0, 1.0);
    return litToLinear(outSrgb);
  }

  // Style 3: Bauhaus Halftone (crisp vibrance + 45 deg Ben-Day print dots in midtones)
  if (styleId == 3) {
    float edge = litSobelEdge(uv);
    vec3 crisp = litAdjustSat(srgb, 1.14);
    // Slight warm terracotta/gold/cobalt editorial harmony
    crisp = mix(crisp, crisp * vec3(1.06, 0.98, 0.92), 0.28);
    // Rotated 45-degree Ben-Day halftone pattern subtly modulating midtones
    float scale = max(4.0, uHalftoneScale > 0.5 ? uHalftoneScale : 5.5);
    vec2 rotPx = vec2(px.x * 0.7071 - px.y * 0.7071, px.x * 0.7071 + px.y * 0.7071) / scale;
    vec2 cell = fract(rotPx) - 0.5;
    float dotDist = length(cell);
    float midMask = smoothstep(0.10, 0.38, lum) * (1.0 - smoothstep(0.68, 0.94, lum));
    float dotRadius = 0.26 * (1.0 - lum);
    float dotMask = smoothstep(dotRadius + 0.05, dotRadius - 0.05, dotDist);
    crisp *= 1.0 - dotMask * midMask * 0.16;
    // Fine drafting ink edge definition
    vec3 outSrgb = mix(crisp, vec3(0.11, 0.11, 0.13), smoothstep(0.22, 0.50, edge) * 0.28);
    return litToLinear(outSrgb);
  }

  // Style 5: Cubist Prism (edge-locked chromatic RGB dispersion + sculptural deep contrast)
  if (styleId == 5) {
    float edge = litSobelEdge(uv);
    float prismAmt = max(0.0022, 0.0042 * max(0.5, uPrismStrength));
    vec2 disp = normalize(uv - vec2(0.5) + vec2(0.0001)) * prismAmt * (0.25 + edge * 2.2);
    float rCh = litToPerceptual(texture2D(inputBuffer, uv + disp).rgb).r;
    float gCh = srgb.g;
    float bCh = litToPerceptual(texture2D(inputBuffer, uv - disp).rgb).b;
    vec3 dispersed = vec3(rCh, gCh, bCh);
    // Subtle geometric S-curve contrast for sculptural deep-space drama
    vec3 contrasted = smoothstep(0.03, 0.97, dispersed);
    vec3 prismTint = mix(contrasted, vec3(rCh, gCh, bCh * 1.06), edge * 0.45);
    vec3 outSrgb = mix(prismTint, vec3(0.92, 0.87, 0.78), smoothstep(0.32, 0.68, edge) * 0.16);
    return litToLinear(outSrgb);
  }

  // Style 6: Pure Sanctuary (luminous alabaster clarity + gentle ethereal highlight lift)
  if (styleId == 6) {
    vec3 alabaster = mix(srgb, vec3(0.99, 0.97, 0.94), smoothstep(0.52, 0.98, lum) * 0.22);
    alabaster = litAdjustSat(alabaster, 0.94);
    alabaster = clamp(alabaster * 1.03 + vec3(0.014, 0.012, 0.008), 0.0, 1.0);
    return litToLinear(alabaster);
  }

  return linearIn;
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  if (uIntensity <= 0.001) {
    outputColor = inputColor;
    return;
  }

  vec3 styled = applyLiteraryStyle(inputColor.rgb, uv, uStyleId);

  if (uWaveActive > 0.5) {
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 diff = (uv - uWaveOrigin) * vec2(aspect, 1.0);
    float dist = length(diff);
    float waveR = uWaveProgress * max(aspect, 1.0) * 1.45;
    float edgeMask = smoothstep(waveR - 0.06, waveR + 0.02, dist);
    vec3 fromCol = applyLiteraryStyle(inputColor.rgb, uv, uWaveFromStyle);
    vec3 toCol = applyLiteraryStyle(inputColor.rgb, uv, uWaveToStyle);
    styled = mix(toCol, fromCol, edgeMask);
    // Subtle luminous champagne-gold portal wavefront rim
    float rim = exp(-pow((dist - waveR) / 0.038, 2.0)) * (1.0 - smoothstep(0.85, 1.0, uWaveProgress));
    styled += vec3(0.96, 0.86, 0.64) * rim * 0.36;
  }

  vec3 finalRgb = mix(inputColor.rgb, styled, clamp(uIntensity, 0.0, 1.0));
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

    useEffect(() => {
      return () => {
        effect.dispose();
      };
    }, [effect]);

    useFrame(({ size }, delta) => {
      const store = useWorldStore.getState();
      const styleEnabled = store.debugSettings.styleEnabled;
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
      (u.get('uOutlineStrength') as THREE.Uniform<number>).value = sp.outlineStrength;
      (u.get('uPainterlyRadius') as THREE.Uniform<number>).value = sp.painterlyRadius;
      (u.get('uSaturation') as THREE.Uniform<number>).value = sp.saturation;
      (u.get('uWarmShadowShift') as THREE.Uniform<number>).value = sp.warmShadowShift;
      (u.get('uPaperGrain') as THREE.Uniform<number>).value = sp.paperGrain;
      (u.get('uHalftoneScale') as THREE.Uniform<number>).value = sp.halftoneScale;
      (u.get('uPrismStrength') as THREE.Uniform<number>).value = sp.prismStrength;
      (u.get('uResolution') as THREE.Uniform<THREE.Vector2>).value.set(
        Math.max(1, size.width),
        Math.max(1, size.height)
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
