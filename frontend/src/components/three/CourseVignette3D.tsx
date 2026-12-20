import { useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Html } from '@react-three/drei'
import { Vector3, type Group } from 'three'
import { cn } from '@/lib/utils'
import {
  ProceduralCar,
  ProceduralScooter,
  useVehicleThemeTokens,
} from './ProceduralVehicles'

export type VignetteCourseKey =
  | 'CRS-2W-8'
  | 'CRS-CAR-20'
  | 'CRS-CAR-10'
  | 'CRS-2W-10'
  | string

interface CourseVignette3DProps {
  courseId: VignetteCourseKey
  vehicleType?: 'car' | 'two-wheeler'
  courseName?: string
  className?: string
}

function IdleFloat({ children }: { children: React.ReactNode }) {
  const ref = useRef<Group>(null)
  useFrame((state) => {
    if (!ref.current) return
    const t = state.clock.getElapsedTime()
    ref.current.rotation.y = Math.sin(t * 0.45) * 0.16
  })
  return <group ref={ref}>{children}</group>
}

function CameraSettle() {
  const target = useRef(new Vector3(0, 0.52, 0))
  const pos = useRef(new Vector3(3.15, 1.95, 3.35))
  useFrame((state) => {
    state.camera.position.lerp(pos.current, 0.08)
    state.camera.lookAt(target.current)
  })
  return null
}

function PickupPin({ color }: { color: string }) {
  const ref = useRef<Group>(null)
  useFrame((state) => {
    if (!ref.current) return
    ref.current.position.y = 0.8 + Math.sin(state.clock.getElapsedTime() * 3) * 0.08
  })
  return (
    <group position={[1.38, 0, 0.85]}>
      <group ref={ref} position={[0, 0.8, 0]}>
        <mesh position={[0, -0.22, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.11, 0.28, 12]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.4} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.16, 16, 16]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.5} />
        </mesh>
      </group>
    </group>
  )
}

export function CourseVignette3D({
  courseId,
  vehicleType,
  courseName,
  className,
}: CourseVignette3DProps) {
  const tokens = useVehicleThemeTokens()

  const lowerName = (courseName ?? '').toLowerCase()
  const isScooter =
    courseId === 'CRS-2W-8' ||
    vehicleType === 'two-wheeler' ||
    lowerName.includes('scooter') ||
    lowerName.includes('two-wheeler')
  const isCarLicence =
    courseId === 'CRS-CAR-10' ||
    lowerName.includes('licence') ||
    lowerName.includes('rto')
  const isRefresher =
    courseId === 'CRS-2W-10' || lowerName.includes('refresher')
  const isCarLearner = !isScooter && !isCarLicence && !isRefresher

  return (
    <div className={cn('h-[210px] w-full', className)}>
      <Canvas
        gl={{ alpha: true, antialias: true }}
        camera={{ position: [3.15, 1.95, 3.35], fov: 35 }}
      >
        <CameraSettle />
        <ambientLight intensity={0.95} />
        <directionalLight position={[5, 8, 4]} intensity={1.15} />
        <directionalLight position={[-4, 3, -3]} intensity={0.4} />

        <IdleFloat>
          {isScooter ? (
            <group>
              <ProceduralScooter
                tokens={tokens}
                bodyColor="#27272A"
                accentColor={tokens.accentBlue}
                spinWheels={false}
              />
              {/* Miniature Road Sign */}
              <group position={[1.15, 0, -0.5]}>
                <mesh position={[0, 0.55, 0]}>
                  <cylinderGeometry args={[0.03, 0.03, 1.1, 8]} />
                  <meshStandardMaterial color="#71717A" />
                </mesh>
                <mesh position={[0, 1.18, 0]} rotation={[0, Math.PI / 4, 0]}>
                  <cylinderGeometry args={[0.24, 0.24, 0.04, 3]} />
                  <meshStandardMaterial color={tokens.statusWarning} />
                </mesh>
              </group>
            </group>
          ) : (
            <group>
              <ProceduralCar
                tokens={tokens}
                bodyColor="#27272A"
                accentColor={tokens.accentBlue}
                spinWheels={false}
              />

              {/* Car Learner: Dual-Control Safety Brake Callout + Home Pick-up Pin */}
              {isCarLearner && (
                <>
                  <PickupPin color={tokens.accentBlue} />
                  <Html position={[0.45, 0.72, 0.85]} center distanceFactor={6}>
                    <span className="rounded-full border border-status-info-border bg-card/95 px-2 py-0.5 text-[10px] font-medium whitespace-nowrap text-status-info-foreground shadow-xs">
                      Dual Safety Brake + Home Pick-up
                    </span>
                  </Html>
                </>
              )}

              {/* Car + Licence: Miniature RTO Test Arch */}
              {isCarLicence && (
                <group position={[1.55, 0, 0]}>
                  <mesh position={[0, 0.85, -0.82]}>
                    <boxGeometry args={[0.14, 1.7, 0.14]} />
                    <meshStandardMaterial color={tokens.statusReady} roughness={0.45} />
                  </mesh>
                  <mesh position={[0, 0.85, 0.82]}>
                    <boxGeometry args={[0.14, 1.7, 0.14]} />
                    <meshStandardMaterial color={tokens.statusReady} roughness={0.45} />
                  </mesh>
                  <mesh position={[0, 1.72, 0]}>
                    <boxGeometry args={[0.18, 0.22, 1.82]} />
                    <meshStandardMaterial color={tokens.statusReady} roughness={0.45} />
                  </mesh>
                </group>
              )}

              {/* Refresher: Open Road Strip */}
              {isRefresher && (
                <group position={[0, -0.005, 0]}>
                  <mesh rotation={[-Math.PI / 2, 0, 0]}>
                    <planeGeometry args={[4.4, 1.65]} />
                    <meshStandardMaterial color="#3F3F46" roughness={0.88} />
                  </mesh>
                  {[-1.4, -0.45, 0.45, 1.4].map((x) => (
                    <mesh
                      key={x}
                      position={[x, 0.002, 0]}
                      rotation={[-Math.PI / 2, 0, 0]}
                    >
                      <planeGeometry args={[0.45, 0.06]} />
                      <meshBasicMaterial color="#F4F4F5" />
                    </mesh>
                  ))}
                </group>
              )}
            </group>
          )}
        </IdleFloat>

        <ContactShadows
          position={[0, -0.01, 0]}
          opacity={0.3}
          scale={7}
          blur={2.5}
          far={4}
        />
      </Canvas>
    </div>
  )
}

export default CourseVignette3D

