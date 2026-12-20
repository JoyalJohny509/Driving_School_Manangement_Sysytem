import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import { CanvasTexture, type Group, type MeshStandardMaterial } from 'three'

export interface VehicleThemeTokens {
  primary: string
  foreground: string
  card: string
  muted: string
  border: string
  accentBlue: string
  statusReady: string
  statusWarning: string
  statusConflict: string
}

const DEFAULT_TOKENS: VehicleThemeTokens = {
  primary: '#111315',
  foreground: '#111315',
  card: '#FFFFFF',
  muted: '#ECEEF2',
  border: '#E2E6EC',
  accentBlue: '#1D63ED',
  statusReady: '#059669',
  statusWarning: '#F59E0B',
  statusConflict: '#DC2626',
}

function createLearnerPlateTexture(bgColor: string, inkColor: string): CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = bgColor
  ctx.fillRect(0, 0, 128, 128)
  ctx.strokeStyle = inkColor
  ctx.lineWidth = 10
  ctx.strokeRect(8, 8, 112, 112)
  ctx.fillStyle = inkColor
  ctx.font = 'bold 92px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('L', 64, 70)
  const tex = new CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

export function readVehicleThemeTokens(): VehicleThemeTokens {
  if (typeof window === 'undefined') return DEFAULT_TOKENS
  const rootStyle = getComputedStyle(document.documentElement)
  const probe = document.createElement('div')
  probe.style.display = 'none'
  document.body.appendChild(probe)

  const resolve = (cssVar: string, fallback: string) => {
    const raw = rootStyle.getPropertyValue(cssVar).trim() || fallback
    probe.style.color = ''
    probe.style.color = raw
    return getComputedStyle(probe).color || fallback
  }

  const tokens: VehicleThemeTokens = {
    primary: resolve('--primary', DEFAULT_TOKENS.primary),
    foreground: resolve('--foreground', DEFAULT_TOKENS.foreground),
    card: resolve('--card', DEFAULT_TOKENS.card),
    muted: resolve('--muted', DEFAULT_TOKENS.muted),
    border: resolve('--border', DEFAULT_TOKENS.border),
    accentBlue: resolve('--accent-blue', DEFAULT_TOKENS.accentBlue),
    statusReady: resolve('--status-ready', DEFAULT_TOKENS.statusReady),
    statusWarning: resolve('--status-warning', DEFAULT_TOKENS.statusWarning),
    statusConflict: resolve('--status-conflict', DEFAULT_TOKENS.statusConflict),
  }

  document.body.removeChild(probe)
  return tokens
}

export function useVehicleThemeTokens(): VehicleThemeTokens {
  const [tokens, setTokens] = useState<VehicleThemeTokens>(() =>
    readVehicleThemeTokens()
  )

  useEffect(() => {
    setTokens(readVehicleThemeTokens())
    const observer = new MutationObserver(() => {
      setTokens(readVehicleThemeTokens())
    })
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'style'],
    })
    return () => observer.disconnect()
  }, [])

  return tokens
}

export interface ProceduralVehicleProps {
  tokens: VehicleThemeTokens
  spinWheels?: boolean
  lightsOn?: boolean
  showLPlate?: boolean
  hazardMode?: 'off' | 'amber' | 'red'
  shake?: boolean
  bodyColor?: string
  accentColor?: string
  position?: [number, number, number]
  rotationY?: number
  scale?: number
}

/**
 * Stylized low-poly hatchback/sedan car with spinning wheels, headlights,
 * taillights, blinking hazard mode, conflict shake, and click-to-bounce.
 */
export function ProceduralCar({
  tokens,
  spinWheels = true,
  lightsOn = false,
  showLPlate = true,
  hazardMode = 'off',
  shake = false,
  bodyColor,
  accentColor,
  position = [0, 0, 0],
  rotationY = 0,
  scale = 1,
}: ProceduralVehicleProps) {
  const rootRef = useRef<Group>(null)
  const wheelRefs = useRef<Array<Group | null>>([])
  const lampRefs = useRef<Array<MeshStandardMaterial | null>>([])
  const bounceRef = useRef(0)
  const flashRef = useRef(0)

  const handleBounce = () => {
    bounceRef.current = 1
    flashRef.current = 1
  }

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime()

    if (spinWheels) {
      for (const w of wheelRefs.current) {
        if (w) w.rotation.z -= delta * 3.8
      }
    }

    if (bounceRef.current > 0) {
      bounceRef.current = Math.max(0, bounceRef.current - delta * 2.8)
    }
    if (flashRef.current > 0) {
      flashRef.current = Math.max(0, flashRef.current - delta * 2.2)
    }

    const blinkOn = hazardMode !== 'off' && Math.floor(t * 4) % 2 === 0
    const baseBoost = lightsOn || flashRef.current > 0.1
    for (const mat of lampRefs.current) {
      if (!mat) continue
      mat.emissiveIntensity = blinkOn ? 2.6 : baseBoost ? 1.9 : 0.3
    }

    if (rootRef.current) {
      const bounceY = Math.sin(bounceRef.current * Math.PI) * 0.28
      const shakeX = shake ? Math.sin(t * 48) * 0.065 : 0
      const shakeZ = shake ? Math.cos(t * 39) * 0.045 : 0
      rootRef.current.position.set(
        position[0] + shakeX,
        position[1] + bounceY,
        position[2] + shakeZ
      )
      rootRef.current.rotation.y = rotationY
      rootRef.current.rotation.z = Math.sin(bounceRef.current * Math.PI) * 0.06
    }
  })

  const hazardColor =
    hazardMode === 'red' ? tokens.statusConflict : tokens.statusWarning
  const paint = bodyColor ?? '#CBD5E1'

  const lPlateTex = useMemo(
    () => createLearnerPlateTexture(tokens.statusWarning, '#111315'),
    [tokens.statusWarning]
  )

  useEffect(() => {
    return () => {
      lPlateTex?.dispose()
    }
  }, [lPlateTex])

  return (
    <group
      ref={rootRef}
      position={position}
      rotation={[0, rotationY, 0]}
      scale={scale}
      onClick={(e) => {
        e.stopPropagation()
        handleBounce()
      }}
    >
      {/* Main Lower Body (Sleek Metallic Hatchback) */}
      <RoundedBox
        args={[2.6, 0.5, 1.24]}
        radius={0.14}
        smoothness={3}
        position={[0, 0.42, 0]}
        castShadow
      >
        <meshStandardMaterial color={paint} roughness={0.35} metalness={0.3} />
      </RoundedBox>

      {/* Subtle Hood Slope */}
      <RoundedBox
        args={[0.85, 0.14, 1.12]}
        radius={0.06}
        smoothness={2}
        position={[0.78, 0.66, 0]}
        rotation={[0, 0, -0.14]}
      >
        <meshStandardMaterial color={paint} roughness={0.32} metalness={0.32} />
      </RoundedBox>

      {/* Front Grille Strip */}
      <mesh position={[1.3, 0.36, 0]}>
        <boxGeometry args={[0.04, 0.14, 0.54]} />
        <meshStandardMaterial color="#334155" roughness={0.6} metalness={0.2} />
      </mesh>

      {/* Cabin Greenhouse */}
      <RoundedBox
        args={[1.34, 0.46, 1.06]}
        radius={0.14}
        smoothness={3}
        position={[-0.22, 0.85, 0]}
        castShadow
      >
        <meshStandardMaterial
          color="#E2E8F0"
          roughness={0.32}
          metalness={0.28}
        />
      </RoundedBox>

      {/* Sloped Front Windshield */}
      <mesh position={[0.42, 0.83, 0]} rotation={[0, 0, -0.46]}>
        <boxGeometry args={[0.08, 0.42, 0.94]} />
        <meshStandardMaterial
          color="#1E293B"
          roughness={0.1}
          metalness={0.65}
          opacity={0.86}
          transparent
        />
      </mesh>

      {/* Sloped Rear Windshield */}
      <mesh position={[-0.86, 0.83, 0]} rotation={[0, 0, 0.42]}>
        <boxGeometry args={[0.08, 0.38, 0.92]} />
        <meshStandardMaterial
          color="#1E293B"
          roughness={0.1}
          metalness={0.65}
          opacity={0.86}
          transparent
        />
      </mesh>

      {/* Side Tinted Windows */}
      {[-0.535, 0.535].map((z) => (
        <mesh key={`win-${z}`} position={[-0.22, 0.86, z]}>
          <boxGeometry args={[0.98, 0.24, 0.02]} />
          <meshStandardMaterial
            color="#1E293B"
            roughness={0.1}
            metalness={0.6}
            opacity={0.82}
            transparent
          />
        </mesh>
      ))}

      {/* Subtle Wheel Arch Trim */}
      {[
        [-0.84, 0.28, 0.61],
        [0.84, 0.28, 0.61],
        [-0.84, 0.28, -0.61],
        [0.84, 0.28, -0.61],
      ].map(([x, y, z], idx) => (
        <mesh key={`arch-${idx}`} position={[x, y, z]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.29, 0.29, 0.06, 20]} />
          <meshStandardMaterial color="#475569" roughness={0.6} metalness={0.15} />
        </mesh>
      ))}

      {/* Compact Roof "L" Learner Plate */}
      {showLPlate && (
        <group position={[-0.18, 1.17, 0]}>
          <mesh>
            <boxGeometry args={[0.26, 0.16, 0.2]} />
            <meshStandardMaterial
              ref={(el) => {
                lampRefs.current[4] = el
              }}
              color={tokens.statusWarning}
              emissive={
                hazardMode !== 'off' ? hazardColor : tokens.statusWarning
              }
              emissiveIntensity={0.35}
            />
          </mesh>
          {lPlateTex && (
            <>
              <mesh position={[0.135, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
                <planeGeometry args={[0.16, 0.14]} />
                <meshBasicMaterial map={lPlateTex} />
              </mesh>
              <mesh position={[-0.135, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
                <planeGeometry args={[0.16, 0.14]} />
                <meshBasicMaterial map={lPlateTex} />
              </mesh>
            </>
          )}
        </group>
      )}

      {/* Rear "L" Learner Plate on Boot */}
      {showLPlate && lPlateTex && (
        <mesh position={[-1.29, 0.48, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[0.22, 0.22]} />
          <meshBasicMaterial map={lPlateTex} />
        </mesh>
      )}

      {/* Side Training Stripe (uses accentColor) */}
      {[-0.605, 0.605].map((z) => (
        <mesh key={`stripe-${z}`} position={[0, 0.36, z]}>
          <boxGeometry args={[1.6, 0.055, 0.02]} />
          <meshStandardMaterial color={accentColor ?? tokens.accentBlue} />
        </mesh>
      ))}

      {/* Front Headlights */}
      {[-0.38, 0.38].map((z, idx) => (
        <mesh key={`fl-${z}`} position={[1.28, 0.44, z]}>
          <boxGeometry args={[0.06, 0.14, 0.24]} />
          <meshStandardMaterial
            ref={(el) => {
              lampRefs.current[idx] = el
            }}
            color={hazardMode !== 'off' ? hazardColor : '#FFF9DB'}
            emissive={hazardMode !== 'off' ? hazardColor : '#FFE066'}
            emissiveIntensity={0.3}
          />
        </mesh>
      ))}

      {/* Rear Taillights */}
      {[-0.38, 0.38].map((z, idx) => (
        <mesh key={`rl-${z}`} position={[-1.28, 0.44, z]}>
          <boxGeometry args={[0.06, 0.14, 0.24]} />
          <meshStandardMaterial
            ref={(el) => {
              lampRefs.current[idx + 2] = el
            }}
            color={
              hazardMode === 'amber'
                ? tokens.statusWarning
                : tokens.statusConflict
            }
            emissive={
              hazardMode === 'amber'
                ? tokens.statusWarning
                : tokens.statusConflict
            }
            emissiveIntensity={0.35}
          />
        </mesh>
      ))}

      {/* 4 Spinning Wheels */}
      {[
        [-0.82, 0.24, 0.62],
        [0.82, 0.24, 0.62],
        [-0.82, 0.24, -0.62],
        [0.82, 0.24, -0.62],
      ].map(([x, y, z], idx) => (
        <group
          key={idx}
          ref={(el) => {
            wheelRefs.current[idx] = el
          }}
          position={[x, y, z]}
        >
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.25, 0.25, 0.18, 16]} />
            <meshStandardMaterial color="#181818" roughness={0.85} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.12, 0.12, 0.2, 10]} />
            <meshStandardMaterial color={tokens.muted} roughness={0.35} />
          </mesh>
          <mesh position={[0.11, 0, z > 0 ? 0.105 : -0.105]}>
            <boxGeometry args={[0.08, 0.04, 0.02]} />
            <meshStandardMaterial color={tokens.foreground} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/**
 * Stylized low-poly Scooter with spinning wheels, headlamp/taillight,
 * blinking hazard mode, conflict shake, and click-to-bounce.
 */
export function ProceduralScooter({
  tokens,
  spinWheels = true,
  lightsOn = false,
  hazardMode = 'off',
  shake = false,
  bodyColor,
  accentColor,
  position = [0, 0, 0],
  rotationY = 0,
  scale = 1,
}: ProceduralVehicleProps) {
  const rootRef = useRef<Group>(null)
  const wheelRefs = useRef<Array<Group | null>>([])
  const lampRefs = useRef<Array<MeshStandardMaterial | null>>([])
  const bounceRef = useRef(0)
  const flashRef = useRef(0)

  const handleBounce = () => {
    bounceRef.current = 1
    flashRef.current = 1
  }

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime()

    if (spinWheels) {
      for (const w of wheelRefs.current) {
        if (w) w.rotation.z -= delta * 4.4
      }
    }

    if (bounceRef.current > 0) {
      bounceRef.current = Math.max(0, bounceRef.current - delta * 2.8)
    }
    if (flashRef.current > 0) {
      flashRef.current = Math.max(0, flashRef.current - delta * 2.2)
    }

    const blinkOn = hazardMode !== 'off' && Math.floor(t * 4) % 2 === 0
    const baseBoost = lightsOn || flashRef.current > 0.1
    for (const mat of lampRefs.current) {
      if (!mat) continue
      mat.emissiveIntensity = blinkOn ? 2.6 : baseBoost ? 1.9 : 0.35
    }

    if (rootRef.current) {
      const bounceY = Math.sin(bounceRef.current * Math.PI) * 0.3
      const shakeX = shake ? Math.sin(t * 48) * 0.065 : 0
      const shakeZ = shake ? Math.cos(t * 39) * 0.045 : 0
      rootRef.current.position.set(
        position[0] + shakeX,
        position[1] + bounceY,
        position[2] + shakeZ
      )
      rootRef.current.rotation.y = rotationY
      rootRef.current.rotation.z = Math.sin(bounceRef.current * Math.PI) * 0.09
    }
  })

  const hazardColor =
    hazardMode === 'red' ? tokens.statusConflict : tokens.statusWarning
  const paint = bodyColor ?? '#CBD5E1'

  const lPlateTex = useMemo(
    () => createLearnerPlateTexture(tokens.statusWarning, '#111315'),
    [tokens.statusWarning]
  )

  useEffect(() => {
    return () => {
      lPlateTex?.dispose()
    }
  }, [lPlateTex])

  return (
    <group
      ref={rootRef}
      position={position}
      rotation={[0, rotationY, 0]}
      scale={scale}
      onClick={(e) => {
        e.stopPropagation()
        handleBounce()
      }}
    >
      {/* Deck / Floorboard */}
      <RoundedBox
        args={[1.3, 0.14, 0.46]}
        radius={0.05}
        smoothness={2}
        position={[-0.08, 0.32, 0]}
        castShadow
      >
        <meshStandardMaterial color="#1F1F1F" roughness={0.65} />
      </RoundedBox>

      {/* Rear Cowling */}
      <RoundedBox
        args={[0.8, 0.46, 0.5]}
        radius={0.12}
        smoothness={2}
        position={[-0.44, 0.58, 0]}
        castShadow
      >
        <meshStandardMaterial color={paint} roughness={0.45} metalness={0.1} />
      </RoundedBox>

      {/* Seat */}
      <RoundedBox
        args={[0.74, 0.14, 0.42]}
        radius={0.05}
        position={[-0.42, 0.86, 0]}
      >
        <meshStandardMaterial color={tokens.card} roughness={0.55} />
      </RoundedBox>

      {/* Front Apron */}
      <RoundedBox
        args={[0.32, 0.92, 0.46]}
        radius={0.08}
        position={[0.52, 0.72, 0]}
        rotation={[0, 0, 0.16]}
        castShadow
      >
        <meshStandardMaterial color={paint} roughness={0.45} metalness={0.1} />
      </RoundedBox>

      {/* Accent Stripe */}
      <mesh position={[0.66, 0.72, 0]} rotation={[0, 0, 0.16]}>
        <boxGeometry args={[0.04, 0.6, 0.18]} />
        <meshStandardMaterial color={accentColor ?? tokens.accentBlue} />
      </mesh>

      {/* Handlebar */}
      <mesh position={[0.42, 1.22, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.042, 0.042, 0.86, 12]} />
        <meshStandardMaterial color="#181818" />
      </mesh>

      {/* Headlamp */}
      <mesh position={[0.66, 1.0, 0]}>
        <sphereGeometry args={[0.1, 14, 14]} />
        <meshStandardMaterial
          ref={(el) => {
            lampRefs.current[0] = el
          }}
          color={hazardMode !== 'off' ? hazardColor : '#FFF9DB'}
          emissive={hazardMode !== 'off' ? hazardColor : '#FFE066'}
          emissiveIntensity={0.35}
        />
      </mesh>

      {/* Taillight */}
      <mesh position={[-0.86, 0.62, 0]}>
        <boxGeometry args={[0.06, 0.12, 0.24]} />
        <meshStandardMaterial
          ref={(el) => {
            lampRefs.current[1] = el
          }}
          color={
            hazardMode === 'amber'
              ? tokens.statusWarning
              : tokens.statusConflict
          }
          emissive={
            hazardMode === 'amber'
              ? tokens.statusWarning
              : tokens.statusConflict
          }
          emissiveIntensity={0.35}
        />
      </mesh>

      {/* 2 Spinning Wheels */}
      {[
        [-0.62, 0.24, 0],
        [0.64, 0.24, 0],
      ].map(([x, y, z], idx) => (
        <group
          key={idx}
          ref={(el) => {
            wheelRefs.current[idx] = el
          }}
          position={[x, y, z]}
        >
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.24, 0.24, 0.14, 16]} />
            <meshStandardMaterial color="#181818" roughness={0.85} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.11, 0.11, 0.16, 10]} />
            <meshStandardMaterial color={tokens.muted} />
          </mesh>
          <mesh position={[0.1, 0, 0.085]}>
            <boxGeometry args={[0.07, 0.035, 0.02]} />
            <meshStandardMaterial color={tokens.foreground} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
