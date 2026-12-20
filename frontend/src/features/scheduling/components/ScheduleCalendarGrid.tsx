import { useMemo } from 'react'
import { MapPin } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { FleetVehicle, Instructor, ScheduledLesson } from '../types'

const START_HOUR = 6 // 06:00 IST
const END_HOUR = 20 // 20:00 IST
const TOTAL_MINUTES = (END_HOUR - START_HOUR) * 60
const HOUR_HEIGHT_PX = 64
const TOTAL_HEIGHT_PX = (END_HOUR - START_HOUR) * HOUR_HEIGHT_PX
const HOURS = Array.from(
  { length: END_HOUR - START_HOUR + 1 },
  (_, i) => START_HOUR + i
)

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export interface EmptySlotSelection {
  date: string
  startTime: string
  instructorId?: string
  vehicleId?: string
}

interface ScheduleCalendarGridProps {
  viewMode: 'daily' | 'weekly'
  groupBy: 'instructors' | 'vehicles'
  selectedDate: string
  weekDates: string[]
  todayIst: string
  nowMinutesIst: number | null
  lessons: ScheduledLesson[]
  instructors: Instructor[]
  vehicles: FleetVehicle[]
  selectedLessonId: string | null
  onSelectLesson: (lesson: ScheduledLesson) => void
  onSelectEmptySlot: (slot: EmptySlotSelection) => void
  onJumpToDay: (dateStr: string) => void
}

interface PositionedLesson {
  lesson: ScheduledLesson
  top: number
  height: number
  colIndex: number
  colCount: number
}

function parseStartMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

function formatHourLabel(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`
}

function formatDayShort(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  if (!y || !m || !d) return dateStr
  const dt = new Date(Date.UTC(y, m - 1, d))
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(dt)
}

/**
 * Compute side-by-side lane placement for overlapping lessons within a single column.
 */
function layoutColumnLessons(items: ScheduledLesson[]): PositionedLesson[] {
  if (items.length === 0) return []
  const sorted = [...items].sort((a, b) => {
    const startDiff = parseStartMinutes(a.startTime) - parseStartMinutes(b.startTime)
    if (startDiff !== 0) return startDiff
    return b.durationMinutes - a.durationMinutes
  })

  const clusters: ScheduledLesson[][] = []
  let currentCluster: ScheduledLesson[] = []
  let clusterEnd = -1

  for (const lesson of sorted) {
    const start = parseStartMinutes(lesson.startTime)
    const end = start + lesson.durationMinutes
    if (currentCluster.length === 0 || start < clusterEnd) {
      currentCluster.push(lesson)
      clusterEnd = Math.max(clusterEnd, end)
    } else {
      clusters.push(currentCluster)
      currentCluster = [lesson]
      clusterEnd = end
    }
  }
  if (currentCluster.length > 0) clusters.push(currentCluster)

  const positioned: PositionedLesson[] = []
  for (const cluster of clusters) {
    const laneEnds: number[] = []
    const assignments: Array<{ lesson: ScheduledLesson; colIndex: number }> = []

    for (const lesson of cluster) {
      const start = parseStartMinutes(lesson.startTime)
      const end = start + lesson.durationMinutes
      let lane = laneEnds.findIndex((laneEnd) => laneEnd <= start)
      if (lane === -1) {
        lane = laneEnds.length
        laneEnds.push(end)
      } else {
        laneEnds[lane] = end
      }
      assignments.push({ lesson, colIndex: lane })
    }

    const colCount = Math.max(1, laneEnds.length)
    for (const { lesson, colIndex } of assignments) {
      const rawStart = parseStartMinutes(lesson.startTime)
      const clampedStart = Math.max(START_HOUR * 60, rawStart)
      const clampedEnd = Math.min(END_HOUR * 60, rawStart + lesson.durationMinutes)
      const offsetMins = clampedStart - START_HOUR * 60
      const durMins = Math.max(22, clampedEnd - clampedStart)
      positioned.push({
        lesson,
        top: (offsetMins / 60) * HOUR_HEIGHT_PX,
        height: (durMins / 60) * HOUR_HEIGHT_PX,
        colIndex,
        colCount,
      })
    }
  }

  return positioned
}

function getBlockClasses(lesson: ScheduledLesson, isSelected: boolean): string {
  const isCancelled = lesson.status === 'cancelled'
  const isCompleted = lesson.status === 'completed'
  const isReassigned = lesson.rawStatus === 'reassigned'
  const isScooter = lesson.lessonType === 'scooter'

  const base = isCancelled
    ? 'bg-muted/70 border-border text-muted-foreground opacity-65 line-through border-l-status-conflict'
    : isCompleted
      ? 'bg-status-ready-muted/90 border-status-ready-border text-status-ready-foreground border-l-status-ready'
      : isReassigned
        ? 'bg-status-warning-muted/90 border-status-warning-border text-status-warning-foreground border-l-status-warning'
        : isScooter
          ? 'bg-sky-50 border-sky-200 text-sky-950 border-l-sky-600 dark:bg-sky-950/50 dark:border-sky-800 dark:text-sky-100'
          : 'bg-primary/8 border-primary/25 text-foreground border-l-primary'

  return cn(
    'absolute z-10 overflow-hidden rounded-md border border-l-[3px] px-1.5 py-1 text-left transition-shadow hover:z-20 hover:shadow-sm',
    base,
    isSelected && 'z-30 ring-2 ring-accent-blue ring-offset-1 shadow-md'
  )
}

function CurrentTimeLine({ nowMinutesIst }: { nowMinutesIst: number | null }) {
  if (
    nowMinutesIst === null ||
    nowMinutesIst < START_HOUR * 60 ||
    nowMinutesIst > END_HOUR * 60
  ) {
    return null
  }
  const top = ((nowMinutesIst - START_HOUR * 60) / 60) * HOUR_HEIGHT_PX
  return (
    <div
      className="pointer-events-none absolute right-0 left-0 z-20 flex items-center"
      style={{ top }}
    >
      <span className="-ml-1 size-2 rounded-full bg-status-conflict" />
      <div className="h-[2px] w-full bg-status-conflict" />
    </div>
  )
}

export function ScheduleCalendarGrid({
  viewMode,
  groupBy,
  selectedDate,
  weekDates,
  todayIst,
  nowMinutesIst,
  lessons,
  instructors,
  vehicles,
  selectedLessonId,
  onSelectLesson,
  onSelectEmptySlot,
  onJumpToDay,
}: ScheduleCalendarGridProps) {
  const dailyColumns = useMemo(() => {
    if (groupBy === 'vehicles') {
      const relevantVehicles =
        vehicles.length > 0
          ? vehicles
          : Array.from(
              new Map(
                lessons.map((l) => [
                  l.vehicleId,
                  {
                    id: l.vehicleId,
                    registrationNumber: l.vehicleRegistration,
                    model: l.vehicleModel || '',
                    vehicleType: l.lessonType === 'scooter' ? 'scooter' : 'car',
                  },
                ])
              ).values()
            )
      return relevantVehicles.map((v) => ({
        id: v.id,
        title: v.registrationNumber,
        subtitle: v.model || (v.vehicleType === 'scooter' ? 'Scooter' : 'Car'),
        isVehicle: true,
      }))
    }
    const activeInstructors = instructors.filter((i) => i.status === 'active')
    const list = activeInstructors.length > 0 ? activeInstructors : instructors
    return list.map((inst) => ({
      id: inst.id,
      title: inst.name,
      subtitle: `${inst.availableFrom}–${inst.availableTo}`,
      isVehicle: false,
    }))
  }, [groupBy, instructors, vehicles, lessons])

  const handleGridClick = (
    e: React.MouseEvent<HTMLDivElement>,
    dateStr: string,
    extra?: { instructorId?: string; vehicleId?: string }
  ) => {
    if (e.target !== e.currentTarget) return
    const rect = e.currentTarget.getBoundingClientRect()
    const y = Math.max(0, e.clientY - rect.top)
    const rawMinutes = START_HOUR * 60 + Math.floor((y / HOUR_HEIGHT_PX) * 60)
    const snapped = Math.min(
      END_HOUR * 60 - 45,
      Math.max(START_HOUR * 60, Math.floor(rawMinutes / 30) * 30)
    )
    const hh = String(Math.floor(snapped / 60)).padStart(2, '0')
    const mm = String(snapped % 60).padStart(2, '0')
    onSelectEmptySlot({
      date: dateStr,
      startTime: `${hh}:${mm}`,
      ...extra,
    })
  }

  if (viewMode === 'daily') {
    const isToday = selectedDate === todayIst
    return (
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <div className="min-w-max">
          {/* Header Row */}
          <div className="sticky top-0 z-30 flex border-b border-border bg-card">
            <div className="sticky left-0 z-40 flex w-16 shrink-0 items-center justify-center border-r border-border bg-card px-2 py-2.5 text-[11px] font-medium text-muted-foreground">
              IST
            </div>
            {dailyColumns.length === 0 ? (
              <div className="flex-1 px-4 py-3 text-xs text-muted-foreground">
                No {groupBy} available
              </div>
            ) : (
              dailyColumns.map((col) => (
                <div
                  key={col.id}
                  className="w-44 shrink-0 border-r border-border px-2.5 py-2 last:border-r-0"
                >
                  <p className="truncate text-xs font-semibold text-foreground">
                    {col.title}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                    {col.subtitle}
                  </p>
                </div>
              ))
            )}
          </div>

          {/* Time Grid Body */}
          <div className="flex" style={{ height: TOTAL_HEIGHT_PX }}>
            {/* Sticky IST Time Gutter */}
            <div className="sticky left-0 z-20 w-16 shrink-0 border-r border-border bg-card">
              {HOURS.map((hour, idx) => (
                <div
                  key={hour}
                  className="relative"
                  style={{
                    height: idx === HOURS.length - 1 ? 0 : HOUR_HEIGHT_PX,
                  }}
                >
                  <span className="absolute -top-2 right-2 text-[10px] font-medium text-muted-foreground tabular-nums">
                    {formatHourLabel(hour)}
                  </span>
                </div>
              ))}
            </div>

            {/* Resource Columns */}
            {dailyColumns.map((col) => {
              const colLessons = lessons.filter(
                (l) =>
                  l.date === selectedDate &&
                  (col.isVehicle
                    ? l.vehicleId === col.id
                    : l.instructorId === col.id)
              )
              const positioned = layoutColumnLessons(colLessons)

              return (
                <div
                  key={col.id}
                  onClick={(e) =>
                    handleGridClick(
                      e,
                      selectedDate,
                      col.isVehicle
                        ? { vehicleId: col.id }
                        : { instructorId: col.id }
                    )
                  }
                  className="relative w-44 shrink-0 cursor-pointer border-r border-border last:border-r-0"
                  title="Click an empty slot to schedule a lesson"
                >
                  {/* Hour & half-hour gridlines */}
                  {HOURS.slice(0, -1).map((hour) => (
                    <div
                      key={hour}
                      className="pointer-events-none border-b border-border/70"
                      style={{ height: HOUR_HEIGHT_PX }}
                    >
                      <div
                        className="border-b border-dashed border-border/40"
                        style={{ height: HOUR_HEIGHT_PX / 2 }}
                      />
                    </div>
                  ))}

                  {isToday && <CurrentTimeLine nowMinutesIst={nowMinutesIst} />}

                  {positioned.map(({ lesson, top, height, colIndex, colCount }) => {
                    const widthPct = 100 / colCount
                    const leftPct = colIndex * widthPct
                    const isSelected = lesson.id === selectedLessonId
                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onSelectLesson(lesson)
                        }}
                        style={{
                          top,
                          height,
                          left: `calc(${leftPct}% + 2px)`,
                          width: `calc(${widthPct}% - 4px)`,
                        }}
                        className={getBlockClasses(lesson, isSelected)}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-semibold tabular-nums">
                            {lesson.startTime}
                          </span>
                          {lesson.homePickup && (
                            <MapPin className="size-2.5 shrink-0 text-accent-blue" />
                          )}
                        </div>
                        <p className="truncate text-[11px] font-semibold leading-tight">
                          {lesson.learnerName}
                        </p>
                        {height >= 42 && (
                          <p className="truncate text-[10px] opacity-80 font-mono">
                            {lesson.vehicleRegistration}
                          </p>
                        )}
                      </button>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    )
  }

  // Weekly 7-Day View
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <div className="min-w-[840px]">
        {/* Day Headers */}
        <div className="sticky top-0 z-30 grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-border bg-card">
          <div className="flex items-center justify-center border-r border-border px-2 py-2.5 text-[11px] font-medium text-muted-foreground">
            IST
          </div>
          {weekDates.map((dateStr, idx) => {
            const isToday = dateStr === todayIst
            const count = lessons.filter(
              (l) => l.date === dateStr && l.status !== 'cancelled'
            ).length
            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => onJumpToDay(dateStr)}
                className={cn(
                  'border-r border-border px-2 py-2 text-left transition-colors last:border-r-0 hover:bg-muted/50',
                  isToday && 'bg-accent-blue/8'
                )}
                title={`Open daily view for ${dateStr}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={cn(
                      'text-xs font-semibold',
                      isToday ? 'text-accent-blue' : 'text-foreground'
                    )}
                  >
                    {DAY_NAMES[idx]}
                  </span>
                  {count > 0 && (
                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
                      {count}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground tabular-nums">
                  {formatDayShort(dateStr)}
                </p>
              </button>
            )
          })}
        </div>

        {/* Weekly Body */}
        <div
          className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))]"
          style={{ height: TOTAL_HEIGHT_PX }}
        >
          {/* IST Time Gutter */}
          <div className="border-r border-border bg-card">
            {HOURS.map((hour, idx) => (
              <div
                key={hour}
                className="relative"
                style={{
                  height: idx === HOURS.length - 1 ? 0 : HOUR_HEIGHT_PX,
                }}
              >
                <span className="absolute -top-2 right-2 text-[10px] font-medium text-muted-foreground tabular-nums">
                  {formatHourLabel(hour)}
                </span>
              </div>
            ))}
          </div>

          {weekDates.map((dateStr) => {
            const isToday = dateStr === todayIst
            const dayLessons = lessons.filter((l) => l.date === dateStr)
            const positioned = layoutColumnLessons(dayLessons)
            return (
              <div
                key={dateStr}
                onClick={(e) => handleGridClick(e, dateStr)}
                className={cn(
                  'relative cursor-pointer border-r border-border last:border-r-0',
                  isToday && 'bg-accent-blue/[0.025]'
                )}
                title="Click an empty slot to schedule a lesson"
              >
                {HOURS.slice(0, -1).map((hour) => (
                  <div
                    key={hour}
                    className="pointer-events-none border-b border-border/70"
                    style={{ height: HOUR_HEIGHT_PX }}
                  >
                    <div
                      className="border-b border-dashed border-border/40"
                      style={{ height: HOUR_HEIGHT_PX / 2 }}
                    />
                  </div>
                ))}

                {isToday && <CurrentTimeLine nowMinutesIst={nowMinutesIst} />}

                {positioned.map(({ lesson, top, height, colIndex, colCount }) => {
                  const widthPct = 100 / Math.min(colCount, 3)
                  const visualCol = Math.min(colIndex, 2)
                  const leftPct = visualCol * widthPct
                  const isSelected = lesson.id === selectedLessonId
                  if (colCount > 3 && colIndex >= 3) return null
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        onSelectLesson(lesson)
                      }}
                      style={{
                        top,
                        height,
                        left: `calc(${leftPct}% + 1px)`,
                        width: `calc(${widthPct}% - 2px)`,
                      }}
                      className={getBlockClasses(lesson, isSelected)}
                    >
                      <div className="flex items-center justify-between gap-0.5">
                        <span className="text-[10px] font-semibold tabular-nums">
                          {lesson.startTime}
                        </span>
                        {lesson.homePickup && (
                          <MapPin className="size-2.5 shrink-0 text-accent-blue" />
                        )}
                      </div>
                      <p className="truncate text-[10px] font-medium leading-tight">
                        {lesson.learnerName}
                      </p>
                      {colCount > 3 && colIndex === 2 && (
                        <p className="text-[9px] font-semibold text-muted-foreground">
                          +{colCount - 2} more
                        </p>
                      )}
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export { TOTAL_MINUTES }
