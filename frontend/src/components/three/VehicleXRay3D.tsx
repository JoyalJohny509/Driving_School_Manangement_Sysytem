import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Html } from '@react-three/drei'
import { Vector3, type Group } from 'three'
import { cn } from '@/lib/utils'
import {
  ProceduralCar,
  ProceduralScooter,
  useVehicleThemeTokens,
} from './ProceduralVehicles'

export type XRayTab = 'documents' | 'service' | 'fines'
export type XRayStatus = 'available' | 'in_lesson' | 'breakdown'

interface VehicleXRay3DProps {
  vehicleType: 'car' | 'scooter'
  status: XRayStatus
  activeTab: XRayTab
  badgeTitle: string
  badgeDetail: string
  className?: string
}

const CAMERA_PRESETS: Record<
  XRayTab,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  documents: { pos: [2.2, 1.85, 2.35], target: [0.35, 0.85, 0] },
  service: { pos: [2.85, 1.35, 2.0], target: [0.75, 0.45, 0] },
  fines: { pos: [-2.8, 1.25, 2.15], target: [-0.9, 0.5, 0] },
}

function CameraChoreographer({ activeTab }: { activeTab: XRayTab }) {
  const targetRef = useRef(new Vector3(0.35, 0.85, 0))
  const desiredPos = useRef(new Vector3(2.2, 1.85, 2.35))
  const desiredTarget = useRef(new Vector3(0.35, 0.85, 0))

  useFrame((state) => {
    const preset = CAMERA_PRESETS[activeTab]
    desiredPos.current.set(...preset.pos)
    desiredTarget.current.set(...preset.target)
    state.camera.position.lerp(desiredPos.current, 0.065)
    targetRef.current.lerp(desiredTarget.current, 0.08)
    state.camera.lookAt(targetRef.current)
  })

  return null
}

function SoftHoodSmoke({
  active,
  xOffset,
}: {
  active: boolean
  xOffset: number
}) {
  const groupRef = useRef<Group>(null)
  const seeds = useMemo(
    () =>
      Array.from({ length: 8 }, (_, idx) => ({
        phase: idx * 0.72,
        dx: ((idx % 3) - 1) * 0.12,
        dz: ((idx % 2) - 0.5) * 0.14,
      })),
    []
  )

  useFrame((state) => {
    if (!groupRef.current || !active) return
    const t = state.clock.getElapsedTime()
    groupRef.current.children.forEach((child, idx) => {
      const s = seeds[idx]
      const cycle = ((t * 0.75 + s.phase) % 1.4) / 1.4
      child.position.set(
        xOffset + s.dx * (1 + cycle * 1.2),
        0.78 + cycle * 1.15,
        s.dz * (1 + cycle * 1.2)
      )
      child.scale.setScalar(0.22 + cycle * 0.45)
    })
  })

  if (!active) return null

  return (
    <group ref={groupRef}>
      {seeds.map((_, idx) => (
        <mesh key={idx}>
          <sphereGeometry args={[0.18, 10, 10]} />
          <meshStandardMaterial color="#9CA3AF" transparent opacity={0.45} />
        </mesh>
      ))}
    </group>
  )
}

export function VehicleXRay3D({
  vehicleType,
  status,
  activeTab,
  badgeTitle,
  badgeDetail,
  className,
}: VehicleXRay3DProps) {
  const tokens = useVehicleThemeTokens()
  const isBreakdown = status === 'breakdown'
  const accentColor = isBreakdown
    ? tokens.statusConflict
    : status === 'in_lesson'
      ? tokens.statusWarning
      : tokens.accentBlue

  const anchorPos: [number, number, number] =
    activeTab === 'documents'
      ? [vehicleType === 'scooter' ? 0.4 : 0.45, 1.38, 0]
      : activeTab === 'service'
        ? [vehicleType === 'scooter' ? -0.35 : 0.92, 0.98, 0.25]
        : [vehicleType === 'scooter' ? -0.9 : -1.35, 0.78, 0]

  return (
    <div className={cn('h-[270px] w-full', className)}>
      <Canvas
        gl={{ alpha: true, antialias: true }}
        camera={{ position: CAMERA_PRESETS.documents.pos, fov: 34 }}
      >
        <CameraChoreographer activeTab={activeTab} />
        <ambientLight intensity={0.95} />
        <directionalLight position={[5, 8, 4]} intensity={1.15} />
        <directionalLight position={[-4, 3, -3]} intensity={0.4} />

        {vehicleType === 'scooter' ? (
          <ProceduralScooter
            tokens={tokens}
            bodyColor="#27272A"
            accentColor={accentColor}
            spinWheels={status === 'in_lesson'}
            lightsOn={status === 'in_lesson'}
            hazardMode={isBreakdown ? 'amber' : 'off'}
          />
        ) : (
          <ProceduralCar
            tokens={tokens}
            bodyColor="#27272A"
            accentColor={accentColor}
            spinWheels={status === 'in_lesson'}
            lightsOn={status === 'in_lesson'}
            hazardMode={isBreakdown ? 'amber' : 'off'}
          />
        )}

        <SoftHoodSmoke
          active={isBreakdown}
          xOffset={vehicleType === 'scooter' ? -0.38 : 0.85}
        />

        {/* Floating contextual callout pinned to the focused vehicle zone */}
        <Html position={anchorPos} center distanceFactor={5.8}>
          <div className="min-w-[140px] rounded-lg border border-border bg-card/95 px-2.5 py-1.5 text-left shadow-sm backdrop-blur-xs">
            <p className="text-[10px] font-semibold text-foreground">
              {badgeTitle}
            </p>
            <p className="text-[10px] text-muted-foreground tabular-nums">
              {badgeDetail}
            </p>
          </div>
        </Html>

        <ContactShadows
          position={[0, -0.01, 0]}
          opacity={0.34}
          scale={7}
          blur={2.5}
          far={4}
        />
      </Canvas>
    </div>
  )
}

export default VehicleXRay3D

