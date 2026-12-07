import { useMemo, type ReactNode } from 'react';
import * as THREE from 'three';
import { ankleY, crotchY, kneeY, type BodySpec } from './body';

/** Smooth surface of revolution from [y, radius] pairs, squashed to an ellipse in depth. */
export function Lathe({ profile, depth = 1, material, phi }: {
  profile: [number, number][]; depth?: number; material: THREE.Material; phi?: [number, number];
}) {
  const geo = useMemo(() => {
    const g = new THREE.LatheGeometry(profile.map(([y, r]) => new THREE.Vector2(Math.max(r, 0.0001), y)), 56, phi?.[0] ?? 0, phi?.[1] ?? Math.PI * 2);
    g.computeVertexNormals();
    return g;
  }, [profile, phi]);
  return <mesh geometry={geo} material={material} scale={[1, 1, depth]} castShadow receiveShadow />;
}

/** Tapered tube hanging down from the local origin. */
export function Tube({ length, r0, r1, material, y = 0 }: { length: number; r0: number; r1: number; material: THREE.Material; y?: number }) {
  return (
    <mesh position={[0, y - length / 2, 0]} material={material} castShadow receiveShadow>
      <cylinderGeometry args={[r0, r1, length, 32, 1]} />
    </mesh>
  );
}

export function Ball({ r, material, position = [0, 0, 0], scale = [1, 1, 1] }: {
  r: number; material: THREE.Material; position?: [number, number, number]; scale?: [number, number, number];
}) {
  return (
    <mesh position={position} scale={scale} material={material} castShadow receiveShadow>
      <sphereGeometry args={[r, 32, 24]} />
    </mesh>
  );
}

/** Group positioned at a shoulder, rotated into the A-pose. Children hang down along -y. */
export function ArmFrame({ spec, side, children }: { spec: BodySpec; side: 1 | -1; children: ReactNode }) {
  return (
    <group position={[side * spec.shoulderX, spec.shoulderY - 0.02, 0]} rotation={[0, 0, side * spec.armAngle]}>
      {children}
    </group>
  );
}

/** Group positioned at a hip joint. Children hang down along -y. */
export function LegFrame({ spec, side, children }: { spec: BodySpec; side: 1 | -1; children: ReactNode }) {
  return (
    <group position={[side * spec.hipX, crotchY(spec) + 0.03, 0]} rotation={[0, 0, side * 0.02]}>
      {children}
    </group>
  );
}

export const footY = (s: BodySpec) => ankleY(s) - 0.045;

export function Mannequin({ spec, material }: { spec: BodySpec; material: THREE.Material }) {
  const torso = useMemo<[number, number][]>(() => [[spec.torso[0]![0] - 0.05, 0], ...spec.torso], [spec]);
  const { upperArm: ua, forearm: fa, thigh, calf, neck, head } = spec;
  const legTop = crotchY(spec) + 0.03;
  return (
    <group>
      <Lathe profile={torso} depth={spec.torsoDepth} material={material} />
      {/* neck + head */}
      <mesh position={[0, neck.y + neck.length / 2, 0]} material={material} castShadow>
        <cylinderGeometry args={[neck.r * 0.9, neck.r, neck.length, 24]} />
      </mesh>
      <Ball r={1} material={material} position={[0, neck.y + neck.length + head.ry * 0.85, 0.01]} scale={[head.rx, head.ry, head.rz]} />
      {([1, -1] as const).map((side) => (
        <group key={side}>
          <ArmFrame spec={spec} side={side}>
            <Ball r={ua.r0 * 1.15} material={material} />
            <Tube length={ua.length} r0={ua.r0} r1={ua.r1} material={material} />
            <Ball r={ua.r1} material={material} position={[0, -ua.length, 0]} />
            <Tube length={fa.length} r0={fa.r0} r1={fa.r1} material={material} y={-ua.length} />
            <Ball r={1} material={material} position={[0, -ua.length - fa.length - 0.06, 0.005]} scale={[0.026, 0.07, 0.042]} />
          </ArmFrame>
          <LegFrame spec={spec} side={side}>
            <Tube length={thigh.length + 0.03} r0={thigh.r0} r1={thigh.r1} material={material} />
            <Ball r={thigh.r1} material={material} position={[0, -(legTop - kneeY(spec)), 0]} />
            <Tube length={calf.length} r0={calf.r0} r1={calf.r1} material={material} y={-(legTop - kneeY(spec))} />
            <Ball r={1} material={material} position={[0, -(legTop - footY(spec)), 0.05]} scale={[0.042, 0.04, 0.115]} />
          </LegFrame>
        </group>
      ))}
    </group>
  );
}
