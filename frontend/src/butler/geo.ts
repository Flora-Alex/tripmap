// 直线距离和顺路重排。只用经纬度算，不知道实际的路怎么走。

import type { DayView, StopId, StopView, TripView } from '@/types/butler'
import { sortVisited } from './view'

export interface LngLat {
  lng: number
  lat: number
}

export type LocatedStop = StopView & { location: LngLat }

const EARTH_RADIUS_M = 6371000
/** 这么多个以内逐一试出最短的，再多就用最近邻 */
const MAX_EXACT = 8
/** 省得比这还少，就不值得打扰用户 */
const MIN_SAVING_M = 200
/** 没去成的，同一个城市里这么远以内才建议挪；后面没有同城的日子，就得更近才算顺路 */
const SAME_CITY_M = 50000
const OTHER_CITY_M = 15000

export const isLocated = (stop: StopView): stop is LocatedStop => stop.location !== null

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180

/** 两点直线距离，米 */
export function distanceM(a: LngLat, b: LngLat): number {
  const latDelta = toRadians(b.lat - a.lat)
  const lngDelta = toRadians(b.lng - a.lng)
  const h =
    Math.sin(latDelta / 2) ** 2 +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(lngDelta / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(Math.min(1, h)))
}

/** 依次连起来的直线总长，米 */
export function pathLengthM(points: LngLat[]): number {
  let total = 0
  for (let i = 1; i < points.length; i += 1) total += distanceM(points[i - 1], points[i])
  return total
}

/** 去过的地方按先后连起来的直线总长，米。不到两个就是 0 */
export function routeLengthM(view: TripView): number {
  const byId = new Map(view.stops.map((stop) => [stop.id, stop]))
  return pathLengthM(view.route.flatMap((id) => byId.get(id)?.location ?? []))
}

/**
 * 没去成的挪到后面哪天顺路：先看同城的日子，挑景点平均位置离它最近的。
 * 同城但没有坐标可比时 meters 为 null；都不顺路返回 null。
 */
export function nearestDay(
  stop: StopView,
  city: string,
  later: DayView[]
): { index: number; meters: number | null } | null {
  const sameCity = later.filter((day) => day.city === city)
  const from = stop.location
  let best: { index: number; meters: number } | null = null
  for (const day of sameCity.length ? sameCity : later) {
    const spots = day.stops.filter(isLocated).map((item) => item.location)
    if (!from || !spots.length) continue
    const centre = {
      lng: spots.reduce((sum, spot) => sum + spot.lng, 0) / spots.length,
      lat: spots.reduce((sum, spot) => sum + spot.lat, 0) / spots.length,
    }
    const meters = distanceM(from, centre)
    if (!best || meters < best.meters) best = { index: day.index, meters }
  }
  if (!best) return sameCity.length ? { index: sameCity[0].index, meters: null } : null
  return best.meters <= (sameCity.length ? SAME_CITY_M : OTHER_CITY_M) ? best : null
}

/** 850 m / 1.2 km / 320 km */
export function formatDistance(m: number): string {
  if (m < 995) return `${Math.max(10, Math.round(m / 10) * 10)} m`
  const km = m / 1000
  return `${km < 100 ? km.toFixed(1) : Math.round(km)} km`
}

/**
 * 把当天还没去的排得更顺路。
 * 去过和没去成的留在前面不动；从最后一个去过的地方出发，一个都没去过就固定第一站。
 * beforeM / afterM 只算“出发点 + 待去的”这一段。省不到 200 米返回 null。
 */
export function tidyOrder(stops: StopView[]): { ids: StopId[]; beforeM: number; afterM: number } | null {
  const handled = stops.filter((stop) => stop.status !== 'todo')
  const todo = stops.filter((stop) => stop.status === 'todo')
  const located = todo.filter(isLocated)
  const unlocated = todo.filter((stop) => !stop.location)

  const lastVisited = sortVisited(handled).filter(isLocated).pop()
  const start = lastVisited ?? located[0]
  const free = lastVisited ? located : located.slice(1)
  if (!start || free.length < 2) return null

  const length = (order: LocatedStop[]): number => pathLengthM([start, ...order].map((stop) => stop.location))
  const best = free.length <= MAX_EXACT ? shortestOrder(start, free) : nearestOrder(start, free)
  const beforeM = Math.round(length(free))
  const afterM = Math.round(length(best))
  if (beforeM - afterM < MIN_SAVING_M) return null

  const ordered = [...handled, ...(lastVisited ? [] : [start]), ...best, ...unlocated]
  return { ids: ordered.map((stop) => stop.id), beforeM, afterM }
}

/** 逐一试所有排法，走到一半已经比最短的还长就不再往下试 */
function shortestOrder(start: LocatedStop, stops: LocatedStop[]): LocatedStop[] {
  let best = stops
  let bestLength = Infinity

  const walk = (from: LocatedStop, rest: LocatedStop[], path: LocatedStop[], length: number): void => {
    if (length >= bestLength) return
    if (!rest.length) {
      best = path
      bestLength = length
      return
    }
    for (const next of rest) {
      walk(
        next,
        rest.filter((stop) => stop !== next),
        [...path, next],
        length + distanceM(from.location, next.location)
      )
    }
  }

  walk(start, stops, [], 0)
  return best
}

function nearestOrder(start: LocatedStop, stops: LocatedStop[]): LocatedStop[] {
  const rest = [...stops]
  const path: LocatedStop[] = []
  let from = start
  while (rest.length) {
    let nearest = 0
    for (let i = 1; i < rest.length; i += 1) {
      if (distanceM(from.location, rest[i].location) < distanceM(from.location, rest[nearest].location)) {
        nearest = i
      }
    }
    from = rest.splice(nearest, 1)[0]
    path.push(from)
  }
  return path
}
