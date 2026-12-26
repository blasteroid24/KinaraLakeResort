"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BackSide,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  Object3D,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type WebGLRenderTarget,
} from "three";
import { atmo } from "@/lib/atmosphere";
import { TIER } from "@/lib/quality";
import { useExperience } from "@/store/experience";
import { sunDirection } from "./sun";

const dir = new Vector3();
// Center the shadow frustum tightly over the estate shelf, Hero Villa, jetty & surrounding pines.
const SHADOW_CENTER = new Vector3(0, 6, 62);

const envVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const envFragment = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform float uRain;
varying vec3 vDir;

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float az = atan(d.x, -d.z);

  // Alpine sky dome
  float skyGrad = pow(smoothstep(-0.02, 0.72, h), 0.55);
  vec3 sky = mix(uHorizon, uTop, skyGrad);
  // Subtle overcast darkening for monsoon reflections
  sky *= mix(1.0, 0.86, uRain);

  // Solar specular hotspot so glass, brass & slate catch real crisp sun glints
  float sd = max(dot(d, uSunDir), 0.0);
  float sunLobe = pow(sd, 12.0) * 0.65 + pow(sd, 180.0) * 4.5;
  sky += uSun * sunLobe * (1.0 - uRain * 0.75);

  // Surrounding Himalayan ridge band mirrored in architecture glass & wet stone
  float ridgeH = 0.055 + 0.045 * sin(az * 3.0 + 0.6) + 0.028 * cos(az * 7.0 - 0.9) + 0.015 * sin(az * 13.0);
  float ridgeMask = 1.0 - smoothstep(ridgeH - 0.02, ridgeH + 0.02, h);
  vec3 peakTint = mix(uGround * 0.8, uHorizon * 0.58, smoothstep(0.0, ridgeH, h));
  // Faint sunlit snow caps on the highest env ridges
  float snowCap = smoothstep(ridgeH * 0.74, ridgeH * 0.98, h) * smoothstep(0.085, 0.125, ridgeH);
  peakTint = mix(peakTint, uHorizon * 1.15 + uSun * 0.15, snowCap * 0.55 * (1.0 - uRain * 0.5));

  // Ground + lake bounce below horizon (brighter lake sheen toward north / -Z)
  float northLake = smoothstep(0.25, 0.95, -d.z);
  vec3 groundCol = mix(uGround, mix(uHorizon * 0.72, uTop * 0.52, 0.45), northLake * 0.62);

  vec3 col = mix(sky, peakTint, ridgeMask * step(-0.02, h));
  col = mix(col, groundCol, smoothstep(0.02, -0.14, h));

  gl_FragColor = vec4(col, 1.0);
}`;

export function Lights() {
  const tier = useExperience((s) => s.tier);
  const { gl, scene } = useThree();
  const sun = useRef<DirectionalLight>(null);
  const hemi = useRef<HemisphereLight>(null);

  const shadowTarget = useMemo(() => {
    const o = new Object3D();
    o.position.copy(SHADOW_CENTER);
    return o;
  }, []);

  // Lightweight procedural alpine sky+ridge+lake-bounce PMREM baked on mount and when light shifts.
  const env = useMemo(() => {
    const pmrem = new PMREMGenerator(gl);
    pmrem.compileEquirectangularShader();
    const envScene = new Scene();
    const geo = new SphereGeometry(40, 24, 16);
    const mat = new ShaderMaterial({
      vertexShader: envVertex,
      fragmentShader: envFragment,
      side: BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new Color("#5f9ccc") },
        uHorizon: { value: new Color("#d7e8ee") },
        uGround: { value: new Color("#3f4f36") },
        uSun: { value: new Color("#fff3df") },
        uSunDir: { value: new Vector3(0.3, 0.7, 0.5).normalize() },
        uRain: { value: 0 },
      },
    });
    const sphere = new Mesh(geo, mat);
    envScene.add(sphere);
    return {
      pmrem,
      envScene,
      geo,
      mat,
      rt: null as WebGLRenderTarget | null,
      lastTime: -999,
      lastRain: -999,
      lastElev: -999,
      lastBake: -999,
    };
  }, [gl]);

  const shadowState = useMemo(() => ({ lastUpdate: -999, lastElev: -999, lastAz: -999 }), []);

  useEffect(() => {
    const prevAuto = gl.shadowMap.autoUpdate;
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    return () => {
      gl.shadowMap.autoUpdate = prevAuto;
      if (scene.environment && env.rt && scene.environment === env.rt.texture) {
        scene.environment = null;
      }
      env.rt?.dispose();
      env.geo.dispose();
      env.mat.dispose();
      env.pmrem.dispose();
    };
  }, [env, gl, scene]);

  const castShadows = TIER[tier].shadows;
  const shadowSize = tier === "high" ? 2048 : 1024;

  useFrame(({ clock }) => {
    sunDirection(dir);
    if (sun.current) {
      sun.current.position.copy(SHADOW_CENTER).addScaledVector(dir, 220);
      sun.current.color.copy(atmo.sun);
      sun.current.intensity = atmo.sunIntensity;
    }
    if (hemi.current) {
      hemi.current.color.copy(atmo.hemiSky);
      hemi.current.groundColor.copy(atmo.hemiGround);
      hemi.current.intensity = atmo.hemiIntensity;
    }

    const now = clock.elapsedTime;
    // Throttle shadow-map redraws: full update on sun movement or gently every 0.25s (high) / 0.45s (medium).
    if (castShadows) {
      const interval = tier === "high" ? 0.25 : 0.45;
      const sunMoved =
        Math.abs(atmo.sunElevation - shadowState.lastElev) > 0.6 ||
        Math.abs(atmo.sunAzimuth - shadowState.lastAz) > 0.6;
      if (sunMoved || now - shadowState.lastUpdate >= interval) {
        gl.shadowMap.needsUpdate = true;
        shadowState.lastUpdate = now;
        shadowState.lastElev = atmo.sunElevation;
        shadowState.lastAz = atmo.sunAzimuth;
      }
    }

    // Re-bake alpine sky reflections only when atmosphere changes meaningfully (zero per-frame cost).
    const moved =
      Math.abs(atmo.time - env.lastTime) > 0.1 ||
      Math.abs(atmo.rain - env.lastRain) > 0.12 ||
      Math.abs(atmo.sunElevation - env.lastElev) > 4;
    if (env.rt === null || (moved && now - env.lastBake > 0.25)) {
      const u = env.mat.uniforms;
      u.uTop.value.copy(atmo.skyTop);
      u.uHorizon.value.copy(atmo.skyHorizon);
      u.uGround.value.copy(atmo.hemiGround);
      u.uSun.value.copy(atmo.sun).multiplyScalar(Math.min(1.6, Math.max(0.25, atmo.sunIntensity * 0.75)));
      u.uSunDir.value.copy(dir);
      u.uRain.value = atmo.rain;

      const prevRt = env.rt;
      const nextRt = env.pmrem.fromScene(env.envScene, 0.035);
      scene.environment = nextRt.texture;
      env.rt = nextRt;
      prevRt?.dispose();

      env.lastTime = atmo.time;
      env.lastRain = atmo.rain;
      env.lastElev = atmo.sunElevation;
      env.lastBake = now;
    }
  });

  return (
    <>
      <primitive object={shadowTarget} />
      <directionalLight
        ref={sun}
        target={shadowTarget}
        position={[60, 180, 160]}
        intensity={2}
        castShadow={castShadows}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-96}
        shadow-camera-right={96}
        shadow-camera-top={74}
        shadow-camera-bottom={-68}
        shadow-camera-near={80}
        shadow-camera-far={380}
        shadow-bias={-0.00035}
        shadow-normalBias={0.055}
        shadow-radius={2.2}
      />
      <hemisphereLight ref={hemi} intensity={0.7} />
    </>
  );
}
