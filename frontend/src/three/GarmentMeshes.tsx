import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import type { WardrobeItem } from '@stylesage/shared';
import { crotchY, kneeY, lowerShell, torsoSlice, waistY, type BodySpec } from './body';
import { loadFabric, proceduralFabric, toTexture } from './fabric';
import { garmentShape, type GarmentShape } from './garmentShapes';
import { ArmFrame, Ball, Lathe, LegFrame, Tube, footY } from './Mannequin';

/** Material for one garment: procedural texture first, swapped for the photo swatch once loaded. */
function useGarmentMaterial(item: WardrobeItem, repeat: [number, number]) {
  const [canvas, setCanvas] = useState<HTMLCanvasElement>(() => proceduralFabric(item));
  useEffect(() => {
    let live = true;
    loadFabric(item).then((c) => live && setCanvas(c));
    return () => { live = false; };
  }, [item]);
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ map: toTexture(canvas, repeat), roughness: 0.82, metalness: 0, side: THREE.DoubleSide });
    return m;
  }, [canvas, repeat[0], repeat[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { material.map?.dispose(); material.dispose(); }, [material]);
  return material;
}

const legLength = (s: BodySpec) => crotchY(s) - footY(s);

function Sleeves({ spec, kind, offset, material }: { spec: BodySpec; kind: GarmentShape['sleeves']; offset: number; material: THREE.Material }) {
  if (!kind || kind === 'none') return null;
  const { upperArm: ua, forearm: fa } = spec;
  const upper = kind === 'short' ? ua.length * 0.5 : ua.length;
  const elbowR = ua.r1 + offset * 1.2;
  return (
    <>
      {([1, -1] as const).map((side) => (
        <ArmFrame key={side} spec={spec} side={side}>
          {/* just encloses the mannequin's shoulder joint (radius r0 × 1.03) so it can't poke through */}
          <Ball r={ua.r0 * 1.03 + offset} material={material} />
          <Tube length={upper} r0={ua.r0 + offset} r1={kind === 'short' ? (ua.r0 + ua.r1) / 2 + offset * 1.3 : elbowR} material={material} />
          {kind === 'long' && <Tube length={fa.length - 0.01} r0={elbowR} r1={fa.r1 + offset * 1.6} material={material} y={-ua.length} />}
        </ArmFrame>
      ))}
    </>
  );
}

/** Lower-body shell from `top` down to a hem `length` (fraction of the leg) below the crotch. */
function Skirt({ spec, top, length, flare, offset, material, phi }: {
  spec: BodySpec; top: number; length: number; flare: number; offset: number; material: THREE.Material; phi?: [number, number];
}) {
  const profile = useMemo(
    () => lowerShell(spec, top, crotchY(spec) - length * legLength(spec), offset, flare),
    [spec, top, length, flare, offset],
  );
  return <Lathe profile={profile} depth={spec.torsoDepth + 0.08} material={material} phi={phi} />;
}

/** Waistband down to just below the crotch, closed underneath, wide enough to contain both thighs. */
function PantsSeat({ spec, offset, material }: { spec: BodySpec; offset: number; material: THREE.Material }) {
  const profile = useMemo<[number, number][]>(() => {
    const p = lowerShell(spec, waistY(spec) - 0.02, crotchY(spec) - 0.04, offset, 0, 12);
    return [[p[0]![0] - 0.012, 0], ...p];
  }, [spec, offset]);
  return <Lathe profile={profile} depth={spec.torsoDepth} material={material} />;
}

function Pants({ spec, cover, offset, material }: { spec: BodySpec; cover: number; offset: number; material: THREE.Material }) {
  const { thigh, calf } = spec;
  const legTop = crotchY(spec) + 0.03;
  const covered = cover * (legTop - footY(spec) - 0.04);
  const thighLen = Math.min(covered, legTop - kneeY(spec));
  const calfLen = Math.max(0, covered - thighLen);
  const rAt = (t: number) => thigh.r0 + (thigh.r1 - thigh.r0) * t;
  return (
    <>
      <PantsSeat spec={spec} offset={offset} material={material} />
      {([1, -1] as const).map((side) => (
        <LegFrame key={side} spec={spec} side={side}>
          <Tube length={thighLen} r0={thigh.r0 + offset} r1={rAt(thighLen / (legTop - kneeY(spec))) + offset} material={material} />
          {calfLen > 0 && (
            <>
              <Ball r={thigh.r1 + offset} material={material} position={[0, -thighLen, 0]} />
              <Tube length={calfLen} r0={calf.r0 + offset * 1.3} r1={calf.r1 + offset * 2.2} material={material} y={-thighLen} />
            </>
          )}
        </LegFrame>
      ))}
    </>
  );
}

function Shoes({ spec, shape, material }: { spec: BodySpec; shape: GarmentShape; material: THREE.Material }) {
  const legTop = crotchY(spec) + 0.03;
  return (
    <>
      {([1, -1] as const).map((side) => (
        <LegFrame key={side} spec={spec} side={side}>
          <Ball r={1} material={material} position={[0, -(legTop - footY(spec)) - 0.004, 0.052]} scale={[0.05, 0.047, 0.125]} />
          {shape.boot && <Tube length={spec.calf.length * 0.45} r0={spec.calf.r1 * 1.25 + 0.012} r1={spec.calf.r1 + 0.014} material={material} y={-(legTop - footY(spec)) + spec.calf.length * 0.45} />}
          {shape.heel && (
            <mesh position={[0, -(legTop - footY(spec)) - 0.045, -0.05]} material={material} castShadow>
              <boxGeometry args={[0.025, 0.05, 0.025]} />
            </mesh>
          )}
        </LegFrame>
      ))}
    </>
  );
}

const OFFSET = { bottom: 0.009, top: 0.014, dress: 0.014, outerwear: 0.03 } as const;

export function Garment({ item, spec }: { item: WardrobeItem; spec: BodySpec }) {
  const shape = garmentShape(item);
  const repeat: [number, number] = shape?.slot === 'shoes' ? [1, 1] : shape?.slot === 'bottom' ? [3, 4] : [5, 3];
  const material = useGarmentMaterial(item, repeat);
  if (!shape) return null;
  const neckTop = spec.torso.at(-1)![0] - 0.015;

  switch (shape.slot) {
    case 'shoes':
      return <Shoes spec={spec} shape={shape} material={material} />;
    case 'bottom':
      return shape.skirt ? (
        <Skirt spec={spec} top={waistY(spec) - 0.02} length={shape.skirt.length} flare={shape.skirt.flare} offset={OFFSET.bottom} material={material} />
      ) : (
        <Pants spec={spec} cover={shape.legs ?? 1} offset={OFFSET.bottom} material={material} />
      );
    case 'top':
    case 'dress': {
      const o = OFFSET[shape.slot];
      const waist = waistY(spec);
      const long = shape.skirt || shape.legs;
      // Untucked tops end at the high hip; long garments switch to the lower-body shell at the waist.
      const from = long ? waist : waist - 0.1;
      return (
        <>
          <Lathe profile={torsoSlice(spec, from, neckTop, o)} depth={spec.torsoDepth} material={material} />
          <Sleeves spec={spec} kind={shape.sleeves} offset={o} material={material} />
          {shape.skirt && <Skirt spec={spec} top={waist + 0.005} length={shape.skirt.length} flare={shape.skirt.flare} offset={o} material={material} />}
          {shape.legs && <Pants spec={spec} cover={shape.legs} offset={o} material={material} />}
        </>
      );
    }
    case 'outerwear': {
      const o = OFFSET.outerwear;
      const open: [number, number] = [0.22, Math.PI * 2 - 0.44]; // gap at the front: worn open
      const waist = waistY(spec);
      const from = shape.skirt ? waist : waist - 0.12 - (shape.hemBelow ?? 0) * 0.2;
      return (
        <>
          <Lathe profile={torsoSlice(spec, from, neckTop - 0.02, o)} depth={spec.torsoDepth + 0.06} material={material} phi={open} />
          <Sleeves spec={spec} kind={shape.sleeves} offset={o - 0.004} material={material} />
          {shape.skirt && <Skirt spec={spec} top={waist + 0.005} length={shape.skirt.length} flare={shape.skirt.flare} offset={o} material={material} phi={open} />}
        </>
      );
    }
  }
}
