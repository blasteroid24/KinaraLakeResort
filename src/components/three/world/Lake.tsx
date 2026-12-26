"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  Color,
  DataTexture,
  Frustum,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  NoColorSpace,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  RGBAFormat,
  ShaderMaterial,
  Sphere,
  UniformsLib,
  UniformsUtils,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} from "three";
import { atmo } from "@/lib/atmosphere";
import { LAKE } from "@/lib/terrain";
import { glslNoise } from "@/shaders/noise";
import { fetchPacked, trackPending } from "@/lib/assets";
import { loadTexture } from "@/lib/textures";
import { useExperience } from "@/store/experience";
import { sunDirection } from "./sun";

export const MAX_RINGS = 6;
/** Ring ripples written by the boat: xy = position, z = start time, w = strength. */
export const ripples = Array.from({ length: MAX_RINGS }, () => new Vector4(0, 0, -100, 0));
let ringCursor = 0;
export function addRipple(x: number, z: number, t: number, strength = 1) {
  ripples[ringCursor].set(x, z, t, strength);
  ringCursor = (ringCursor + 1) % MAX_RINGS;
}

/** Shared mutable boat kinematics for the Kelvin wake shader (updated allocation-free by Boat.tsx). */
export const boatWake = {
  pos: new Vector2(-18, 22),
  dir: new Vector2(1, 0),
  speed: 0,
};

const LAKE_W = LAKE.rx * 2.3 + 40;
const LAKE_D = LAKE.rz * 2.3 + 40;
const LAKE_MIN_X = -LAKE_W * 0.5;
const LAKE_MIN_Z = -LAKE_D * 0.5;
const DEPTH_RES = 256;
const MAX_DEPTH_M = 10;

// Pre-allocated scratch math for the planar reflection pass (zero per-frame allocations)
const _camPos = new Vector3();
const _target = new Vector3();
const _lookAt = new Vector3();
const _rotMat = new Matrix4();
const _projScreen = new Matrix4();
const _frustum = new Frustum();
const _lakeBoundsSphere = new Sphere(new Vector3(0, 0, 0), Math.hypot(LAKE.rx * 1.15, LAKE.rz * 1.15) + 12);
const _normal = new Vector3(0, 1, 0);
const _clipPlane = new Plane();
const _clipVec = new Vector4();
const _q = new Vector4();
const _biasMatrix = new Matrix4().set(
  0.5, 0.0, 0.0, 0.5,
  0.0, 0.5, 0.0, 0.5,
  0.0, 0.0, 0.5, 0.5,
  0.0, 0.0, 0.0, 1.0,
);
const _textureMatrix = new Matrix4();
const _mirrorCam = new PerspectiveCamera();

const vertex = /* glsl */ `
uniform mat4 uTextureMatrix;
varying vec3 vWorld;
varying vec4 vReflectUv;
#include <fog_pars_vertex>
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vReflectUv = uTextureMatrix * wp;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const fragment = /* glsl */ `
uniform float uTime;
uniform float uRain;
uniform float uFlat;
uniform float uGlow;
uniform float uUseReflect;
uniform vec3 uShallow;
uniform vec3 uDeep;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uSunColor;
uniform float uSunIntensity;
uniform vec3 uSunDir;
uniform vec2 uLake;
uniform vec4 uLakeBounds;
uniform vec2 uBoatPos;
uniform vec2 uBoatDir;
uniform float uBoatSpeed;
uniform vec4 uRings[${MAX_RINGS}];
uniform sampler2D uNormalA;
uniform sampler2D uNormalB;
uniform sampler2D uDepthMap;
uniform sampler2D uReflection;

varying vec3 vWorld;
varying vec4 vReflectUv;
#include <fog_pars_fragment>
${glslNoise}

float band(float freq, float px) { return 1.0 - smoothstep(0.22, 0.85, freq * px); }

vec2 unpackNormalXY(vec3 tex, float strength) {
  return (tex.xy * 2.0 - 1.0) * strength;
}

vec2 sampleLakeSlope(vec2 p, float t, float px, float calm) {
  // Dual-scale crossed spectral normal maps for glassy alpine swells + crisp capillary shimmer
  vec2 uvA1 = p * 0.0175 + vec2(t * 0.011, -t * 0.0065);
  vec2 uvA2 = p * 0.0295 + vec2(-t * 0.0085, t * 0.0105) + vec2(0.37, 0.19);
  vec2 uvB1 = p * 0.068 + vec2(t * 0.019, t * 0.012);
  vec2 uvB2 = p * 0.125 + vec2(-t * 0.016, -t * 0.021) + vec2(0.61, 0.43);

  float attenA = band(0.18, px);
  float attenB = band(0.85, px);
  float attenMicro = band(2.2, px);

  vec2 s = vec2(0.0);
  s += unpackNormalXY(texture2D(uNormalA, uvA1).rgb, 0.42 * attenA);
  s += unpackNormalXY(texture2D(uNormalA, uvA2).rgb, 0.30 * attenA);
  s += unpackNormalXY(texture2D(uNormalB, uvB1).rgb, 0.24 * attenB);
  s += unpackNormalXY(texture2D(uNormalB, uvB2).rgb, 0.16 * attenMicro);

  // Broad wind-gust patches so glassy mirror pools alternate with rippled lanes
  float gust = 0.58 + 0.55 * vnoise(p * 0.014 + vec2(t * 0.025, -t * 0.018));
  return s * gust * calm;
}

vec2 rainRipples(vec2 p, float t) {
  vec2 g = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    vec2 cp = p * (1.7 + float(k) * 0.95) + float(k) * 7.3;
    vec2 cell = floor(cp);
    vec2 f = fract(cp) - 0.5;
    float r = hash12(cell);
    vec2 o = vec2(hash12(cell + 1.7), hash12(cell + 9.1)) - 0.5;
    float ph = fract(t * (0.95 + r * 0.6) + r);
    vec2 dv = f - o * 0.6;
    float d = length(dv);
    float ring = sin((d - ph * 0.5) * 42.0) * smoothstep(0.5, 0.0, d) * (1.0 - ph) * smoothstep(0.0, 0.05, ph);
    g += normalize(dv + 1e-4) * ring * 0.42;
  }
  return g;
}

// V-shaped Kelvin wake + gentle stern foam ribbon trailing behind the moving rowing boat
vec3 kelvinWake(vec2 p, float t) {
  vec2 rel = p - uBoatPos;
  vec2 fwd = normalize(uBoatDir + vec2(1e-4, 0.0));
  vec2 side = vec2(-fwd.y, fwd.x);
  // Distance behind the stern (positive behind boat)
  float along = -dot(rel, fwd);
  float across = dot(rel, side);
  if (along < -2.4 || along > 26.0 || abs(across) > 12.0) return vec3(0.0);

  // Subtle curved hull offset
  float stern = max(along - 1.4, 0.0);
  float spread = 0.62 + stern * 0.36; // ~20° Kelvin half-angle
  float dArm = abs(abs(across) - spread);
  float armEnv = exp(-dArm * dArm * 2.1) * smoothstep(0.0, 0.9, stern) * exp(-stern * 0.13);
  float wavePhase = (abs(across) - spread) * 5.2 - t * 2.4;
  float armWave = sin(wavePhase) * armEnv;

  // Normal perturbation tilted across the V-arms
  float sideSign = across >= 0.0 ? 1.0 : -1.0;
  vec2 wakeSlope = side * (cos(wavePhase) * armEnv * 0.22 * sideSign);

  // Soft bubbly stern trail directly behind the boat
  float centerFoam = exp(-across * across * 2.8) * smoothstep(0.0, 0.6, stern) * exp(-stern * 0.21);
  float armFoam = exp(-dArm * dArm * 5.2) * smoothstep(0.0, 0.5, stern) * exp(-stern * 0.18);
  float breakNoise = 0.5 + 0.5 * vnoise(vec2(along * 0.9 - t * 0.35, across * 1.4));
  float foam = (centerFoam * 0.45 + armFoam * 0.55) * breakNoise * uBoatSpeed;

  return vec3(wakeSlope * uBoatSpeed, clamp(foam, 0.0, 0.85));
}

// Shallow underwater caustic filaments projected across the submerged pebble bed
float caustics(vec2 p, float t) {
  vec2 uv1 = p * 0.14 + vec2(t * 0.032, -t * 0.021);
  vec2 uv2 = p * 0.175 + vec2(-t * 0.026, t * 0.029) + vec2(0.41, 0.73);
  vec3 n1 = texture2D(uNormalB, uv1).rgb * 2.0 - 1.0;
  vec3 n2 = texture2D(uNormalB, uv2).rgb * 2.0 - 1.0;
  float ridge = 1.0 - abs(n1.x + n2.y);
  return pow(clamp(ridge, 0.0, 1.0), 6.0);
}

void main() {
  vec2 p = vWorld.xz;
  // Exact water depth from the pre-baked terrainHeight map
  vec2 hUv = clamp((p - uLakeBounds.xy) / uLakeBounds.zw, 0.0, 1.0);
  vec2 dSample = texture2D(uDepthMap, hUv).rg;
  float depth = dSample.r * ${MAX_DEPTH_M.toFixed(1)};
  // Signed shoreline coordinate: 0.5 = waterline y=0, < 0.5 underwater, > 0.5 dry shore
  float shore = dSample.g;
  if (shore > 0.515) discard;

  float px = length(fwidth(p));
  // Dampen ripples very slightly in the lee of the shore for mirror-like cove edges
  float calm = 0.55 + 0.45 * smoothstep(0.0, 2.2, depth);

  vec2 slope = vec2(0.0);
  float wakeFoam = 0.0;
  if (uFlat < 0.5) {
    slope += sampleLakeSlope(p, uTime, px, calm);
    slope += rainRipples(p, uTime) * uRain * band(5.5, px);
    for (int i = 0; i < ${MAX_RINGS}; i++) {
      vec4 r = uRings[i];
      float age = uTime - r.z;
      if (age < 0.0 || age > 9.0) continue;
      vec2 dv = p - r.xy;
      float d = length(dv);
      float rad = age * 2.4;
      float w = exp(-abs(d - rad) * 1.25) * exp(-age * 0.45) * r.w;
      slope += normalize(dv + 1e-4) * sin((d - rad) * 5.2) * w * 0.28;
    }
    vec3 wake = kelvinWake(p, uTime);
    slope += wake.xy;
    wakeFoam = wake.z;
  } else {
    slope += vec2(sin(p.x * 0.35 + uTime * 0.8), cos(p.y * 0.42 + uTime * 0.65)) * 0.025;
  }

  vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
  vec3 V = normalize(cameraPosition - vWorld);
  float ndv = max(dot(N, V), 0.0);
  // Water IOR 1.333 -> F0 ≈ 0.02
  float fres = 0.02 + 0.98 * pow(1.0 - ndv, 4.6);

  vec3 R = reflect(-V, N);
  vec3 skyGrad = mix(uSkyHorizon, uSkyTop, pow(clamp(R.y, 0.0, 1.0), 0.52));

  // Real planar reflection of mountains, pines, sky, clouds, and dusk-lit villas
  vec3 reflected = skyGrad;
  if (uUseReflect > 0.5 && vReflectUv.w > 0.001) {
    vec2 projUv = vReflectUv.xy / vReflectUv.w;
    // Scale distortion down gently near shore and screen margins so edges never tear
    float edgeMask = smoothstep(0.0, 0.06, projUv.x) * smoothstep(1.0, 0.94, projUv.x)
                   * smoothstep(0.0, 0.06, projUv.y) * smoothstep(1.0, 0.94, projUv.y);
    float distScale = 1.0 / (1.0 + distance(cameraPosition, vWorld) * 0.012);
    float distortAmt = (0.042 * smoothstep(0.0, 0.9, depth) + 0.01) * distScale * mix(0.35, 1.0, edgeMask);
    vec2 rUv = clamp(projUv + slope * distortAmt, vec2(0.002), vec2(0.998));
    vec3 planar = texture2D(uReflection, rUv).rgb;
    // Softly blend edge margins into the analytical sky gradient to hide viewport clip bounds
    reflected = mix(skyGrad, planar, clamp(edgeMask * 1.15, 0.0, 1.0));
  }

  // Beer-Lambert optical absorption across actual basin depth
  vec3 absorb = exp(-vec3(0.58, 0.24, 0.20) * depth * 0.55);
  float deepT = 1.0 - smoothstep(0.2, 5.2, depth);
  vec3 waterBody = mix(uDeep, uShallow, deepT);
  // Subtle subsurface sunlight scatter through wave crests facing the sun
  float sss = pow(max(dot(V, -uSunDir + N * 0.45), 0.0), 3.0) * 0.25 + max(dot(N, uSunDir), 0.0) * 0.24;
  waterBody *= 0.78 + sss * min(uSunIntensity, 1.4);
  // Tint shallow body toward brighter translucent turquoise-emerald as depth approaches 0
  waterBody = mix(waterBody, waterBody * (0.8 + 0.35 * absorb), 0.45);

  // Shallow pebble-bed caustics when sunlight is up
  float sunVis = smoothstep(0.04, 0.25, uSunDir.y) * min(uSunIntensity, 1.6);
  float caust = caustics(p, uTime) * smoothstep(0.05, 0.45, depth) * smoothstep(3.6, 0.65, depth) * sunVis;
  waterBody += uSunColor * caust * 0.22;

  // Mix absorbed water body with planar reflection via Fresnel
  vec3 col = mix(waterBody, reflected, clamp(fres * 0.94 + 0.04, 0.0, 0.96));

  // Sharp sunlit GGX-inspired glint + soft forward sun path across ripples
  float rds = max(dot(R, uSunDir), 0.0);
  float specTight = pow(rds, 480.0) * 6.5;
  float specMid = pow(rds, 54.0) * 0.42;
  float specBroad = pow(rds, 10.0) * 0.05;
  col += uSunColor * (specTight + specMid + specBroad) * min(uSunIntensity, 2.0);

  // Warm lantern pool shimmering on the water below the villas after dusk
  float pool = exp(-pow(length((p - vec2(-6.0, 48.0)) / vec2(34.0, 15.0)), 2.0)) * uGlow;
  float flicker = 0.72 + 0.28 * vnoise(p * vec2(0.24, 1.1) + vec2(0.0, uTime * 0.65) + slope * 1.4);
  col += vec3(1.0, 0.62, 0.26) * pool * flicker * 0.24;

  // Delicate shoreline lapping foam following the exact terrain contour
  float shoreBand = 1.0 - smoothstep(0.0, 0.72, depth);
  float lapWave = sin(uTime * 1.05 - depth * 9.5 + vnoise(p * 0.28 + uTime * 0.12) * 3.8);
  float foamNoise = smoothstep(0.28, 0.78, vnoise(p * 0.85 - vec2(uTime * 0.18, -uTime * 0.11)));
  float shoreFoam = shoreBand * smoothstep(0.22, 0.92, lapWave * 0.5 + 0.5) * (0.35 + 0.65 * foamNoise) * 0.28;
  // Thin wet meniscus right where water kisses pebbles
  float meniscus = smoothstep(0.22, 0.02, depth) * smoothstep(0.515, 0.495, shore) * 0.16;
  vec3 foamColor = mix(uSkyHorizon, vec3(0.95, 0.98, 1.0), 0.55) * (0.45 + 0.55 * min(uSunIntensity, 1.0) + 0.2 * uGlow);
  col = mix(col, foamColor, clamp(shoreFoam + meniscus + wakeFoam * 0.52, 0.0, 0.72));

  // Real shoreline alpha reveal: wet Poly Haven pebbles & boulder bases show through crystal shallows
  float alpha = smoothstep(0.0, 0.36, depth) * (1.0 - smoothstep(0.496, 0.512, shore));
  // Foam and grazing reflections remain slightly more opaque right at the edge
  alpha = clamp(max(alpha, shoreFoam * 0.65 + fres * 0.18 * smoothstep(0.498, 0.48, shore)), 0.0, 1.0);

  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/** Empty placeholder RGBA texture populated asynchronously from pre-baked /data/lake_depth.bin. */
function makeEmptyDepthTexture(): DataTexture {
  const data = new Uint8Array(DEPTH_RES * DEPTH_RES * 4);
  const tex = new DataTexture(data, DEPTH_RES, DEPTH_RES, RGBAFormat, UnsignedByteType);
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}

export function Lake() {
  const tier = useExperience((s) => s.tier);
  const { gl, size } = useThree();
  const meshRef = useRef<Mesh>(null);

  const geometry = useMemo(() => {
    const g = new PlaneGeometry(LAKE_W, LAKE_D, 1, 1);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);

  const depthMap = useMemo(() => makeEmptyDepthTexture(), []);

  useEffect(() => {
    let alive = true;
    trackPending(
      fetchPacked("/data/lake_depth.dat").then(
        async (d) => d ?? new Uint8Array(await (await fetch("/data/lake_depth.bin")).arrayBuffer()),
      ),
    )
      .then((src) => {
        if (!alive) return;
        const dst = depthMap.image.data as Uint8Array;
        const pixels = DEPTH_RES * DEPTH_RES;
        for (let i = 0; i < pixels; i++) {
          dst[i * 4] = src[i * 2];
          dst[i * 4 + 1] = src[i * 2 + 1];
          dst[i * 4 + 2] = 0;
          dst[i * 4 + 3] = 255;
        }
        depthMap.needsUpdate = true;
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [depthMap]);

  const normals = useMemo(() => {
    const prep = (url: string) => {
      const t = loadTexture(url);
      t.colorSpace = NoColorSpace;
      return t;
    };
    return {
      a: prep("/textures/water/water_normal_a.webp"),
      b: prep("/textures/water/water_normal_b.webp"),
    };
  }, []);

  useEffect(() => {
    const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
    normals.a.anisotropy = aniso;
    normals.b.anisotropy = aniso;
  }, [gl, normals]);

  // Half-res HDR planar reflection target (only for medium/high tiers)
  const reflectionEnabled = tier !== "low";
  const reflectRT = useMemo(() => {
    if (!reflectionEnabled) return null;
    const scale = tier === "high" ? 0.5 : 0.36;
    const maxW = tier === "high" ? 960 : 640;
    const w = Math.max(256, Math.min(maxW, Math.round(size.width * scale)));
    const h = Math.max(144, Math.min(Math.round(maxW * 0.62), Math.round(size.height * scale)));
    const rt = new WebGLRenderTarget(w, h, {
      type: HalfFloatType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
    });
    rt.texture.generateMipmaps = false;
    return rt;
  }, [reflectionEnabled, tier, size.width, size.height]);

  const material = useMemo(
    () => {
      const m = new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        depthWrite: true,
        fog: true,
        uniforms: UniformsUtils.merge([
          UniformsLib.fog,
          {
            uTime: { value: 0 },
            uRain: { value: 0 },
            uFlat: { value: 0 },
            uGlow: { value: 0 },
            uUseReflect: { value: 0 },
            uShallow: { value: new Color() },
            uDeep: { value: new Color() },
            uSkyTop: { value: new Color() },
            uSkyHorizon: { value: new Color() },
            uSunColor: { value: new Color() },
            uSunIntensity: { value: 1 },
            uSunDir: { value: new Vector3() },
            uLake: { value: [LAKE.rx, LAKE.rz] },
            uLakeBounds: { value: new Vector4(LAKE_MIN_X, LAKE_MIN_Z, LAKE_W, LAKE_D) },
            uBoatPos: { value: boatWake.pos },
            uBoatDir: { value: boatWake.dir },
            uBoatSpeed: { value: 0 },
            uRings: { value: ripples },
            uNormalA: { value: normals.a },
            uNormalB: { value: normals.b },
            uDepthMap: { value: depthMap },
            uReflection: { value: null },
            uTextureMatrix: { value: _textureMatrix },
          },
        ]),
      });
      // UniformsUtils.merge() clones textures, and a clone never hears about data that arrives later
      // (the lake then renders as a dry bed). Bind the live ones.
      m.uniforms.uNormalA.value = normals.a;
      m.uniforms.uNormalB.value = normals.b;
      m.uniforms.uDepthMap.value = depthMap;
      return m;
    },
    [normals, depthMap],
  );

  // Sync reflection texture binding whenever tier/viewport recreates the RT
  useEffect(() => {
    material.uniforms.uReflection.value = reflectRT ? reflectRT.texture : null;
  }, [material, reflectRT]);

  // Clean GPU resource disposal
  useEffect(() => () => { geometry.dispose(); }, [geometry]);
  useEffect(() => () => { depthMap.dispose(); }, [depthMap]);
  useEffect(() => () => { normals.a.dispose(); normals.b.dispose(); }, [normals]);
  useEffect(() => () => { material.dispose(); }, [material]);
  useEffect(() => () => { reflectRT?.dispose(); }, [reflectRT]);

  // Track reflection cadence so fast scrolling stays smooth without 60 Hz full-scene mirror redraws
  const reflState = useMemo(() => ({ lastTime: -999 }), []);

  // Priority 0: runs every frame BEFORE EffectComposer / MainRender (priority 1)
  useFrame(({ gl: renderer, scene, camera, clock }) => {
    const u = material.uniforms;
    u.uTime.value = clock.elapsedTime;
    u.uRain.value = atmo.rain;
    u.uFlat.value = tier === "low" ? 1 : 0;
    u.uGlow.value = atmo.glow;
    u.uShallow.value.copy(atmo.waterShallow);
    u.uDeep.value.copy(atmo.waterDeep);
    u.uSkyTop.value.copy(atmo.skyTop);
    u.uSkyHorizon.value.copy(atmo.skyHorizon);
    u.uSunColor.value.copy(atmo.sun);
    u.uSunIntensity.value = atmo.sunIntensity;
    sunDirection(u.uSunDir.value);
    u.uBoatPos.value.copy(boatWake.pos);
    u.uBoatDir.value.copy(boatWake.dir);
    u.uBoatSpeed.value = boatWake.speed;
    u.uRings.value = ripples;

    const mesh = meshRef.current;
    if (!reflectRT || !mesh || !(camera as PerspectiveCamera).isPerspectiveCamera) {
      u.uUseReflect.value = 0;
      return;
    }

    camera.updateMatrixWorld();
    _camPos.setFromMatrixPosition(camera.matrixWorld);
    // Above the cloud deck or below the waterline the mirror reflection adds zero visible pixels.
    if (_camPos.y <= 0.12 || _camPos.y > 180) {
      u.uUseReflect.value = 0;
      return;
    }

    // Frustum cull the reflection pass whenever the lake isn't in view
    _projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_projScreen);
    if (!_frustum.intersectsSphere(_lakeBoundsSphere)) {
      u.uUseReflect.value = 0;
      return;
    }

    // Cap reflection redraws (~28 Hz high / ~18 Hz medium) — waves/normals still run at full FPS.
    const now = clock.elapsedTime;
    const minInterval = tier === "high" ? 0.036 : 0.055;
    if (u.uUseReflect.value > 0.5 && now - reflState.lastTime < minInterval) {
      return;
    }
    reflState.lastTime = now;

    // Reflect camera pose across horizontal plane y = 0 (mirrors mountains, clouds, sky & villas)
    _rotMat.extractRotation(camera.matrixWorld);
    _lookAt.set(0, 0, -1).applyMatrix4(_rotMat).add(_camPos);
    _mirrorCam.position.set(_camPos.x, -_camPos.y, _camPos.z);
    _target.set(_lookAt.x, -_lookAt.y, _lookAt.z);

    _mirrorCam.up.set(0, 1, 0).applyMatrix4(_rotMat);
    _mirrorCam.up.y = -_mirrorCam.up.y;
    _mirrorCam.lookAt(_target);

    const pCam = camera as PerspectiveCamera;
    _mirrorCam.fov = pCam.fov;
    _mirrorCam.aspect = pCam.aspect;
    _mirrorCam.near = pCam.near;
    _mirrorCam.far = pCam.far;
    _mirrorCam.updateMatrixWorld();
    _mirrorCam.projectionMatrix.copy(pCam.projectionMatrix);

    // Update projective reflection matrix before modifying projection with oblique clip
    _textureMatrix.copy(_biasMatrix);
    _textureMatrix.multiply(_mirrorCam.projectionMatrix);
    _textureMatrix.multiply(_mirrorCam.matrixWorldInverse);

    // Oblique near-plane clipping (Eric Lengyel / Three.js Reflector) clips underwater terrain
    // in every shader without needing per-material clipping_planes includes.
    _clipPlane.setFromNormalAndCoplanarPoint(_normal, _target.set(0, 0, 0));
    _clipPlane.applyMatrix4(_mirrorCam.matrixWorldInverse);
    _clipVec.set(_clipPlane.normal.x, _clipPlane.normal.y, _clipPlane.normal.z, _clipPlane.constant);

    const pm = _mirrorCam.projectionMatrix;
    const e = pm.elements;
    _q.x = (Math.sign(_clipVec.x) + e[8]) / e[0];
    _q.y = (Math.sign(_clipVec.y) + e[9]) / e[5];
    _q.z = -1.0;
    _q.w = (1.0 + e[10]) / e[14];
    const denom = _clipVec.dot(_q);
    if (Math.abs(denom) > 1e-6) {
      _clipVec.multiplyScalar(2.0 / denom);
      // Tiny negative clip bias keeps shoreline rocks & villa stilts grounded in reflection
      e[2] = _clipVec.x;
      e[6] = _clipVec.y;
      e[10] = _clipVec.z + 1.0 - 0.0025;
      e[14] = _clipVec.w;
    }

    // Render reflection pass into half-res HDR target without disturbing shadow maps or main pass
    const prevTarget = renderer.getRenderTarget();
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    const prevXr = renderer.xr.enabled;
    mesh.visible = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.xr.enabled = false;
    try {
      renderer.setRenderTarget(reflectRT);
      renderer.clear();
      renderer.render(scene, _mirrorCam);
      u.uUseReflect.value = 1;
    } finally {
      renderer.setRenderTarget(prevTarget);
      renderer.shadowMap.autoUpdate = prevShadowAuto;
      renderer.xr.enabled = prevXr;
      mesh.visible = true;
    }
  }, 0);

  return <mesh ref={meshRef} geometry={geometry} material={material} position={[0, 0, 0]} renderOrder={0} />;
}
