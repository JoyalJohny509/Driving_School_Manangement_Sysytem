import { useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import { Car } from 'lucide-react'
import type { Group } from 'three'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import {
  ProceduralCar,
  ProceduralScooter,
  useVehicleThemeTokens,
  type VehicleThemeTokens,
} from './ProceduralVehicles'

export interface SkillZoneScore {
  id: 'hill_start' | 'reverse_parking' | 'steering_signs'
  label: string
  /** Score out of 5 from instructor lesson_notes */
  score: number
  instructorNote: string
}

interface SkillTrack3DProps {
  vehicleType?: 'car' | 'scooter'
  assignedTestCar?: string
  zones?: SkillZoneScore[]
  className?: string
}

const DEFAULT_ZONES: SkillZoneScore[] = [
  {
    id: 'hill_start',
    label: 'Hill-Start Ramp',
    score: 2.8,
    instructorNote:
      'Practice clutch bite-point hold without rollback on steeper inclines.',
  },
  {
    id: 'reverse_parking',
    label: 'Reverse Parking Bay',
    score: 3.6,
    instructorNote:
      'Good alignment entering bay; double-check left mirror before straightening.',
  },
  {
    id: 'steering_signs',
    label: 'Steering & Road Signs',
    score: 4.5,
    instructorNote:
      'Smooth lane changes and prompt recognition of mandatory & warning signs.',
  },
]

function getScoreColor(score: number, tokens: VehicleThemeTokens): string {
  if (score >= 4) return tokens.statusReady
  if (score >= 3) return tokens.statusWarning
  return tokens.statusConflict
}

function getScoreBadge(score: number): 'success' | 'warning' | 'destructive' {
  if (score >= 4) return 'success'
  if (score >= 3) return 'warning'
  return 'destructive'
}

function OrangeCone({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.03, 0]}>
        <boxGeometry args={[0.18, 0.06, 0.18]} />
        <meshStandardMaterial color="#18181B" />
      </mesh>
      <mesh position={[0, 0.18, 0]} castShadow>
        <coneGeometry args={[0.08, 0.26, 12]} />
        <meshStandardMaterial color="#F97316" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.17, 0]}>
        <cylinderGeometry args={[0.045, 0.06, 0.05, 12]} />
        <meshStandardMaterial color="#FFFFFF" />
      </mesh>
    </group>
  )
}

function AnimatedScooter({
  tokens,
  accentColor,
}: {
  tokens: VehicleThemeTokens
  accentColor: string
}) {
  const ref = useRef<Group>(null)
  useFrame((state) => {
    if (!ref.current) return
    const t = state.clock.getElapsedTime() * 0.65
    const x = Math.sin(t) * 1.9
    const z = Math.sin(t) * Math.cos(t) * 1.9
    const dx = Math.cos(t) * 1.9
    const dz = Math.cos(2 * t) * 1.9
    ref.current.position.set(x, 0, z)
    ref.current.rotation.y = Math.atan2(-dz, dx)
  })
  return (
    <group ref={ref}>
      <ProceduralScooter
        tokens={tokens}
        scale={0.58}
        accentColor={accentColor}
        lightsOn
      />
    </group>
  )
}

function ZoneMarker({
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
    <Html position={position} center distanceFactor={8}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onClick()
        }}
        className={cn(
          'rounded-full border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap shadow-sm transition-transform hover:scale-105',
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

export function SkillTrack3D({
  vehicleType = 'car',
  assignedTestCar = 'KA-01-MN-4100 (Swift Dual-Control)',
  zones = DEFAULT_ZONES,
  className,
}: SkillTrack3DProps) {
  const tokens = useVehicleThemeTokens()
  const [selectedId, setSelectedId] = useState<SkillZoneScore['id']>(
    zones[0]?.id ?? 'hill_start'
  )

  const zoneMap = useMemo(() => {
    const map: Record<SkillZoneScore['id'], SkillZoneScore> = {
      hill_start: DEFAULT_ZONES[0],
      reverse_parking: DEFAULT_ZONES[1],
      steering_signs: DEFAULT_ZONES[2],
    }
    for (const z of zones) map[z.id] = z
    return map
  }, [zones])

  const activeZone = zoneMap[selectedId] ?? DEFAULT_ZONES[0]
  const hillColor = getScoreColor(zoneMap.hill_start.score, tokens)
  const parkColor = getScoreColor(zoneMap.reverse_parking.score, tokens)
  const steerColor = getScoreColor(zoneMap.steering_signs.score, tokens)

  const scooterCones: Array<[number, number, number]> = useMemo(
    () => [
      [-1.05, 0, 0],
      [1.05, 0, 0],
      [-2.25, 0, -0.65],
      [-2.25, 0, 0.65],
      [2.25, 0, -0.65],
      [2.25, 0, 0.65],
    ],
    []
  )

  return (
    <div className={cn('space-y-3', className)}>
      <div className="relative flex h-[300px] flex-col overflow-hidden rounded-2xl border bg-muted/60">
        {/* Top Overlay Badges */}
        <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2">
          <Badge variant="default">
            {vehicleType === 'scooter'
              ? 'Figure-8 Cone Track'
              : 'FirstGear Skill Yard'}
          </Badge>
          <Badge variant="outline" className="gap-1 bg-card font-mono text-[11px]">
            <Car className="size-3 text-accent-blue" />
            RTO Test Car: {assignedTestCar}
          </Badge>
        </div>

        {/* Canvas */}
        <div className="min-h-0 flex-1">
          <Canvas shadows camera={{ position: [0.4, 4.1, 5.4], fov: 38 }}>
            <color attach="background" args={[tokens.muted]} />
            <ambientLight intensity={0.9} />
            <directionalLight position={[5, 8, 5]} intensity={1.15} castShadow />

            {/* Ground Pad */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
              <planeGeometry args={[9, 6]} />
              <meshStandardMaterial color={tokens.muted} roughness={0.95} />
            </mesh>

            {vehicleType === 'scooter' ? (
              <group>
                {/* Figure-8 Asphalt Loops */}
                <mesh position={[-1.02, -0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[0.7, 1.32, 48]} />
                  <meshStandardMaterial color="#1F242A" roughness={0.9} />
                </mesh>
                <mesh position={[1.02, -0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[0.7, 1.32, 48]} />
                  <meshStandardMaterial color="#1F242A" roughness={0.9} />
                </mesh>
                {scooterCones.map((pos, idx) => (
                  <OrangeCone key={idx} position={pos} />
                ))}
                <AnimatedScooter tokens={tokens} accentColor={steerColor} />
                <ZoneMarker
                  position={[-1.1, 0.85, 0]}
                  label={`Balance ${zoneMap.steering_signs.score.toFixed(1)}`}
                  active={selectedId === 'steering_signs'}
                  onClick={() => setSelectedId('steering_signs')}
                />
                <ZoneMarker
                  position={[1.1, 0.85, 0]}
                  label={`Figure-8 ${zoneMap.reverse_parking.score.toFixed(1)}`}
                  active={selectedId === 'reverse_parking'}
                  onClick={() => setSelectedId('reverse_parking')}
                />
              </group>
            ) : (
              <group>
                {/* Zone 1: Hill-Start Ramp (Left) */}
                <group
                  position={[-2.05, 0, 0]}
                  onClick={(e) => {
                    e.stopPropagation()
                    setSelectedId('hill_start')
                  }}
                >
                  <mesh position={[0, 0.2, 0]} rotation={[0, 0, 0.22]} castShadow>
                    <boxGeometry args={[1.6, 0.14, 1.3]} />
                    <meshStandardMaterial color={hillColor} roughness={0.65} />
                  </mesh>
                  <mesh position={[0.72, 0.22, 0]}>
                    <boxGeometry args={[0.45, 0.44, 1.3]} />
                    <meshStandardMaterial color="#2C3138" roughness={0.85} />
                  </mesh>
                  <ZoneMarker
                    position={[0, 1.0, 0]}
                    label={`Hill Start ${zoneMap.hill_start.score.toFixed(1)}`}
                    active={selectedId === 'hill_start'}
                    onClick={() => setSelectedId('hill_start')}
                  />
                </group>

                {/* Zone 2: Steering & Road-Signs Lane (Center) */}
                <group
                  position={[0, 0, 0.5]}
                  onClick={(e) => {
                    e.stopPropagation()
                    setSelectedId('steering_signs')
                  }}
                >
                  <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <planeGeometry args={[1.95, 2.2]} />
                    <meshStandardMaterial color="#1F242A" roughness={0.85} />
                  </mesh>
                  <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <planeGeometry args={[1.75, 0.08]} />
                    <meshBasicMaterial color={steerColor} />
                  </mesh>
                  {/* Mini Stop Sign post */}
                  <mesh position={[0.68, 0.42, -0.78]}>
                    <cylinderGeometry args={[0.03, 0.03, 0.84, 8]} />
                    <meshStandardMaterial color="#525866" />
                  </mesh>
                  <mesh position={[0.68, 0.86, -0.78]}>
                    <cylinderGeometry args={[0.16, 0.16, 0.04, 8]} />
                    <meshStandardMaterial color={tokens.statusConflict} />
                  </mesh>
                  <ProceduralCar
                    tokens={tokens}
                    scale={0.44}
                    position={[-0.1, 0, 0.15]}
                    accentColor={steerColor}
                    spinWheels={false}
                  />
                  <ZoneMarker
                    position={[0, 1.15, -0.4]}
                    label={`Signs & Steering ${zoneMap.steering_signs.score.toFixed(1)}`}
                    active={selectedId === 'steering_signs'}
                    onClick={() => setSelectedId('steering_signs')}
                  />
                </group>

                {/* Zone 3: Reverse Parking Bay (Right) */}
                <group
                  position={[2.05, 0, -0.15]}
                  onClick={(e) => {
                    e.stopPropagation()
                    setSelectedId('reverse_parking')
                  }}
                >
                  <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <planeGeometry args={[1.45, 2.15]} />
                    <meshStandardMaterial color={parkColor} roughness={0.7} />
                  </mesh>
                  <OrangeCone position={[-0.62, 0, -0.92]} />
                  <OrangeCone position={[0.62, 0, -0.92]} />
                  <OrangeCone position={[-0.62, 0, 0.92]} />
                  <OrangeCone position={[0.62, 0, 0.92]} />
                  <ZoneMarker
                    position={[0, 1.0, 0]}
                    label={`Reverse Bay ${zoneMap.reverse_parking.score.toFixed(1)}`}
                    active={selectedId === 'reverse_parking'}
                    onClick={() => setSelectedId('reverse_parking')}
                  />
                </group>
              </group>
            )}

            <OrbitControls
              enablePan={false}
              minDistance={3.6}
              maxDistance={9.2}
              maxPolarAngle={Math.PI / 2.15}
            />
          </Canvas>
        </div>
      </div>

      {/* Clickable Instructor Handover Notes */}
      <div className="grid gap-2 sm:grid-cols-3">
        {zones.map((zone) => {
          const isSelected = activeZone.id === zone.id
          return (
            <button
              key={zone.id}
              type="button"
              onClick={() => setSelectedId(zone.id)}
              className={cn(
                'rounded-xl border p-3 text-left transition-colors',
                isSelected
                  ? 'border-primary bg-card shadow-xs'
                  : 'border-border bg-muted/40 hover:bg-card'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">{zone.label}</span>
                <Badge variant={getScoreBadge(zone.score)}>
                  {zone.score.toFixed(1)}/5
                </Badge>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                {zone.instructorNote}
              </p>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default SkillTrack3D

