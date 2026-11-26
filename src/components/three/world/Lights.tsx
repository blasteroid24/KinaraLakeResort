"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { DirectionalLight, HemisphereLight, Vector3 } from "three";
import { atmo } from "@/lib/atmosphere";
import { sunDirection } from "./sun";

const dir = new Vector3();

export function Lights() {
  const sun = useRef<DirectionalLight>(null);
  const hemi = useRef<HemisphereLight>(null);

  useFrame(() => {
    if (sun.current) {
      sunDirection(dir);
      sun.current.position.copy(dir).multiplyScalar(300);
      sun.current.color.copy(atmo.sun);
      sun.current.intensity = atmo.sunIntensity;
    }
    if (hemi.current) {
      hemi.current.color.copy(atmo.hemiSky);
      hemi.current.groundColor.copy(atmo.hemiGround);
      hemi.current.intensity = atmo.hemiIntensity;
    }
  });

  return (
    <>
      <directionalLight ref={sun} position={[100, 200, 100]} intensity={2} />
      <hemisphereLight ref={hemi} intensity={0.7} />
      {/* Soft studio-style reflections without an HDR file. Rendered once. */}
      <Environment frames={1} resolution={64}>
        <Lightformer form="rect" intensity={1.2} color="#fff4e6" position={[0, 5, -10]} scale={[12, 2, 1]} />
        <Lightformer form="rect" intensity={0.6} color="#cfe3ee" position={[-10, 3, 0]} rotation-y={Math.PI / 2} scale={[10, 1.5, 1]} />
        <Lightformer form="rect" intensity={0.5} color="#e8c8a0" position={[10, 2, 4]} rotation-y={-Math.PI / 2} scale={[10, 1.2, 1]} />
        <Lightformer form="ring" intensity={0.8} color="#ffffff" position={[0, 10, 0]} rotation-x={Math.PI / 2} scale={4} />
      </Environment>
    </>
  );
}
