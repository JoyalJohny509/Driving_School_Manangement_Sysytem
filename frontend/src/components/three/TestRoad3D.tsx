import { useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Html } from '@react-three/drei'
import { MathUtils, Vector3, type Group } from 'three'
import { cn } from '@/lib/utils'
import {
  ProceduralCar,
  ProceduralScooter,
  useVehicleThemeTokens,
  type VehicleThemeTokens,
} from './ProceduralVehicles'

interface TestRoadCone {
  label: string
  score: number
}

interface TestRoad3DProps {
  vehicleType?: 'car' | 'scooter'
  completedLessons?: number
  totalLessons?: number
  daysUntilTest?: number
  vehiclePlate?: string
  cones?: TestRoadCone[]
  className?: string
}

const DEFAULT_CONES: TestRoadCone[] = [
  { label: 'Steering', score: 4.5 },
  { label: 'Clutch', score: 3.4 },
  { label: 'Hill Start', score: 2.6 },
  { label: 'Reverse', score: 4.2 },
]

function coneColor(score: number, tokens: VehicleThemeTokens): string {
  if (score >= 4) return tokens.statusReady
  if (score >= 3) return tokens.statusWarning
  return tokens.statusConflict
}

function CameraFrame() {
  const pos = useRef(new Vector3(0.4, 2.55, 5.25))
  const target = useRef(new Vector3(0.1, 0.35, 0))
  useFrame((state) => {
    state.camera.position.lerp(pos.current, 0.08)
    state.camera.lookAt(target.current)
  })
  return null
}

function AdvancingVehicle({
  vehicleType,
  progress,
  tokens,
}: {
  vehicleType: 'car' | 'scooter'
  progress: number
  tokens: VehicleThemeTokens
}) {
  const ref = useRef<Group>(null)
  const targetX = -2.2 + Math.min(1, Math.max(0, progress)) * 4.0

  useFrame(() => {
    if (!ref.current) return
    ref.current.position.x = MathUtils.lerp(ref.current.position.x, targetX, 0.05)
  })

  return (
    <group ref={ref} position={[-2.2, 0, 0]}>
      {vehicleType === 'scooter' ? (
        <ProceduralScooter
          tokens={tokens}
          scale={0.65}
          bodyColor="#27272A"
          accentColor={tokens.accentBlue}
          spinWheels={false}
        />
      ) : (
        <ProceduralCar
          tokens={tokens}
          scale={0.58}
          bodyColor="#27272A"
          accentColor={tokens.accentBlue}
          spinWheels={false}
        />
      )}
    </group>
  )
}

export function TestRoad3D({
  vehicleType = 'car',
  completedLessons = 12,
  totalLessons = 20,
  daysUntilTest = 8,
  vehiclePlate = 'KA-03-DS-4410',
  cones = DEFAULT_CONES,
  className,
}: TestRoad3DProps) {
  const tokens = useVehicleThemeTokens()
  const progress = totalLessons > 0 ? completedLessons / totalLessons : 0

  return (
    <div className={cn('h-[240px] w-full', className)}>
      <Canvas
        gl={{ alpha: true, antialias: true }}
        camera={{ position: [0.4, 2.55, 5.25], fov: 35 }}
      >
        <CameraFrame />
        <ambientLight intensity={0.95} />
        <directionalLight position={[5, 8, 5]} intensity={1.15} />
        <directionalLight position={[-4, 3, -3]} intensity={0.35} />

        {/* Horizontal Studio Road Strip */}
        <mesh position={[0, -0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[6.4, 1.55]} />
          <meshStandardMaterial color="#27272A" roughness={0.85} />
        </mesh>
        {[-2.4, -1.2, 0, 1.2].map((x) => (
          <mesh
            key={x}
            position={[x, 0.002, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <planeGeometry args={[0.55, 0.06]} />
            <meshBasicMaterial color="#F4F4F5" />
          </mesh>
        ))}

        {/* Skill Cones Along Roadside */}
        {cones.map((c, idx) => {
          const x = -1.9 + idx * 1.15
          const col = coneColor(c.score, tokens)
          return (
            <group key={c.label} position={[x, 0, -1.02]}>
              <mesh position={[0, 0.03, 0]}>
                <boxGeometry args={[0.18, 0.06, 0.18]} />
                <meshStandardMaterial color="#27272A" />
              </mesh>
              <mesh position={[0, 0.18, 0]}>
                <coneGeometry args={[0.085, 0.28, 12]} />
                <meshStandardMaterial color={col} roughness={0.45} />
              </mesh>
              <Html position={[0, 0.52, 0]} center distanceFactor={7}>
                <span className="rounded-full border border-border bg-card/95 px-1.5 py-0.5 text-[9px] font-medium whitespace-nowrap text-foreground shadow-xs">
                  {c.label}
                </span>
              </Html>
            </group>
          )
        })}

        {/* RTO Finish Gate */}
        <group position={[2.65, 0, 0]}>
          <mesh position={[0, 0.72, -0.78]}>
            <boxGeometry args={[0.12, 1.44, 0.12]} />
            <meshStandardMaterial
              color={daysUntilTest <= 0 ? tokens.statusReady : tokens.statusWarning}
              roughness={0.45}
            />
          </mesh>
          <mesh position={[0, 0.72, 0.78]}>
            <boxGeometry args={[0.12, 1.44, 0.12]} />
            <meshStandardMaterial
              color={daysUntilTest <= 0 ? tokens.statusReady : tokens.statusWarning}
              roughness={0.45}
            />
          </mesh>
          <mesh position={[0, 1.46, 0]}>
            <boxGeometry args={[0.16, 0.2, 1.72]} />
            <meshStandardMaterial
              color={daysUntilTest <= 0 ? tokens.statusReady : tokens.statusWarning}
              roughness={0.45}
            />
          </mesh>
          <Html position={[0, 1.82, 0]} center distanceFactor={7}>
            <span className="rounded-full border border-border bg-card/95 px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap text-foreground shadow-xs tabular-nums">
              RTO Gate · {daysUntilTest <= 0 ? 'Eligible' : `${daysUntilTest}d left`}
            </span>
          </Html>
        </group>

        {/* Learner's Assigned Test-Day Vehicle */}
        <AdvancingVehicle
          vehicleType={vehicleType}
          progress={progress}
          tokens={tokens}
        />

        {/* Plate label floating subtly at bottom-left */}
        <Html position={[-2.15, -0.25, 1.05]} center distanceFactor={8}>
          <span className="font-mono text-[10px] font-medium text-muted-foreground tabular-nums">
            {vehiclePlate} · {completedLessons}/{totalLessons}
          </span>
        </Html>

        <ContactShadows
          position={[0, -0.01, 0]}
          opacity={0.28}
          scale={8.5}
          blur={2.6}
          far={4}
        />
      </Canvas>
    </div>
  )
}

export default TestRoad3D

