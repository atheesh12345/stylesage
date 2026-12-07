import { Suspense, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { Profile, WardrobeItem } from '@stylesage/shared';
import { bodyFor } from './body';
import { Garment } from './GarmentMeshes';
import { slotsFor } from './garmentShapes';
import { Mannequin } from './Mannequin';

export interface OutfitViewerProps {
  items: WardrobeItem[];
  body: Pick<Profile, 'bodyType' | 'heightPreset' | 'buildPreset'>;
  dark?: boolean;
  autoRotate?: boolean;
}

/** Layer order matters only for readability: outerwear sits on top of the top/dress. */
const ORDER = ['shoes', 'bottom', 'dress', 'top', 'outerwear'] as const;

export default function OutfitViewer({ items, body, dark, autoRotate = false }: OutfitViewerProps) {
  const { spec, scale } = bodyFor(body);
  const slots = slotsFor(items);
  const skin = useMemo(
    () => new THREE.MeshStandardMaterial({ color: dark ? '#cbbfae' : '#e9dfd1', roughness: 0.55, metalness: 0.02 }),
    [dark],
  );
  const [interacting, setInteracting] = useState(false);
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [0, 1.05, 3.4], fov: 32 }}
      frameloop={autoRotate && !interacting ? 'always' : 'demand'}
      gl={{ antialias: true, preserveDrawingBuffer: true }}
      aria-label="3D outfit preview"
      role="img"
    >
      <color attach="background" args={[dark ? '#1d1a25' : '#f3efe8']} />
      <hemisphereLight args={[dark ? '#bcb7d0' : '#ffffff', dark ? '#2a2633' : '#d9cfc1', 1.1]} />
      <directionalLight position={[2.5, 4, 3]} intensity={1.8} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-3, 2, -2]} intensity={0.6} />
      <Suspense fallback={null}>
        <group scale={scale}>
          <Mannequin spec={spec} material={skin} />
          {ORDER.map((slot) => {
            const item = slots[slot];
            return item ? <Garment key={`${slot}:${item.id}`} item={item} spec={spec} /> : null;
          })}
        </group>
        <ContactShadows position={[0, 0, 0]} opacity={dark ? 0.6 : 0.35} scale={3} blur={2.4} far={1.2} />
      </Suspense>
      <OrbitControls
        target={[0, 0.92 * scale[1], 0]}
        enablePan={false}
        minDistance={1.4}
        maxDistance={4.5}
        minPolarAngle={0.35}
        maxPolarAngle={1.75}
        autoRotate={autoRotate && !interacting}
        autoRotateSpeed={1.2}
        onStart={() => setInteracting(true)}
        onEnd={() => setInteracting(false)}
      />
    </Canvas>
  );
}
