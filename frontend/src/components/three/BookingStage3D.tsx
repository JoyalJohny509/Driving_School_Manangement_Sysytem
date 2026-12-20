import React, { useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import { AlertTriangle, Car, Moon, Sun, Sunrise } from 'lucide-react'
import type { Group } from 'three'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import {
  ProceduralCar,
  ProceduralScooter,
  useVehicleThemeTokens,
  type VehicleThemeTokens,
} from './ProceduralVehicles'

class CanvasErrorBoundary extends React.Component<
  { children: React.ReactNode; fallbackLabel: string },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode; fallbackLabel: string }) {
    super(props)
    this.state = { hasError: false }
  }
  static getDerivedStateFromError() {
    return { hasError: true }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-2 rounded-lg bg-muted/40 p-4 text-center text-xs text-muted-foreground">
          <Car className="size-6 opacity-60" />
          <span>{this.props.fallbackLabel}</span>
        </div>
      )
    }
    return this.props.children
  }
}

export type TimeOfDayPreset = 'morning' | 'midday' | 'evening'

interface BookingStage3DProps {
  vehicleType?: 'car' | 'scooter' | 'both'
  timeOfDay?: TimeOfDayPreset
  homePickup?: boolean
  conflict?: boolean
  label?: string
  compact?: boolean
  hideOverlays?: boolean
  className?: string
}

function HomePickupPin({ color }: { color: string }) {
  const pinRef = useRef<Group>(null)
  const ringRef = useRef<Group>(null)

  useFrame((state) => {
    const t = state.clock.getElapsedTime()
    if (pinRef.current) {
      pinRef.current.position.y = 0.85 + Math.sin(t * 3.2) * 0.12
    }
    if (ringRef.current) {
      const pulse = 1 + ((t * 1.1) % 1) * 0.9
      ringRef.current.scale.set(pulse, pulse, 1)
    }
  })

  return (
    <group position={[-1.58, 0, 1.14]}>
      {/* Expanding curbside GPS ring */}
      <group ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <mesh>
          <ringGeometry args={[0.18, 0.25, 32]} />
          <meshBasicMaterial color={color} transparent opacity={0.8} />
        </mesh>
      </group>
      {/* Solid anchor dot */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.022, 0]}>
        <circleGeometry args={[0.12, 24]} />
        <meshBasicMaterial color={color} />
      </mesh>
      {/* Floating pin head + stem */}
      <group ref={pinRef} position={[0, 0.85, 0]}>
        <mesh position={[0, -0.26, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.13, 0.34, 16]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.45} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.2, 20, 20]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.08, 12, 12]} />
          <meshBasicMaterial color="#FFFFFF" />
        </mesh>
      </group>
    </group>
  )
}

function getLightingPreset(
  timeOfDay: TimeOfDayPreset,
  tokens: VehicleThemeTokens
) {
  if (timeOfDay === 'morning') {
    return {
      bg: '#EAECEF',
      ambient: 0.72,
      sunIntensity: 1.05,
      sunColor: '#FFE0B2',
      sunPos: [6, 3.2, 4] as [number, number, number],
      lightsOn: true,
      ringColor: tokens.statusWarning,
      label: '6–9 AM',
    }
  }
  if (timeOfDay === 'evening') {
    return {
      bg: '#111318',
      ambient: 0.34,
      sunIntensity: 0.55,
      sunColor: '#FF9E64',
      sunPos: [-6, 2.2, 3] as [number, number, number],
      lightsOn: true,
      ringColor: tokens.accentBlue,
      label: '6–8 PM',
    }
  }
  return {
    bg: tokens.muted,
    ambient: 0.92,
    sunIntensity: 1.25,
    sunColor: '#FFFFFF',
    sunPos: [4, 7, 4] as [number, number, number],
    lightsOn: false,
    ringColor: tokens.statusReady,
    label: 'Midday',
  }
}

function TurntableGroup({
  children,
  spin = true,
}: {
  children: React.ReactNode
  spin?: boolean
}) {
  const ref = useRef<Group>(null)
  useFrame((_, delta) => {
    if (ref.current && spin) {
      ref.current.rotation.y += delta * 0.22
    }
  })
  return <group ref={ref}>{children}</group>
}

export function BookingStage3D({
  vehicleType = 'car',
  timeOfDay = 'midday',
  homePickup = false,
  conflict = false,
  label,
  compact = false,
  hideOverlays = false,
  className,
}: BookingStage3DProps) {
  const tokens = useVehicleThemeTokens()
  const preset = getLightingPreset(timeOfDay, tokens)
  const isEvening = timeOfDay === 'evening'

  return (
    <div
      className={cn(
        'relative flex flex-col overflow-hidden',
        compact ? 'h-[240px]' : 'h-[400px] lg:h-[480px]',
        className
      )}
    >
      {/* Overlay status pills */}
      {!hideOverlays && <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2">
        <Badge
          variant={
            conflict ? 'destructive' : isEvening ? 'default' : 'secondary'
          }
          className="gap-1.5"
        >
          {conflict ? (
            <>
              <AlertTriangle className="size-3" />
              409 SLOT_TAKEN
            </>
          ) : timeOfDay === 'morning' ? (
            <>
              <Sunrise className="size-3" />
              {preset.label}
            </>
          ) : timeOfDay === 'evening' ? (
            <>
              <Moon className="size-3" />
              {preset.label}
            </>
          ) : (
            <>
              <Sun className="size-3" />
              {preset.label}
            </>
          )}
        </Badge>
        {homePickup && (
          <Badge className="gap-1 bg-accent-blue text-white">
            Home Pick-up
          </Badge>
        )}
        {label && (
          <Badge variant="outline" className="bg-card/90 font-mono text-foreground">
            {label}
          </Badge>
        )}
      </div>}

      {/* Bottom hint */}
      {!hideOverlays && <div className="pointer-events-none absolute right-3 bottom-3 z-10 rounded-full bg-card/85 px-2.5 py-1 text-[11px] font-medium text-muted-foreground backdrop-blur-xs">
        Click vehicle to bounce &amp; flash {'\u00b7'} Drag to orbit
      </div>}

      <div className="min-h-0 flex-1">
        <CanvasErrorBoundary fallbackLabel="3D vehicle preview unavailable on this device">
          <Canvas
            gl={{ alpha: true, antialias: true }}
            camera={{ position: vehicleType === 'both' ? [0.2, 2.35, 6.2] : [3.4, 2.0, 3.8], fov: 35 }}
          >
            <ambientLight intensity={preset.ambient} />
            <hemisphereLight args={['#F8FAFC', '#CBD5E1', 0.65]} />
            <directionalLight
              position={preset.sunPos}
              intensity={preset.sunIntensity}
              color={preset.sunColor}
            />
            <directionalLight position={[-3, 4, -3]} intensity={0.4} />

            <TurntableGroup spin={vehicleType === 'both'}>
              {vehicleType === 'both' ? (
                <group>
                  <group position={[-0.95, 0, 0]} scale={0.88}>
                    <ProceduralCar
                      tokens={tokens}
                      bodyColor={isEvening ? '#CBD5E1' : '#FFFFFF'}
                      accentColor={conflict ? tokens.statusConflict : tokens.accentBlue}
                      lightsOn={preset.lightsOn}
                      hazardMode={conflict ? 'red' : 'off'}
                      shake={conflict}
                      spinWheels={false}
                    />
                  </group>
                  <group position={[1.45, 0, 0.25]} scale={0.98}>
                    <ProceduralScooter
                      tokens={tokens}
                      bodyColor={isEvening ? '#94A3B8' : '#CBD5E1'}
                      accentColor={conflict ? tokens.statusConflict : tokens.accentBlue}
                      lightsOn={preset.lightsOn}
                      hazardMode={conflict ? 'red' : 'off'}
                      shake={conflict}
                      spinWheels={false}
                    />
                  </group>
                </group>
              ) : vehicleType === 'scooter' ? (
                <ProceduralScooter
                  tokens={tokens}
                  bodyColor={isEvening ? '#94A3B8' : '#CBD5E1'}
                  accentColor={conflict ? tokens.statusConflict : tokens.accentBlue}
                  lightsOn={preset.lightsOn}
                  hazardMode={conflict ? 'red' : 'off'}
                  shake={conflict}
                  spinWheels={false}
                />
              ) : (
                <ProceduralCar
                  tokens={tokens}
                  bodyColor={isEvening ? '#94A3B8' : '#CBD5E1'}
                  accentColor={conflict ? tokens.statusConflict : tokens.accentBlue}
                  lightsOn={preset.lightsOn}
                  hazardMode={conflict ? 'red' : 'off'}
                  shake={conflict}
                  spinWheels={false}
                />
              )}
            </TurntableGroup>

            {/* Home Pick-up curbside GPS pin */}
            {homePickup && <HomePickupPin color={tokens.accentBlue} />}

            <ContactShadows
              position={[0, -0.01, 0]}
              opacity={isEvening ? 0.35 : 0.24}
              scale={7.5}
              blur={2.4}
              far={4}
            />

            <OrbitControls
              enablePan={false}
              enableZoom={false}
              maxPolarAngle={Math.PI / 2.08}
            />
          </Canvas>
        </CanvasErrorBoundary>
      </div>
    </div>
  )
}

export default BookingStage3D

