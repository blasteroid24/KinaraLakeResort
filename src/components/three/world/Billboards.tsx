"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import {
  Color,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  PlaneGeometry,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from "three";
import { atmo } from "@/lib/atmosphere";
import { mulberry32 } from "@/lib/noise";
import { glslNoise } from "@/shaders/noise";
import { sunDirection } from "./sun";

const vertex = /* glsl */ `
attribute vec4 aData; // x scale, y seed, z aspect, w opacity
uniform float uTime;
uniform float uDrift;
varying vec2 vUv;
varying float vSeed;
varying float vOpacity;
varying float vCamDist;
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vSeed = aData.y;
  vOpacity = aData.w;
  vec3 center = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  center.x += sin(uTime * 0.02 + aData.y * 6.28) * uDrift + uTime * uDrift * 0.08;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(0.0, 1.0, 0.0);
  vec3 wp = center + right * position.x * aData.x + up * position.y * aData.x * aData.z;
  vWorld = wp;
  vCamDist = distance(cameraPosition, center);
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const fragment = /* glsl */ `
uniform float uTime;
uniform float uAmount;
uniform float uNearFade;
uniform vec3 uLight;
uniform vec3 uShadow;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
varying vec2 vUv;
varying float vSeed;
varying float vOpacity;
varying float vCamDist;
varying vec3 vWorld;
#include <fog_pars_fragment>
${glslNoise}
void main() {
  vec2 p = vUv - 0.5;
  float r = length(p * vec2(1.0, 1.5));
  float n = fbm4(vUv * 3.0 + vSeed * 17.0 + vec2(uTime * 0.012, 0.0));
  float shape = smoothstep(0.5, 0.12, r + (n - 0.5) * 0.55);
  float alpha = shape * vOpacity * uAmount;
  alpha *= smoothstep(uNearFade * 0.25, uNearFade, vCamDist);
  if (alpha < 0.004) discard;
  vec3 V = normalize(vWorld - cameraPosition);
  float toward = pow(max(dot(V, uSunDir), 0.0), 6.0);
  vec3 col = mix(uShadow, uLight, smoothstep(0.0, 0.9, vUv.y * 0.7 + n * 0.5));
  col += uSunColor * toward * 0.35 * shape;
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export interface BillboardProps {
  count: number;
  seed: number;
  /** [minX, maxX], [minY, maxY], [minZ, maxZ] */
  bounds: [[number, number], [number, number], [number, number]];
  scale: [number, number];
  aspect?: number;
  opacity?: [number, number];
  nearFade?: number;
  drift?: number;
  kind: "cloud" | "mist";
}

const m = new Matrix4();
const v = new Vector3();

/** Camera-facing soft noise cards for clouds and hill mist, one draw call per layer. */
export function Billboards({
  count,
  seed,
  bounds,
  scale,
  aspect = 0.5,
  opacity = [0.6, 0.95],
  nearFade = 40,
  drift = 4,
  kind,
}: BillboardProps) {
  const mesh = useMemo(() => {
    const g = new PlaneGeometry(1, 1);
    const rand = mulberry32(seed);
    const data = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      data.set(
        [
          scale[0] + rand() * (scale[1] - scale[0]),
          rand(),
          aspect * (0.8 + rand() * 0.4),
          opacity[0] + rand() * (opacity[1] - opacity[0]),
        ],
        i * 4,
      );
    }
    g.setAttribute("aData", new InstancedBufferAttribute(data, 4));
    const mat = new ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: UniformsUtils.merge([
        UniformsLib.fog,
        {
          uTime: { value: 0 },
          uAmount: { value: 1 },
          uNearFade: { value: nearFade },
          uDrift: { value: drift },
          uLight: { value: new Color("#ffffff") },
          uShadow: { value: new Color("#c8d2da") },
          uSunColor: { value: new Color() },
          uSunDir: { value: new Vector3() },
        },
      ]),
    });
    const inst = new InstancedMesh(g, mat, count);
    for (let i = 0; i < count; i++) {
      v.set(
        bounds[0][0] + rand() * (bounds[0][1] - bounds[0][0]),
        bounds[1][0] + rand() * (bounds[1][1] - bounds[1][0]),
        bounds[2][0] + rand() * (bounds[2][1] - bounds[2][0]),
      );
      m.makeTranslation(v.x, v.y, v.z);
      inst.setMatrixAt(i, m);
    }
    inst.frustumCulled = false;
    inst.renderOrder = kind === "cloud" ? 2 : 3;
    return inst;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, seed]);

  useFrame(({ clock }) => {
    const u = (mesh.material as ShaderMaterial).uniforms;
    u.uTime.value = clock.elapsedTime;
    if (kind === "cloud") {
      u.uLight.value.copy(atmo.skyHorizon).lerp(atmo.sun, 0.25).multiplyScalar(1.05);
      u.uShadow.value.copy(atmo.skyTop).lerp(atmo.fog, 0.55);
      u.uAmount.value = 0.55 + atmo.cloudCover * 0.55;
    } else {
      u.uLight.value.copy(atmo.fog).lerp(atmo.skyHorizon, 0.4);
      u.uShadow.value.copy(atmo.fog).multiplyScalar(0.92);
      u.uAmount.value = atmo.mist;
    }
    u.uSunColor.value.copy(atmo.sun);
    sunDirection(u.uSunDir.value);
  });

  return <primitive object={mesh} />;
}
