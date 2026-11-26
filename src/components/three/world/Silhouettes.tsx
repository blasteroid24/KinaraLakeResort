"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { BackSide, BufferAttribute, Color, CylinderGeometry, ShaderMaterial } from "three";
import { atmo } from "@/lib/atmosphere";
import { fbm } from "@/lib/noise";

const vertex = /* glsl */ `
attribute float aTop;
varying float vH;
void main() {
  vH = aTop;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p;
}`;

const fragment = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uBase;
varying float vH;
void main() {
  vec3 col = mix(uBase, uColor, smoothstep(0.0, 1.0, vH));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const LAYERS = [
  { radius: 1000, height: 170, seed: 3, depth: 0.25 },
  { radius: 1250, height: 250, seed: 9, depth: 0.55 },
  { radius: 1500, height: 330, seed: 17, depth: 0.8 },
];

/** Layered distant ridgelines, pre-tinted by the atmosphere (no scene fog) for aerial perspective. */
export function Silhouettes() {
  const layers = useMemo(
    () =>
      LAYERS.map((l) => {
        const seg = 160;
        const g = new CylinderGeometry(l.radius, l.radius, 1, seg, 1, true);
        const pos = g.attributes.position;
        const top = new Float32Array(pos.count);
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const z = pos.getZ(i);
          const a = Math.atan2(z, x);
          if (pos.getY(i) > 0) {
            const n = fbm(Math.cos(a) * 2.2 + l.seed, Math.sin(a) * 2.2 + l.seed, 4) * 0.5 + 0.5;
            pos.setY(i, l.height * (0.35 + n * 0.9));
            top[i] = 1;
          } else {
            pos.setY(i, -40);
            top[i] = 0;
          }
        }
        g.setAttribute("aTop", new BufferAttribute(top, 1));
        const mat = new ShaderMaterial({
          vertexShader: vertex,
          fragmentShader: fragment,
          fog: false,
          depthWrite: true,
          side: BackSide,
          uniforms: { uColor: { value: new Color() }, uBase: { value: new Color() } },
        });
        return { g, mat, depth: l.depth, key: l.seed };
      }),
    [],
  );

  useFrame(() => {
    for (const l of layers) {
      // Nearer layers are darker (more terrain colour), farther ones melt into the horizon.
      l.mat.uniforms.uColor.value.copy(atmo.hemiGround).lerp(atmo.fog, 0.55 + l.depth * 0.4).lerp(atmo.skyHorizon, l.depth * 0.35);
      l.mat.uniforms.uBase.value.copy(atmo.fog);
    }
  });

  return (
    <group position={[0, 0, -100]}>
      {layers.map((l) => (
        <mesh key={l.key} geometry={l.g} material={l.mat} renderOrder={-5} frustumCulled={false} />
      ))}
    </group>
  );
}
