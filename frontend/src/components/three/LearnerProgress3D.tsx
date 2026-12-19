import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, RoundedBox } from '@react-three/drei'
import {
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  DoubleSide,
  Float32BufferAttribute,
  MathUtils,
  Shape,
  ShapeGeometry,
  Vector3,
  type Group,
} from 'three'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import {
  useVehicleThemeTokens,
  type VehicleThemeTokens,
} from './ProceduralVehicles'

export type LicenceStage =
  | 'docs_collected'
  | 'll_applied'
  | 'll_issued'
  | 'waiting_30_days'
  | 'test_booked'
  | 'passed'
  | 'failed'

export interface LearnerProgress3DData {
  vehicleKind: 'car' | 'scooter'
  totalLessons: number
  lessonsRemaining: number
  /** Map of skill name -> rating 1–5 (or null if not practised yet) */
  skillScores: Record<string, number | null>
  /** Optional latest instructor handover note per skill */
  skillNotes?: Record<string, string>
  theoryTestPassed: boolean
  licenceStage: LicenceStage
  testVehicleReg?: string
  daysUntilEligible?: number
}

interface LearnerProgress3DProps {
  progressData: LearnerProgress3DData
  className?: string
}

// ============================================================================
// Circuit geometry & layered Y offsets (prevents z-fighting)
// ============================================================================
const ROAD_WIDTH = 1.25
const CURB_WIDTH = 0.085
const INFIELD_Y = -0.02
const BASE_Y = 0.0
const FILL_Y = 0.01
const DASH_Y = 0.02
const VEHICLE_GROUND_Y = 0.03

const START_T = 0.0
const ARCH_T = 0.96
const CHECKPOINT_T = [0.18, 0.38, 0.6, 0.82] as const

const VISIBLE_WORLD_W = 17.5
const VISIBLE_WORLD_H = 9.8

const NEUTRAL_ZINC = '#D4D4D8'

type LabelDir = 'west' | 'north' | 'east' | 'south'

interface SkillDef {
  num: number
  display: string
  lookupKeys: string[]
  t: number
  dir: LabelDir
}

const CAR_SKILL_DEFS: SkillDef[] = [
  {
    num: 1,
    display: 'Steering',
    lookupKeys: ['Steering'],
    t: CHECKPOINT_T[0],
    dir: 'west',
  },
  {
    num: 2,
    display: 'Clutch & Brake',
    lookupKeys: ['Clutch & Brake', 'Clutch'],
    t: CHECKPOINT_T[1],
    dir: 'north',
  },
  {
    num: 3,
    display: 'Hill Start',
    lookupKeys: ['Hill Start'],
    t: CHECKPOINT_T[2],
    dir: 'east',
  },
  {
    num: 4,
    display: 'Reverse Bay',
    lookupKeys: ['Reverse Bay', 'Reverse Parking'],
    t: CHECKPOINT_T[3],
    dir: 'south',
  },
]

const SCOOTER_SKILL_DEFS: SkillDef[] = [
  {
    num: 1,
    display: 'Balance',
    lookupKeys: ['Balance'],
    t: CHECKPOINT_T[0],
    dir: 'west',
  },
  {
    num: 2,
    display: 'Braking',
    lookupKeys: ['Braking'],
    t: CHECKPOINT_T[1],
    dir: 'north',
  },
  {
    num: 3,
    display: 'Figure-8',
    lookupKeys: ['Figure-8'],
    t: CHECKPOINT_T[2],
    dir: 'east',
  },
  {
    num: 4,
    display: 'Road Signs',
    lookupKeys: ['Road Signs'],
    t: CHECKPOINT_T[3],
    dir: 'south',
  },
]

interface ProjectedPoint {
  leftPct: number
  topPct: number
}

interface ProjectedLayout {
  center: ProjectedPoint
  start: ProjectedPoint
  rto: ProjectedPoint
  checkpoints: ProjectedPoint[]
}

function createTopLearnerPlateTexture(
  bgColor: string,
  inkColor: string
): CanvasTexture | null {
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
  ctx.font = 'bold 90px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('L', 64, 70)
  const tex = new CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

function resolveSkillScore(
  scores: Record<string, number | null>,
  keys: string[]
): number | null {
  for (const k of keys) {
    if (k in scores && scores[k] !== undefined) return scores[k]
  }
  return null
}

function resolveSkillNote(
  notes: Record<string, string> | undefined,
  keys: string[]
): string | undefined {
  if (!notes) return undefined
  for (const k of keys) {
    if (notes[k]) return notes[k]
  }
  return undefined
}

function scoreToColor(
  score: number | null | undefined,
  tokens: VehicleThemeTokens
): string {
  if (score === null || score === undefined) return NEUTRAL_ZINC
  if (score >= 4) return tokens.statusReady
  if (score >= 3) return tokens.statusWarning
  return tokens.statusConflict
}

function getStageBadge(data: LearnerProgress3DData): {
  label: string
  shortLabel: string
  variant: 'default' | 'success' | 'warning' | 'destructive' | 'secondary'
} {
  switch (data.licenceStage) {
    case 'passed':
      return { label: 'Passed', shortLabel: 'Passed', variant: 'success' }
    case 'test_booked':
      return { label: 'Test Booked', shortLabel: 'Booked', variant: 'default' }
    case 'failed':
      return {
        label: 'Retry / Extra Lessons',
        shortLabel: 'Retry',
        variant: 'destructive',
      }
    case 'waiting_30_days':
      return {
        label:
          data.daysUntilEligible && data.daysUntilEligible > 0
            ? `LL Wait · ${data.daysUntilEligible}d left`
            : 'LL Wait',
        shortLabel:
          data.daysUntilEligible && data.daysUntilEligible > 0
            ? `${data.daysUntilEligible}d left`
            : 'Wait',
        variant: 'warning',
      }
    case 'll_issued':
      return { label: 'LL Issued', shortLabel: 'LL Issued', variant: 'warning' }
    case 'll_applied':
    case 'docs_collected':
    default:
      return {
        label: 'LL Pending',
        shortLabel: 'LL Pending',
        variant: 'secondary',
      }
  }
}

/**
 * Clockwise closed-loop stadium/oval circuit (~11.5 wide x 5.2 deep on XZ plane).
 * Starts at bottom-left straight (t = 0) heading left (-X) -> left bend -> top straight -> right bend -> bottom-right.
 */
function createCircuitCurve(): CatmullRomCurve3 {
  const pts = [
    new Vector3(-1.8, 0, 2.55), // t ~ 0.0 (Bottom-Left straight start)
    new Vector3(-4.1, 0, 2.48),
    new Vector3(-5.45, 0, 1.55),
    new Vector3(-5.78, 0, 0.05), // Left bend apex
    new Vector3(-5.42, 0, -1.52),
    new Vector3(-4.05, 0, -2.52),
    new Vector3(-1.3, 0, -2.62), // Top straight
    new Vector3(1.5, 0, -2.56),
    new Vector3(4.15, 0, -2.42),
    new Vector3(5.48, 0, -1.45),
    new Vector3(5.76, 0, 0.05), // Right bend apex
    new Vector3(5.4, 0, 1.56),
    new Vector3(4.05, 0, 2.5),
    new Vector3(1.5, 0, 2.58), // Bottom-right straight
  ]
  return new CatmullRomCurve3(pts, true, 'catmullrom', 0.5)
}

function getOutwardNormal(curve: CatmullRomCurve3, t: number): Vector3 {
  const p = curve.getPointAt(t)
  const tan = curve.getTangentAt(t)
  const n = new Vector3(-tan.z, 0, tan.x).normalize()
  const radial = new Vector3(p.x, 0, p.z)
  if (n.dot(radial) < 0) n.negate()
  return n
}

function getOuterEdgePos(curve: CatmullRomCurve3, t: number, extra = 0): Vector3 {
  const p = curve.getPointAt(t)
  const n = getOutwardNormal(curve, t)
  const dist = ROAD_WIDTH / 2 + CURB_WIDTH + extra
  return new Vector3(p.x + n.x * dist, DASH_Y, p.z + n.z * dist)
}

function buildRibbonGeometry(
  curve: CatmullRomCurve3,
  tStart: number,
  tEnd: number,
  innerOffset: number,
  outerOffset: number,
  y: number,
  segments: number
): BufferGeometry {
  const geom = new BufferGeometry()
  const clampedStart = Math.max(0, Math.min(1, tStart))
  const clampedEnd = Math.max(clampedStart, Math.min(1, tEnd))
  const span = clampedEnd - clampedStart
  if (span < 0.001) return geom

  const positions: number[] = []
  const indices: number[] = []

  for (let i = 0; i <= segments; i++) {
    const t = (clampedStart + (span * i) / segments) % 1
    const p = curve.getPointAt(t)
    const n = getOutwardNormal(curve, t)

    const ix = p.x + n.x * innerOffset
    const iz = p.z + n.z * innerOffset
    const ox = p.x + n.x * outerOffset
    const oz = p.z + n.z * outerOffset

    positions.push(ix, y, iz, ox, y, oz)

    if (i < segments) {
      const a = i * 2
      const b = a + 1
      const c = a + 2
      const d = a + 3
      indices.push(a, c, b, b, c, d)
    }
  }

  geom.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geom.setIndex(indices)
  geom.computeVertexNormals()
  return geom
}

function buildInfieldGeometry(curve: CatmullRomCurve3): ShapeGeometry {
  const shape = new Shape()
  const samples = 96
  const inset = ROAD_WIDTH / 2 + 0.06
  for (let i = 0; i <= samples; i++) {
    const t = (i % samples) / samples
    const p = curve.getPointAt(t)
    const n = getOutwardNormal(curve, t)
    const x = p.x - n.x * inset
    const z = p.z - n.z * inset
    if (i === 0) shape.moveTo(x, -z)
    else shape.lineTo(x, -z)
  }
  return new ShapeGeometry(shape)
}

/**
 * Locked straight-down orthographic bird's-eye camera with camera.up = (0, 0, -1).
 * Synchronously updates camera matrices and projects outward XZ marker-edge anchors.
 */
function TopDownProjectionSync({
  curve,
  vehicleKind,
  onLayoutProjected,
}: {
  curve: CatmullRomCurve3
  vehicleKind: 'car' | 'scooter'
  onLayoutProjected: (layout: ProjectedLayout) => void
}) {
  const { camera, size } = useThree()

  useLayoutEffect(() => {
    const zoomX = size.width / VISIBLE_WORLD_W
    const zoomY = size.height / VISIBLE_WORLD_H
    camera.position.set(0, 20, 0)
    camera.up.set(0, 0, -1) // keeps -Z at top edge, +Z at bottom, +X at right
    camera.lookAt(0, 0, 0)
    camera.zoom = Math.min(zoomX, zoomY)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)

    const project = (world: Vector3): ProjectedPoint => {
      const ndc = world.clone().project(camera)
      return {
        leftPct: (ndc.x * 0.5 + 0.5) * 100,
        topPct: (-ndc.y * 0.5 + 0.5) * 100,
      }
    }

    const startPos = curve.getPointAt(START_T)
    const startNormal = getOutwardNormal(curve, START_T)
    // Tuck START micro-tag slightly inside the inner curb so it never collides with RTO
    const startAnchor = new Vector3(
      startPos.x - startNormal.x * (ROAD_WIDTH / 2 + 0.42),
      DASH_Y,
      startPos.z - startNormal.z * (ROAD_WIDTH / 2 + 0.42)
    )

    const rtoAnchor = getOuterEdgePos(curve, ARCH_T, 0.14)

    const extraByIdx = vehicleKind === 'car'
      ? [0.16, 0.45, 0.62, 0.9] // Steering, Clutch beacon, Hill ramp, Reverse bay
      : [0.16, 0.45, 0.72, 0.66] // Balance, Braking beacon, Figure-8, Road sign

    const layout: ProjectedLayout = {
      center: project(new Vector3(0, 0, 0)),
      start: project(startAnchor),
      rto: project(rtoAnchor),
      checkpoints: CHECKPOINT_T.map((t, idx) =>
        project(getOuterEdgePos(curve, t, extraByIdx[idx]))
      ),
    }

    onLayoutProjected(layout)
  }, [camera, curve, vehicleKind, size.width, size.height, onLayoutProjected])

  return null
}

/**
 * Split progress road surface with explicit Y layers (zero z-fighting).
 */
function CircuitRoadSurface({
  curve,
  progress,
  accentColor,
}: {
  curve: CatmullRomCurve3
  progress: number
  accentColor: string
}) {
  const halfW = ROAD_WIDTH / 2

  const infieldGeom = useMemo(() => buildInfieldGeometry(curve), [curve])
  const baseGeom = useMemo(
    () => buildRibbonGeometry(curve, 0, 1, -halfW, halfW, BASE_Y, 128),
    [curve, halfW]
  )
  const outerCurbGeom = useMemo(
    () =>
      buildRibbonGeometry(
        curve,
        0,
        1,
        halfW,
        halfW + CURB_WIDTH,
        BASE_Y + 0.002,
        128
      ),
    [curve, halfW]
  )
  const innerCurbGeom = useMemo(
    () =>
      buildRibbonGeometry(
        curve,
        0,
        1,
        -halfW - CURB_WIDTH * 0.75,
        -halfW,
        BASE_Y + 0.002,
        128
      ),
    [curve, halfW]
  )

  const fillSegments = Math.max(6, Math.round(progress * 128))
  const fillGeom = useMemo(
    () =>
      buildRibbonGeometry(
        curve,
        0,
        progress,
        -halfW,
        halfW,
        FILL_Y,
        fillSegments
      ),
    [curve, progress, halfW, fillSegments]
  )
  const fillCurbGeom = useMemo(
    () =>
      buildRibbonGeometry(
        curve,
        0,
        progress,
        halfW,
        halfW + CURB_WIDTH,
        FILL_Y + 0.003,
        fillSegments
      ),
    [curve, progress, halfW, fillSegments]
  )

  useEffect(() => {
    return () => {
      infieldGeom.dispose()
      baseGeom.dispose()
      outerCurbGeom.dispose()
      innerCurbGeom.dispose()
    }
  }, [infieldGeom, baseGeom, outerCurbGeom, innerCurbGeom])

  useEffect(() => {
    return () => {
      fillGeom.dispose()
      fillCurbGeom.dispose()
    }
  }, [fillGeom, fillCurbGeom])

  const dashes = useMemo(() => {
    const count = 48
    return Array.from({ length: count }, (_, i) => {
      const t = i / count
      const p = curve.getPointAt(t)
      const tan = curve.getTangentAt(t)
      return { t, pos: p, angle: Math.atan2(-tan.z, tan.x) }
    })
  }, [curve])

  const startPos = useMemo(() => curve.getPointAt(START_T), [curve])
  const startTan = useMemo(() => curve.getTangentAt(START_T), [curve])
  const startAngle = Math.atan2(-startTan.z, startTan.x)

  return (
    <group>
      {/* Infield courtyard pad */}
      <mesh
        geometry={infieldGeom}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, INFIELD_Y, 0]}
      >
        <meshStandardMaterial color="#F4F4F5" roughness={0.9} side={DoubleSide} />
      </mesh>

      {/* Remaining road base (0 -> 1) */}
      <mesh geometry={baseGeom}>
        <meshStandardMaterial color="#E4E4E7" roughness={0.78} side={DoubleSide} />
      </mesh>
      <mesh geometry={outerCurbGeom}>
        <meshStandardMaterial color="#D4D4D8" roughness={0.7} side={DoubleSide} />
      </mesh>
      <mesh geometry={innerCurbGeom}>
        <meshStandardMaterial color="#D4D4D8" roughness={0.7} side={DoubleSide} />
      </mesh>

      {/* Completed progress fill (0 -> progress) */}
      {progress > 0.005 && (
        <>
          <mesh geometry={fillGeom}>
            <meshStandardMaterial
              color="#18181B"
              roughness={0.78}
              metalness={0.04}
              side={DoubleSide}
            />
          </mesh>
          <mesh geometry={fillCurbGeom}>
            <meshBasicMaterial color={accentColor} side={DoubleSide} />
          </mesh>
        </>
      )}

      {/* Center dashes */}
      {dashes.map((d) => {
        const driven = d.t <= progress
        return (
          <mesh
            key={d.t}
            position={[d.pos.x, DASH_Y, d.pos.z]}
            rotation={[0, d.angle, 0]}
          >
            <boxGeometry args={[0.36, 0.008, 0.055]} />
            <meshBasicMaterial
              color={driven ? '#FFFFFF' : '#A1A1AA'}
              transparent
              opacity={driven ? 0.92 : 0.55}
            />
          </mesh>
        )
      })}

      {/* Checkered double start strip at t = 0.0 */}
      <group
        position={[startPos.x, DASH_Y + 0.004, startPos.z]}
        rotation={[0, startAngle, 0]}
      >
        {[-0.08, 0.08].map((dx, col) =>
          Array.from({ length: 6 }, (_, row) => {
            const z = -0.45 + row * 0.18
            const isWhite = (row + col) % 2 === 0
            return (
              <mesh key={`${col}-${row}`} position={[dx, 0, z]}>
                <boxGeometry args={[0.14, 0.008, 0.16]} />
                <meshBasicMaterial color={isWhite ? '#FFFFFF' : '#27272A'} />
              </mesh>
            )
          })
        )}
      </group>
    </group>
  )
}

/**
 * Top-down-readable horizontal checkpoint footprints & deck markings.
 */
function TopDownCheckpointFootprint({
  curve,
  t,
  vehicleKind,
  index,
  color,
  active,
  onHoverChange,
  onClick,
}: {
  curve: CatmullRomCurve3
  t: number
  vehicleKind: 'car' | 'scooter'
  index: number
  color: string
  active: boolean
  onHoverChange: (hovered: boolean) => void
  onClick: () => void
}) {
  const pulseRef = useRef<Group>(null)

  const { pos, roadAngle, outerDirAngle, outerBase } = useMemo(() => {
    const p = curve.getPointAt(t)
    const tan = curve.getTangentAt(t)
    const n = getOutwardNormal(curve, t)
    return {
      pos: p,
      roadAngle: Math.atan2(-tan.z, tan.x),
      outerDirAngle: Math.atan2(-n.z, n.x),
      outerBase: new Vector3(
        p.x + n.x * (ROAD_WIDTH / 2 + CURB_WIDTH),
        BASE_Y,
        p.z + n.z * (ROAD_WIDTH / 2 + CURB_WIDTH)
      ),
    }
  }, [curve, t])

  useFrame((state) => {
    if (!pulseRef.current) return
    const targetScale = active
      ? 1.08 + Math.sin(state.clock.getElapsedTime() * 5) * 0.04
      : 1
    pulseRef.current.scale.set(
      MathUtils.lerp(pulseRef.current.scale.x, targetScale, 0.18),
      1,
      MathUtils.lerp(pulseRef.current.scale.z, targetScale, 0.18)
    )
  })

  const glow = active ? 0.85 : 0.3

  return (
    <group
      onPointerOver={(e) => {
        e.stopPropagation()
        onHoverChange(true)
      }}
      onPointerOut={(e) => {
        e.stopPropagation()
        onHoverChange(false)
      }}
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
    >
      {/* Deck-level markings across the asphalt */}
      <group position={[pos.x, DASH_Y + 0.005, pos.z]} rotation={[0, roadAngle, 0]}>
        {vehicleKind === 'car' && index === 0 && (
          // Steering: curved slalom chevron arrows + flanking circular bollard caps
          <>
            {[-0.45, 0, 0.45].map((dx) => (
              <group key={dx} position={[dx, 0, 0]}>
                <mesh position={[0, 0, -0.14]} rotation={[0, -0.45, 0]}>
                  <boxGeometry args={[0.26, 0.008, 0.06]} />
                  <meshBasicMaterial color={color} />
                </mesh>
                <mesh position={[0, 0, 0.14]} rotation={[0, 0.45, 0]}>
                  <boxGeometry args={[0.26, 0.008, 0.06]} />
                  <meshBasicMaterial color={color} />
                </mesh>
              </group>
            ))}
            {[-0.78, 0.78].map((dz) => (
              <mesh key={dz} position={[0, 0.04, dz]}>
                <cylinderGeometry args={[0.11, 0.11, 0.08, 16]} />
                <meshStandardMaterial
                  color={color}
                  emissive={color}
                  emissiveIntensity={glow}
                />
              </mesh>
            ))}
          </>
        )}

        {vehicleKind === 'scooter' && index === 0 && (
          // Balance: twin parallel narrow guide rail strips
          <>
            {[-0.18, 0.18].map((dz) => (
              <mesh key={dz} position={[0, 0.015, dz]}>
                <boxGeometry args={[1.35, 0.03, 0.075]} />
                <meshStandardMaterial
                  color={color}
                  emissive={color}
                  emissiveIntensity={glow}
                />
              </mesh>
            ))}
          </>
        )}

        {index === 1 && (
          // Clutch & Brake / Braking: bold full-width white stop bar
          <mesh>
            <boxGeometry args={[0.2, 0.009, ROAD_WIDTH - 0.12]} />
            <meshBasicMaterial color="#FFFFFF" />
          </mesh>
        )}
      </group>

      {/* Outer shoulder footprints (horizontal, clear from overhead) */}
      <group
        ref={pulseRef}
        position={[outerBase.x, BASE_Y + 0.012, outerBase.z]}
        rotation={[0, outerDirAngle, 0]}
      >
        {index === 1 && (
          // Compact circular status beacon pad with glowing emissive ring
          <group position={[0.26, 0, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.24, 24]} />
              <meshStandardMaterial color="#18181B" roughness={0.6} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]}>
              <ringGeometry args={[0.13, 0.22, 24]} />
              <meshStandardMaterial
                color={color}
                emissive={color}
                emissiveIntensity={active ? 1.4 : 0.75}
                side={DoubleSide}
              />
            </mesh>
          </group>
        )}

        {vehicleKind === 'car' && index === 2 && (
          // Hill Start: wide beveled ramp pad with step lines & chevron arrow
          <group position={[0.32, 0.02, 0]}>
            <RoundedBox args={[0.62, 0.06, 1.0]} radius={0.02}>
              <meshStandardMaterial color="#27272A" roughness={0.7} />
            </RoundedBox>
            {[-0.22, 0, 0.22].map((dx) => (
              <mesh key={dx} position={[dx, 0.036, 0]}>
                <boxGeometry args={[0.06, 0.008, 0.82]} />
                <meshBasicMaterial color={color} />
              </mesh>
            ))}
          </group>
        )}

        {vehicleKind === 'scooter' && index === 2 && (
          // Figure-8: twin tangent flat rings forming an "8" on a shoulder pad
          <group position={[0.36, 0.01, 0]}>
            <RoundedBox args={[0.68, 0.03, 1.06]} radius={0.03}>
              <meshStandardMaterial color="#FFFFFF" roughness={0.65} />
            </RoundedBox>
            {[-0.24, 0.24].map((dz) => (
              <mesh
                key={dz}
                position={[0, 0.022, dz]}
                rotation={[-Math.PI / 2, 0, 0]}
              >
                <ringGeometry args={[0.14, 0.23, 24]} />
                <meshStandardMaterial
                  color={color}
                  emissive={color}
                  emissiveIntensity={glow}
                  side={DoubleSide}
                />
              </mesh>
            ))}
          </group>
        )}

        {vehicleKind === 'car' && index === 3 && (
          // Reverse Bay: painted rectangular parking bay extending outward + corner dots
          <group position={[0.45, 0.005, 0]}>
            <mesh>
              <boxGeometry args={[0.88, 0.02, 1.24]} />
              <meshStandardMaterial color="#E4E4E7" roughness={0.75} />
            </mesh>
            {/* Three outer bay border strips */}
            <mesh position={[0.42, 0.015, 0]}>
              <boxGeometry args={[0.06, 0.01, 1.24]} />
              <meshBasicMaterial color={color} />
            </mesh>
            <mesh position={[0, 0.015, -0.59]}>
              <boxGeometry args={[0.88, 0.01, 0.06]} />
              <meshBasicMaterial color={color} />
            </mesh>
            <mesh position={[0, 0.015, 0.59]}>
              <boxGeometry args={[0.88, 0.01, 0.06]} />
              <meshBasicMaterial color={color} />
            </mesh>
            {[
              [0.42, -0.59],
              [0.42, 0.59],
              [-0.4, -0.59],
              [-0.4, 0.59],
            ].map(([dx, dz]) => (
              <mesh key={`${dx}-${dz}`} position={[dx, 0.04, dz]}>
                <cylinderGeometry args={[0.075, 0.075, 0.08, 12]} />
                <meshStandardMaterial
                  color={color}
                  emissive={color}
                  emissiveIntensity={glow}
                />
              </mesh>
            ))}
          </group>
        )}

        {vehicleKind === 'scooter' && index === 3 && (
          // Road Signs: flat top-down triangular plaque on shoulder pad
          <group position={[0.34, 0.015, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.32, 24]} />
              <meshStandardMaterial color="#FFFFFF" roughness={0.65} />
            </mesh>
            <mesh position={[0, 0.025, 0]}>
              <cylinderGeometry args={[0.24, 0.24, 0.04, 3]} />
              <meshStandardMaterial
                color={color}
                emissive={color}
                emissiveIntensity={glow}
              />
            </mesh>
          </group>
        )}
      </group>
    </group>
  )
}

/**
 * Top-down RTO Finish Arch at t = 0.96 with pivoting horizontal boom barrier arm.
 */
function TopDownRtoArch({
  curve,
  stage,
  tokens,
}: {
  curve: CatmullRomCurve3
  stage: LicenceStage
  tokens: VehicleThemeTokens
}) {
  const armRef = useRef<Group>(null)
  const isOpen = stage === 'test_booked' || stage === 'passed'
  const archColor = stage === 'passed' ? tokens.statusReady : '#27272A'
  const tipColor = isOpen ? tokens.statusReady : tokens.statusWarning

  const { pos, roadAngle } = useMemo(() => {
    const p = curve.getPointAt(ARCH_T)
    const tan = curve.getTangentAt(ARCH_T)
    return { pos: p, roadAngle: Math.atan2(-tan.z, tan.x) }
  }, [curve])

  useFrame(() => {
    if (!armRef.current) return
    // 0 rad = closed across the lane; +PI/2 = pivoted completely clear beside the lane
    const targetRot = isOpen ? Math.PI / 2 : 0
    armRef.current.rotation.y = MathUtils.lerp(
      armRef.current.rotation.y,
      targetRot,
      0.06
    )
  })

  const halfSpan = ROAD_WIDTH / 2 + 0.16

  return (
    <group position={[pos.x, BASE_Y, pos.z]} rotation={[0, roadAngle, 0]}>
      {/* Twin base pillars */}
      <RoundedBox args={[0.2, 0.72, 0.2]} radius={0.03} position={[0, 0.36, -halfSpan]}>
        <meshStandardMaterial color={archColor} roughness={0.5} />
      </RoundedBox>
      <RoundedBox args={[0.2, 0.72, 0.2]} radius={0.03} position={[0, 0.36, halfSpan]}>
        <meshStandardMaterial color={archColor} roughness={0.5} />
      </RoundedBox>

      {/* Bold top-down matte dark overhead beam */}
      <RoundedBox
        args={[0.24, 0.16, halfSpan * 2 + 0.26]}
        radius={0.04}
        position={[0, 0.78, 0]}
      >
        <meshStandardMaterial
          color={archColor}
          emissive={stage === 'passed' ? tokens.statusReady : '#000000'}
          emissiveIntensity={stage === 'passed' ? 0.45 : 0}
          roughness={0.48}
        />
      </RoundedBox>

      {/* Pivoting horizontal boom barrier arm */}
      <group ref={armRef} position={[0.22, 0.24, -halfSpan]}>
        <RoundedBox args={[0.09, 0.08, 0.96]} radius={0.02} position={[0, 0, 0.48]}>
          <meshStandardMaterial color="#FFFFFF" roughness={0.45} />
        </RoundedBox>
        <RoundedBox args={[0.095, 0.085, 0.34]} radius={0.02} position={[0, 0, 1.12]}>
          <meshStandardMaterial
            color={tipColor}
            emissive={tipColor}
            emissiveIntensity={0.5}
          />
        </RoundedBox>
      </group>
    </group>
  )
}

/**
 * Top-down optimized Car (faces +X) with distinct windshield, wing mirrors,
 * rear tail-lights, optional headlight beams, and flat roof "L" plate.
 */
function TopDownCar({
  accentColor,
  tokens,
  showLPlate,
  lightsOn,
}: {
  accentColor: string
  tokens: VehicleThemeTokens
  showLPlate: boolean
  lightsOn: boolean
}) {
  const lPlateTex = useMemo(
    () => createTopLearnerPlateTexture(tokens.statusWarning, '#111315'),
    [tokens.statusWarning]
  )

  useEffect(() => {
    return () => {
      lPlateTex?.dispose()
    }
  }, [lPlateTex])

  return (
    <group scale={0.76}>
      {/* Headlight beams extending forward along +X when test_booked / passed */}
      {lightsOn &&
        [-0.36, 0.36].map((z) => (
          <mesh
            key={`beam-${z}`}
            position={[2.0, 0.08, z]}
            rotation={[-Math.PI / 2, 0, -Math.PI / 2]}
          >
            <planeGeometry args={[0.38, 1.5]} />
            <meshBasicMaterial
              color="#FEF08A"
              transparent
              opacity={0.28}
              depthWrite={false}
            />
          </mesh>
        ))}

      {/* Main matte chassis */}
      <RoundedBox args={[2.35, 0.38, 1.16]} radius={0.14} smoothness={2} position={[0, 0.2, 0]}>
        <meshStandardMaterial color="#F4F4F5" roughness={0.45} metalness={0.08} />
      </RoundedBox>

      {/* Subtle accent hood stripe */}
      <mesh position={[0.88, 0.398, 0]}>
        <boxGeometry args={[0.42, 0.012, 0.18]} />
        <meshStandardMaterial color={accentColor} />
      </mesh>

      {/* Cabin roof */}
      <RoundedBox args={[1.18, 0.26, 0.94]} radius={0.1} smoothness={2} position={[-0.12, 0.44, 0]}>
        <meshStandardMaterial color="#FFFFFF" roughness={0.4} metalness={0.05} />
      </RoundedBox>

      {/* Larger dark front windshield (+X side) */}
      <mesh position={[0.52, 0.46, 0]} rotation={[0, 0, -0.35]}>
        <boxGeometry args={[0.38, 0.12, 0.86]} />
        <meshStandardMaterial color="#18181B" roughness={0.15} metalness={0.4} />
      </mesh>

      {/* Slimmer rear glass (-X side) */}
      <mesh position={[-0.74, 0.46, 0]} rotation={[0, 0, 0.35]}>
        <boxGeometry args={[0.2, 0.12, 0.82]} />
        <meshStandardMaterial color="#27272A" roughness={0.2} metalness={0.3} />
      </mesh>

      {/* Side wing mirrors projecting left/right near front cabin */}
      {[-0.64, 0.64].map((z) => (
        <RoundedBox key={`mirror-${z}`} args={[0.14, 0.08, 0.18]} radius={0.02} position={[0.46, 0.34, z]}>
          <meshStandardMaterial color="#27272A" roughness={0.5} />
        </RoundedBox>
      ))}

      {/* Faint warm rear tail-light strips */}
      {[-0.36, 0.36].map((z) => (
        <mesh key={`tail-${z}`} position={[-1.18, 0.28, z]}>
          <boxGeometry args={[0.04, 0.08, 0.26]} />
          <meshStandardMaterial
            color={tokens.statusConflict}
            emissive={tokens.statusConflict}
            emissiveIntensity={0.65}
          />
        </mesh>
      ))}

      {/* Flat top-facing amber "L" badge on roof */}
      {showLPlate && lPlateTex && (
        <mesh position={[-0.12, 0.58, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.46, 0.46]} />
          <meshBasicMaterial map={lPlateTex} />
        </mesh>
      )}
    </group>
  )
}

/**
 * Top-down optimized Scooter (faces +X) with front fairing, wide handlebar,
 * dark seat pad, rear tail-light, and compact rear "L" tag.
 */
function TopDownScooter({
  accentColor,
  tokens,
  showLPlate,
  lightsOn,
}: {
  accentColor: string
  tokens: VehicleThemeTokens
  showLPlate: boolean
  lightsOn: boolean
}) {
  const lPlateTex = useMemo(
    () => createTopLearnerPlateTexture(tokens.statusWarning, '#111315'),
    [tokens.statusWarning]
  )

  useEffect(() => {
    return () => {
      lPlateTex?.dispose()
    }
  }, [lPlateTex])

  return (
    <group scale={0.9}>
      {lightsOn && (
        <mesh position={[1.45, 0.08, 0]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]}>
          <planeGeometry args={[0.34, 1.3]} />
          <meshBasicMaterial
            color="#FEF08A"
            transparent
            opacity={0.28}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Deck */}
      <RoundedBox args={[1.4, 0.16, 0.48]} radius={0.08} position={[0, 0.1, 0]}>
        <meshStandardMaterial color="#18181B" roughness={0.65} />
      </RoundedBox>

      {/* Rear cowling */}
      <RoundedBox args={[0.78, 0.24, 0.54]} radius={0.1} position={[-0.34, 0.22, 0]}>
        <meshStandardMaterial color="#F4F4F5" roughness={0.45} />
      </RoundedBox>

      {/* Dark seat pad */}
      <RoundedBox args={[0.64, 0.1, 0.38]} radius={0.06} position={[-0.28, 0.36, 0]}>
        <meshStandardMaterial color="#27272A" roughness={0.6} />
      </RoundedBox>

      {/* Front apron fairing */}
      <RoundedBox args={[0.42, 0.28, 0.5]} radius={0.09} position={[0.52, 0.28, 0]}>
        <meshStandardMaterial color={accentColor} roughness={0.45} />
      </RoundedBox>

      {/* Distinct wide handlebar */}
      <mesh position={[0.42, 0.46, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 0.92, 10]} />
        <meshStandardMaterial color="#18181B" />
      </mesh>

      {/* Rear tail-light */}
      <mesh position={[-0.74, 0.24, 0]}>
        <boxGeometry args={[0.05, 0.08, 0.22]} />
        <meshStandardMaterial
          color={tokens.statusConflict}
          emissive={tokens.statusConflict}
          emissiveIntensity={0.65}
        />
      </mesh>

      {/* Compact rear "L" tag */}
      {showLPlate && lPlateTex && (
        <mesh position={[-0.64, 0.38, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.26, 0.26]} />
          <meshBasicMaterial map={lPlateTex} />
        </mesh>
      )}
    </group>
  )
}

/**
 * Tangent-aligned vehicle driving clockwise around the top-down circuit.
 */
function CircuitVehicle({
  curve,
  data,
  tokens,
  targetT,
  onProgressUpdate,
}: {
  curve: CatmullRomCurve3
  data: LearnerProgress3DData
  tokens: VehicleThemeTokens
  targetT: number
  onProgressUpdate: (t: number) => void
}) {
  const moverRef = useRef<Group>(null)
  const animTRef = useRef(0.01)
  const lastReportRef = useRef(0.01)

  const showLPlate =
    data.licenceStage === 'll_issued' || data.licenceStage === 'waiting_30_days'
  const lightsOn =
    data.licenceStage === 'test_booked' || data.licenceStage === 'passed'
  const accentColor =
    data.licenceStage === 'passed'
      ? tokens.statusReady
      : data.licenceStage === 'failed'
        ? tokens.statusConflict
        : tokens.accentBlue

  useFrame(() => {
    if (!moverRef.current) return
    const nextT = MathUtils.lerp(animTRef.current, targetT, 0.04)
    animTRef.current = nextT

    const sampleT = ((nextT % 1) + 1) % 1
    const pt = curve.getPointAt(sampleT)
    const tan = curve.getTangentAt(sampleT)
    // TopDownCar & TopDownScooter face +X; align +X with tangent (tan.x, 0, tan.z)
    const yaw = Math.atan2(-tan.z, tan.x)

    moverRef.current.position.set(pt.x, VEHICLE_GROUND_Y, pt.z)
    moverRef.current.rotation.set(0, yaw, 0)

    if (Math.abs(nextT - lastReportRef.current) > 0.008) {
      lastReportRef.current = nextT
      onProgressUpdate(Math.min(1, Math.max(0, nextT)))
    }
  })

  return (
    <group ref={moverRef} position={[0, VEHICLE_GROUND_Y, 0]}>
      {data.vehicleKind === 'scooter' ? (
        <TopDownScooter
          accentColor={accentColor}
          tokens={tokens}
          showLPlate={showLPlate}
          lightsOn={lightsOn}
        />
      ) : (
        <TopDownCar
          accentColor={accentColor}
          tokens={tokens}
          showLPlate={showLPlate}
          lightsOn={lightsOn}
        />
      )}
    </group>
  )
}

/**
 * Directional outward 2D pill with straight hairline stem pointing back to track edge.
 */
function OutwardCheckpointPill({
  dir,
  leftPct,
  topPct,
  num,
  label,
  scoreText,
  dotColor,
  isActive,
  onClick,
  onMouseEnter,
  onMouseLeave,
}: {
  dir: LabelDir
  leftPct: number
  topPct: number
  num: number
  label: string
  scoreText: string
  dotColor: string
  isActive: boolean
  onClick: (e: React.MouseEvent) => void
  onMouseEnter: () => void
  onMouseLeave: () => void
}) {
  const posTransform =
    dir === 'north'
      ? '-translate-x-1/2 -translate-y-full flex-col'
      : dir === 'south'
        ? '-translate-x-1/2 translate-y-0 flex-col-reverse'
        : dir === 'west'
          ? '-translate-x-full -translate-y-1/2 flex-row'
          : 'translate-x-0 -translate-y-1/2 flex-row-reverse'

  const stemClass = dir === 'north' || dir === 'south' ? 'h-3 w-px' : 'h-px w-3'

  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={cn(
        'pointer-events-auto absolute flex items-center transition-transform duration-150',
        posTransform,
        isActive ? 'z-20 scale-105' : 'z-10'
      )}
      style={{ left: `${leftPct}%`, top: `${topPct}%` }}
    >
      {/* Desktop full pill */}
      <span
        className={cn(
          'hidden items-center gap-1.5 whitespace-nowrap rounded-full border bg-card/95 px-2.5 py-1 text-[11px] font-medium text-foreground shadow-sm backdrop-blur-sm sm:flex',
          isActive ? 'border-foreground/50' : 'border-border'
        )}
        style={isActive ? { boxShadow: `0 0 0 2px ${dotColor}40` } : undefined}
      >
        <span
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ backgroundColor: dotColor }}
        />
        <span>
          {label}{' '}
          <span className="text-muted-foreground tabular-nums">
            · {scoreText}
          </span>
        </span>
      </span>

      {/* Narrow (<640px) numbered circular marker */}
      <span
        className={cn(
          'flex h-6 w-6 items-center justify-center rounded-full border bg-card/95 text-[11px] font-semibold text-foreground shadow-sm backdrop-blur-sm sm:hidden',
          isActive ? 'border-foreground/50' : 'border-border'
        )}
        style={isActive ? { boxShadow: `0 0 0 2px ${dotColor}40` } : undefined}
      >
        {num}
      </span>

      {/* Straight hairline stem + anchor dot */}
      <span
        className={cn(stemClass, 'transition-colors')}
        style={{ backgroundColor: isActive ? dotColor : '#D4D4D8' }}
      />
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: dotColor }}
      />
    </button>
  )
}

export function LearnerProgress3D({
  progressData,
  className,
}: LearnerProgress3DProps) {
  const tokens = useVehicleThemeTokens()
  const [selectedDisplay, setSelectedDisplay] = useState<string | null>(null)
  const [hoveredDisplay, setHoveredDisplay] = useState<string | null>(null)
  const [layout, setLayout] = useState<ProjectedLayout | null>(null)

  const curve = useMemo(() => createCircuitCurve(), [])
  const handleLayoutProjected = useCallback((next: ProjectedLayout) => {
    setLayout(next)
  }, [])

  const skillDefs =
    progressData.vehicleKind === 'scooter' ? SCOOTER_SKILL_DEFS : CAR_SKILL_DEFS
  const completedLessons = Math.max(
    0,
    progressData.totalLessons - progressData.lessonsRemaining
  )
  const ratio =
    progressData.totalLessons > 0
      ? Math.min(1, Math.max(0, completedLessons / progressData.totalLessons))
      : 0
  const pct = Math.round(ratio * 100)

  const targetT = useMemo(() => {
    if (progressData.licenceStage === 'passed') return 0.99
    if (
      progressData.licenceStage === 'docs_collected' ||
      progressData.licenceStage === 'll_applied'
    ) {
      return 0.02
    }
    if (progressData.licenceStage === 'failed') {
      return Math.min(0.91, Math.max(0.06, ratio * 0.92))
    }
    return Math.min(0.93, Math.max(0.02, ratio * 0.93))
  }, [progressData.licenceStage, ratio])

  const [roadProgress, setRoadProgress] = useState(targetT)

  const stageBadge = getStageBadge(progressData)
  const accentColor =
    progressData.licenceStage === 'passed'
      ? tokens.statusReady
      : tokens.accentBlue

  const rtoColor =
    progressData.licenceStage === 'passed'
      ? tokens.statusReady
      : progressData.licenceStage === 'failed'
        ? tokens.statusConflict
        : progressData.licenceStage === 'test_booked'
          ? tokens.accentBlue
          : tokens.statusWarning

  const enrichedSkills = useMemo(
    () =>
      skillDefs.map((def) => ({
        ...def,
        score: resolveSkillScore(progressData.skillScores, def.lookupKeys),
        note: resolveSkillNote(progressData.skillNotes, def.lookupKeys),
      })),
    [skillDefs, progressData.skillScores, progressData.skillNotes]
  )

  const lowestSkill = useMemo(() => {
    let pick = enrichedSkills[0]
    let minScore = Infinity
    for (const s of enrichedSkills) {
      const val = s.score === null ? 0 : s.score
      if (val < minScore) {
        minScore = val
        pick = s
      }
    }
    return pick
  }, [enrichedSkills])

  const activeSkill =
    enrichedSkills.find((s) => s.display === (selectedDisplay ?? hoveredDisplay)) ??
    lowestSkill

  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border border-border bg-card',
        className
      )}
    >
      {/* 1. True Top-Down Bird's-Eye Circuit Stage + Outward 2D Labels */}
      <div
        className="relative h-[360px] w-full md:h-[400px]"
        onClick={() => setSelectedDisplay(null)}
      >
        <Canvas
          orthographic
          dpr={[1, 2]}
          gl={{ alpha: true, antialias: true }}
          camera={{ position: [0, 20, 0], zoom: 40, near: 0.1, far: 100 }}
        >
          <TopDownProjectionSync
            curve={curve}
            vehicleKind={progressData.vehicleKind}
            onLayoutProjected={handleLayoutProjected}
          />
          <ambientLight intensity={0.78} />
          <hemisphereLight args={['#FFFFFF', '#E4E4E7', 0.65]} />
          <directionalLight position={[6, 18, 8]} intensity={0.95} />

          <ContactShadows
            position={[0, -0.02, 0]}
            opacity={0.18}
            scale={18}
            blur={2.0}
            far={4}
          />

          <CircuitRoadSurface
            curve={curve}
            progress={roadProgress}
            accentColor={accentColor}
          />

          {enrichedSkills.map((s, idx) => (
            <TopDownCheckpointFootprint
              key={s.display}
              curve={curve}
              t={s.t}
              vehicleKind={progressData.vehicleKind}
              index={idx}
              color={scoreToColor(s.score, tokens)}
              active={
                selectedDisplay === s.display || hoveredDisplay === s.display
              }
              onHoverChange={(isHover) =>
                setHoveredDisplay((prev) =>
                  isHover ? s.display : prev === s.display ? null : prev
                )
              }
              onClick={() =>
                setSelectedDisplay((prev) =>
                  prev === s.display ? null : s.display
                )
              }
            />
          ))}

          <TopDownRtoArch
            curve={curve}
            stage={progressData.licenceStage}
            tokens={tokens}
          />

          <CircuitVehicle
            curve={curve}
            data={progressData}
            tokens={tokens}
            targetT={targetT}
            onProgressUpdate={setRoadProgress}
          />
        </Canvas>

        {/* Outward XZ-projected 2D labels & Infield Center Hub */}
        {layout && (
          <div className="pointer-events-none absolute inset-0">
            {/* Infield Center Hub (z-0 inside loop) */}
            <div
              className="absolute z-0 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 text-center"
              style={{
                left: `${layout.center.leftPct}%`,
                top: `${layout.center.topPct}%`,
              }}
            >
              <div className="text-xl font-bold tracking-tight text-foreground tabular-nums sm:text-2xl">
                {completedLessons} / {progressData.totalLessons}
              </div>
              <div className="text-[11px] font-medium text-muted-foreground tabular-nums">
                {pct}% complete
              </div>
              <div className="mt-0.5 flex flex-wrap items-center justify-center gap-1">
                <Badge
                  variant={progressData.theoryTestPassed ? 'success' : 'warning'}
                  className="px-1.5 py-0 text-[10px]"
                >
                  {progressData.theoryTestPassed ? 'Theory Ready' : 'Theory Pending'}
                </Badge>
                {progressData.testVehicleReg && (
                  <Badge
                    variant="outline"
                    className="bg-card px-1.5 py-0 font-mono text-[10px]"
                  >
                    {progressData.testVehicleReg}
                  </Badge>
                )}
              </div>
            </div>

            {/* Subtle START micro-tag tucked inside inner curb */}
            <div
              className="absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded bg-card/85 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-muted-foreground"
              style={{
                left: `${layout.start.leftPct}%`,
                top: `${layout.start.topPct}%`,
              }}
            >
              START
            </div>

            {/* RTO Arch pill anchored outside south (+Z) */}
            <div
              className="absolute z-10 flex -translate-x-1/2 translate-y-0 flex-col-reverse items-center"
              style={{
                left: `${layout.rto.leftPct}%`,
                top: `${layout.rto.topPct}%`,
              }}
            >
              <div className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-card/95 px-2.5 py-1 text-[11px] font-medium text-foreground shadow-sm backdrop-blur-sm">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: rtoColor }}
                />
                <span className="hidden sm:inline">
                  RTO · {stageBadge.shortLabel}
                </span>
                <span className="text-[10px] font-semibold sm:hidden">RTO</span>
              </div>
              <span className="h-3 w-px bg-border" />
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: rtoColor }}
              />
            </div>

            {/* 4 Directional Checkpoint Pills */}
            {enrichedSkills.map((s, idx) => {
              const pt = layout.checkpoints[idx]
              const dotColor = scoreToColor(s.score, tokens)
              const isActive =
                selectedDisplay === s.display || hoveredDisplay === s.display
              return (
                <OutwardCheckpointPill
                  key={s.display}
                  dir={s.dir}
                  leftPct={pt.leftPct}
                  topPct={pt.topPct}
                  num={s.num}
                  label={s.display}
                  scoreText={s.score !== null ? `${s.score}/5` : '—'}
                  dotColor={dotColor}
                  isActive={isActive}
                  onClick={(e) => {
                    e.stopPropagation()
                    setSelectedDisplay((prev) =>
                      prev === s.display ? null : s.display
                    )
                  }}
                  onMouseEnter={() => setHoveredDisplay(s.display)}
                  onMouseLeave={() =>
                    setHoveredDisplay((prev) =>
                      prev === s.display ? null : prev
                    )
                  }
                />
              )
            })}
          </div>
        )}
      </div>

      {/* 2. Narrow-screen (<640px) named skill chips */}
      <div className="grid grid-cols-2 gap-1.5 border-t border-border bg-card px-3 py-2 sm:hidden">
        {enrichedSkills.map((s) => {
          const isSelected = selectedDisplay === s.display
          const dotColor = scoreToColor(s.score, tokens)
          return (
            <button
              key={`mob-${s.display}`}
              type="button"
              onClick={() =>
                setSelectedDisplay((prev) =>
                  prev === s.display ? null : s.display
                )
              }
              className={cn(
                'flex items-center justify-between rounded-md border px-2 py-1 text-left text-[11px] font-medium transition-colors',
                isSelected
                  ? 'border-foreground bg-muted text-foreground'
                  : 'border-border bg-card text-foreground'
              )}
            >
              <span className="flex items-center gap-1.5 truncate">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: dotColor }}
                />
                <span className="truncate">
                  {s.num}. {s.display}
                </span>
              </span>
              <span className="ml-1 text-muted-foreground tabular-nums">
                {s.score !== null ? `${s.score}/5` : '—'}
              </span>
            </button>
          )
        })}
      </div>

      {/* 3. Compact 1-line Focus / Handover Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/40 px-4 py-2 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: scoreToColor(activeSkill.score, tokens) }}
          />
          <span className="font-semibold text-foreground">
            {selectedDisplay || hoveredDisplay
              ? activeSkill.display
              : `Focus: ${activeSkill.display}`}
          </span>
          <span className="text-muted-foreground">·</span>
          <span className="truncate text-muted-foreground">
            {activeSkill.note
              ? activeSkill.note
              : activeSkill.score === null
                ? 'Not practised yet — will be covered in upcoming lessons.'
                : activeSkill.score <= 2
                  ? 'Needs extra practice before scheduling the RTO test.'
                  : activeSkill.score === 3
                    ? 'Improving steadily — repeat once more on next drive.'
                    : 'Consistent control — ready for RTO evaluation.'}
          </span>
        </div>
        <span className="shrink-0 font-medium text-muted-foreground tabular-nums">
          {stageBadge.label}
        </span>
      </div>
    </div>
  )
}

export default LearnerProgress3D
