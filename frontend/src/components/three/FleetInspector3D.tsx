import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import { AlertTriangle, Calendar, FileCheck2, Wrench } from 'lucide-react'
import type { Group } from 'three'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import {
  ProceduralCar,
  ProceduralScooter,
  useVehicleThemeTokens,
} from './ProceduralVehicles'

export type InspectorStatus = 'available' | 'in_lesson' | 'breakdown'
export type InspectorHotspot = 'windshield' | 'hood' | 'plate'

interface FleetInspector3DProps {
  vehicleType: 'car' | 'scooter'
  vehicleLabel: string
  status: InspectorStatus
  activeHotspot: InspectorHotspot
  onHotspotSelect: (hotspot: InspectorHotspot) => void
  className?: string
}

function SmokeParticles({ active, xOffset }: { active: boolean; xOffset: number }) {
  const groupRef = useRef<Group>(null)
  const seeds = useMemo(
    () =>
      Array.from({ length: 10 }, (_, idx) => ({
        phase: idx * 0.65,
        dx: ((idx % 3) - 1) * 0.14,
        dz: ((idx % 2) - 0.5) * 0.18,
      })),
    []
  )

  useFrame((state) => {
    if (!groupRef.current || !active) return
    const t = state.clock.getElapsedTime()
    groupRef.current.children.forEach((child, idx) => {
      const s = seeds[idx]
      const cycle = ((t * 0.8 + s.phase) % 1.4) / 1.4
      child.position.set(
        xOffset + s.dx * (1 + cycle * 1.4),
        0.72 + cycle * 1.25,
        s.dz * (1 + cycle * 1.4)
      )
      const scale = 0.25 + cycle * 0.55
      child.scale.setScalar(scale)
    })
  })

  if (!active) return null

  return (
    <group ref={groupRef}>
      {seeds.map((_, idx) => (
        <mesh key={idx}>
          <sphereGeometry args={[0.2, 10, 10]} />
          <meshStandardMaterial color="#8A8A8A" transparent opacity={0.55} />
        </mesh>
      ))}
    </group>
  )
}

function HotspotMarker({
  position,
  label,
  active,
  onClick,
}: {
  position: [number, number, number]
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <Html position={position} center distanceFactor={6}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onClick()
        }}
        className={cn(
          'rounded-full border px-2.5 py-1 text-[10px] font-semibold whitespace-nowrap shadow-md transition-transform hover:scale-105',
          active
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-border bg-card text-foreground'
        )}
      >
        {label}
      </button>
    </Html>
  )
}

export function FleetInspector3D({
  vehicleType,
  vehicleLabel,
  status,
  activeHotspot,
  onHotspotSelect,
  className,
}: FleetInspector3DProps) {
  const tokens = useVehicleThemeTokens()
  const isBreakdown = status === 'breakdown'
  const ringColor =
    status === 'available'
      ? tokens.statusReady
      : status === 'in_lesson'
        ? tokens.statusWarning
        : tokens.statusConflict

  return (
    <div
      className={cn(
        'relative flex h-[340px] flex-col overflow-hidden rounded-2xl border bg-muted/60',
        className
      )}
    >
      {/* Top Status Overlay */}
      <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2">
        <Badge
          variant={
            status === 'available'
              ? 'success'
              : status === 'in_lesson'
                ? 'warning'
                : 'destructive'
          }
          className="gap-1"
        >
          {isBreakdown && <AlertTriangle className="size-3" />}
          {status === 'available'
            ? 'Available'
            : status === 'in_lesson'
              ? 'In Lesson'
              : 'Breakdown'}
        </Badge>
        <Badge variant="outline" className="bg-card font-mono">
          {vehicleLabel}
        </Badge>
      </div>

      {/* Canvas */}
      <div className="min-h-0 flex-1">
        <Canvas shadows camera={{ position: [3.2, 2.3, 3.8], fov: 36 }}>
          <color attach="background" args={[tokens.muted]} />
          <ambientLight intensity={0.85} />
          <directionalLight position={[5, 8, 4]} intensity={1.2} castShadow />
          <directionalLight position={[-4, 3, -3]} intensity={0.35} />

          {/* Turntable Base */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <circleGeometry args={[2.15, 64]} />
            <meshStandardMaterial color="#1A1A1A" roughness={0.82} />
          </mesh>
          <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.82, 1.94, 64]} />
            <meshBasicMaterial color={ringColor} />
          </mesh>

          {vehicleType === 'scooter' ? (
            <ProceduralScooter
              tokens={tokens}
              spinWheels={status === 'in_lesson'}
              lightsOn={status === 'in_lesson'}
              hazardMode={isBreakdown ? 'amber' : 'off'}
              accentColor={ringColor}
            />
          ) : (
            <ProceduralCar
              tokens={tokens}
              spinWheels={status === 'in_lesson'}
              lightsOn={status === 'in_lesson'}
              hazardMode={isBreakdown ? 'amber' : 'off'}
              accentColor={ringColor}
            />
          )}

          {/* Hood smoke particles on breakdown */}
          <SmokeParticles
            active={isBreakdown}
            xOffset={vehicleType === 'scooter' ? -0.4 : 0.85}
          />

          {/* Floating clickable 3D hotspots: Windshield, Hood, Number Plate */}
          <HotspotMarker
            position={
              vehicleType === 'scooter'
                ? [0.42, 1.38, 0]
                : [0.5, 1.15, 0]
            }
            label="Windshield · PUC/Ins"
            active={activeHotspot === 'windshield'}
            onClick={() => onHotspotSelect('windshield')}
          />
          <HotspotMarker
            position={
              vehicleType === 'scooter'
                ? [-0.45, 1.05, 0.42]
                : [0.95, 0.85, 0.55]
            }
            label="Hood · Service Cost"
            active={activeHotspot === 'hood'}
            onClick={() => onHotspotSelect('hood')}
          />
          <HotspotMarker
            position={
              vehicleType === 'scooter'
                ? [-0.95, 0.65, 0]
                : [-1.42, 0.58, 0]
            }
            label="Plate · Fine Tracer"
            active={activeHotspot === 'plate'}
            onClick={() => onHotspotSelect('plate')}
          />

          <OrbitControls
            enablePan={false}
            minDistance={2.8}
            maxDistance={6.6}
            maxPolarAngle={Math.PI / 2.05}
          />
        </Canvas>
      </div>

      {/* Bottom quick zone buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-card px-3 py-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: 'windshield', label: 'Windshield (PUC)', icon: FileCheck2 },
              { key: 'hood', label: 'Hood (Cost)', icon: Wrench },
              { key: 'plate', label: 'Plate (Fines)', icon: Calendar },
            ] as const
          ).map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => onHotspotSelect(key)}
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
                activeHotspot === key
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
              )}
            >
              <Icon className="size-3" />
              {label}
            </button>
          ))}
        </div>
        <span className="hidden text-[11px] text-muted-foreground sm:inline">
          Click vehicle to bounce · Drag to orbit
        </span>
      </div>
    </div>
  )
}

export default FleetInspector3D

