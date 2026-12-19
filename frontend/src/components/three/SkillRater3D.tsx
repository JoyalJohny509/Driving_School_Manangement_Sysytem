import { useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Html } from '@react-three/drei'
import { MathUtils, Vector3, type Group } from 'three'
import { cn } from '@/lib/utils'
import {
  ProceduralCar,
  useVehicleThemeTokens,
  type VehicleThemeTokens,
} from './ProceduralVehicles'

export type SkillKey =
  | 'Steering'
  | 'Clutch & Gear'
  | 'Hill Start'
  | 'Reverse Parking'

export type SkillGrade = 'good' | 'practice' | 'weak'

const NEXT_GRADE: Record<SkillGrade, SkillGrade> = {
  good: 'practice',
  practice: 'weak',
  weak: 'good',
}

function gradeColor(grade: SkillGrade, tokens: VehicleThemeTokens): string {
  if (grade === 'good') return tokens.statusReady
  if (grade === 'practice') return tokens.statusWarning
  return tokens.statusConflict
}

function gradeShort(grade: SkillGrade): string {
  if (grade === 'good') return 'Good'
  if (grade === 'practice') return 'Practice'
  return 'Weak'
}

interface SkillRater3DProps {
  grades: Record<SkillKey, SkillGrade>
  onCycleSkill: (skill: SkillKey) => void
  className?: string
}

function CameraIdle() {
  const target = useRef(new Vector3(0, 0.45, 0))
  const desiredPos = useRef(new Vector3(3.1, 2.05, 3.25))
  useFrame((state) => {
    state.camera.position.lerp(desiredPos.current, 0.08)
    state.camera.lookAt(target.current)
  })
  return null
}

function ClickZone({
  position,
  args,
  color,
  label,
  grade,
  onClick,
}: {
  position: [number, number, number]
  args: [number, number, number]
  color: string
  label: string
  grade: SkillGrade
  onClick: () => void
}) {
  const meshRef = useRef<Group>(null)
  useFrame(() => {
    if (meshRef.current) {
      meshRef.current.scale.y = MathUtils.lerp(meshRef.current.scale.y, 1, 0.15)
    }
  })

  return (
    <group
      ref={meshRef}
      position={position}
      onClick={(e) => {
        e.stopPropagation()
        if (meshRef.current) meshRef.current.scale.y = 1.25
        onClick()
      }}
    >
      <mesh>
        <boxGeometry args={args} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.35}
          roughness={0.45}
          metalness={0.1}
          transparent
          opacity={0.78}
        />
      </mesh>
      <Html position={[0, args[1] / 2 + 0.28, 0]} center distanceFactor={6}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onClick()
          }}
          className="rounded-full border border-border bg-card/95 px-2 py-0.5 text-[10px] font-medium whitespace-nowrap text-foreground shadow-xs backdrop-blur-xs transition-transform hover:scale-105"
        >
          <span
            className="mr-1 inline-block size-1.5 rounded-full align-middle"
            style={{ backgroundColor: color }}
          />
          {label}: {gradeShort(grade)}
        </button>
      </Html>
    </group>
  )
}

export function SkillRater3D({
  grades,
  onCycleSkill,
  className,
}: SkillRater3DProps) {
  const tokens = useVehicleThemeTokens()

  return (
    <div className={cn('h-[210px] w-full', className)}>
      <Canvas
        gl={{ alpha: true, antialias: true }}
        camera={{ position: [3.1, 2.05, 3.25], fov: 35 }}
      >
        <CameraIdle />
        <ambientLight intensity={0.95} />
        <directionalLight position={[5, 8, 4]} intensity={1.1} />
        <directionalLight position={[-4, 3, -3]} intensity={0.4} />

        {/* Matte Neutral Car Base */}
        <ProceduralCar
          tokens={tokens}
          bodyColor="#27272A"
          accentColor={tokens.accentBlue}
          spinWheels={false}
          position={[0, 0.02, 0]}
        />

        {/* 4 Interactive Skill Zones */}
        {/* 1. Steering / Cabin */}
        <ClickZone
          position={[-0.1, 1.12, 0]}
          args={[0.92, 0.14, 0.85]}
          color={gradeColor(grades.Steering, tokens)}
          label="Steering"
          grade={grades.Steering}
          onClick={() => onCycleSkill('Steering')}
        />

        {/* 2. Front Hood / Pedals (Clutch & Gear) */}
        <ClickZone
          position={[0.88, 0.72, 0]}
          args={[0.68, 0.1, 0.92]}
          color={gradeColor(grades['Clutch & Gear'], tokens)}
          label="Clutch"
          grade={grades['Clutch & Gear']}
          onClick={() => onCycleSkill('Clutch & Gear')}
        />

        {/* 3. Hill Ramp under wheels */}
        <ClickZone
          position={[0, -0.02, 0.72]}
          args={[1.8, 0.08, 0.34]}
          color={gradeColor(grades['Hill Start'], tokens)}
          label="Hill Start"
          grade={grades['Hill Start']}
          onClick={() => onCycleSkill('Hill Start')}
        />

        {/* 4. Rear Bumper (Reverse Parking) */}
        <ClickZone
          position={[-1.24, 0.48, 0]}
          args={[0.28, 0.24, 1.1]}
          color={gradeColor(grades['Reverse Parking'], tokens)}
          label="Reverse"
          grade={grades['Reverse Parking']}
          onClick={() => onCycleSkill('Reverse Parking')}
        />

        <ContactShadows
          position={[0, -0.01, 0]}
          opacity={0.32}
          scale={7}
          blur={2.4}
          far={4}
        />
      </Canvas>
    </div>
  )
}

export { NEXT_GRADE }
export default SkillRater3D

