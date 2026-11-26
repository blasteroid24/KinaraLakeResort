"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BackSide, Color, Mesh, ShaderMaterial, Vector3 } from "three";
import { glslNoise } from "@/shaders/noise";
import { atmo } from "@/lib/atmosphere";
import { sunDirection } from "./sun";

const vertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const fragment = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform float uStars;
uniform float uTime;
varying vec3 vDir;
${glslNoise}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHorizon, uTop, pow(smoothstep(-0.02, 0.65, h), 0.55));
  col = mix(col, uHorizon * 0.82, smoothstep(0.0, -0.25, h));
  float sd = max(dot(d, uSunDir), 0.0);
  col += uSun * (pow(sd, 900.0) * 6.0 + pow(sd, 18.0) * 0.28 + pow(sd, 3.0) * 0.1);
  // Stars
  vec2 st = d.xz / (d.y + 0.35) * 180.0;
  float star = step(0.9965, hash12(floor(st)));
  float tw = 0.6 + 0.4 * sin(uTime * 2.0 + hash12(floor(st) + 3.0) * 40.0);
  col += vec3(star * tw * uStars * smoothstep(0.04, 0.3, h));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function Sky() {
  const mesh = useRef<Mesh>(null);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uTop: { value: new Color() },
          uHorizon: { value: new Color() },
          uSun: { value: new Color() },
          uSunDir: { value: new Vector3(0, 1, 0) },
          uStars: { value: 0 },
          uTime: { value: 0 },
        },
      }),
    [],
  );

  useFrame(({ camera, clock }) => {
    const u = material.uniforms;
    u.uTop.value.copy(atmo.skyTop);
    u.uHorizon.value.copy(atmo.skyHorizon);
    u.uSun.value.copy(atmo.sun).multiplyScalar(Math.min(1, atmo.sunIntensity / 2));
    sunDirection(u.uSunDir.value);
    u.uStars.value = atmo.stars;
    u.uTime.value = clock.elapsedTime;
    mesh.current?.position.copy(camera.position);
  });

  return (
    <mesh ref={mesh} material={material} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[1800, 32, 16]} />
    </mesh>
  );
}
