export const XUEDAO_SOURCE_SHA256 = 'bc4f03e0fc930bd926380413bcf3af8f999b7898160b3a9999565ba79e7d8f9a'
export const STREET_AXIS = { eastX: 125, westX: -125, slopeZ: 0.655, normalX: 0.549, normalZ: -0.836, roadWidthM: 6.8 } as const

type Side = 'south' | 'north'
type Slice = [number, number]
export interface XuedaoFootprint {
  id: string
  legacyAlias?: 'XD-A01'
  side: Side
  center: [number, number]
  bounds: [number, number, number, number]
  heightM: number
  eastToWest: number
  streetOffsetM: number
  slices: { roof: Slice[], stone?: Slice[], facade?: Slice[], glass?: Slice[] }
}

// Roof components share triangle edges. Walls share their XZ corners and
// window endpoints sit 8% in from each end of the corresponding wall.
export const XUEDAO_FOOTPRINTS: readonly XuedaoFootprint[] = [
  {id: 'XD-S01', side: 'south', center: [148.57295, 111.28565], bounds: [147.1459, 107.9047, 150.0, 114.6666], heightM: 5.0, eastToWest: 0, streetOffsetM: -11.4683, slices: {roof: [[2340, 24]], facade: [[1524, 24]]}},
  {id: 'XD-S02', side: 'south', center: [142.6653, 130.84995], bounds: [135.3306, 119.756, 150.0, 141.9439], heightM: 5.0, eastToWest: 0, streetOffsetM: -31.0673, slices: {roof: [[2304, 36]], facade: [[1488, 36]], glass: [[1032, 6]]}},
  {id: 'XD-S03', side: 'south', center: [137.2713, 103.4968], bounds: [124.5426, 78.5045, 150.0, 128.4891], heightM: 26.0, eastToWest: 0, streetOffsetM: -11.1614, slices: {roof: [[2676, 36]], facade: [[1776, 36]], glass: [[1344, 42]]}},
  {id: 'XD-S04', side: 'south', center: [126.08375, 136.1623], bounds: [115.2958, 122.3246, 136.8717, 150.0], heightM: 44.0, eastToWest: 0, streetOffsetM: -44.6117, slices: {roof: [[2760, 72]], facade: [[1812, 72]], glass: [[1428, 312]]}},
  {id: 'XD-N01', side: 'north', center: [117.86435, 46.03845], bounds: [96.2885, 23.1783, 139.4402, 68.8986], heightM: 5.0, eastToWest: 0.02854, streetOffsetM: 26.2194, slices: {roof: [[1752, 36]], facade: [[1272, 36]], glass: [[816, 24]]}},
  {id: 'XD-N02', side: 'north', center: [97.31595, 18.55495], bounds: [84.4732, 1.0888, 110.1587, 36.0211], heightM: 5.0, eastToWest: 0.11074, streetOffsetM: 37.9145, slices: {roof: [[1824, 36]], stone: [[480, 36]], glass: [[864, 24]]}},
  {id: 'XD-S05', side: 'south', center: [96.8022, 114.6189], bounds: [82.4183, 93.043, 111.1861, 136.1948], heightM: 11.0, eastToWest: 0.11279, streetOffsetM: -42.677, slices: {roof: [[2580, 36]], stone: [[864, 36]], glass: [[1062, 72]]}},
  {id: 'XD-N03', side: 'north', center: [76.2538, 37.3054], bounds: [62.8973, 26.2606, 89.6103, 48.3502], heightM: 5.0, eastToWest: 0.19498, streetOffsetM: 10.676, slices: {roof: [[1788, 36]], facade: [[1308, 36]], glass: [[840, 24]]}},
  {id: 'XD-S06', side: 'south', center: [70.0893, 94.5842], bounds: [60.8425, 85.3374, 79.3361, 103.831], heightM: 5.0, eastToWest: 0.21964, streetOffsetM: -40.5934, slices: {roof: [[2136, 168]], stone: [[648, 168]], glass: [[984, 48]]}},
  {id: 'XD-N04', side: 'north', center: [41.32145, 1.60245], bounds: [11.0125, -24.5968, 71.6304, 27.8017], heightM: 5.0, eastToWest: 0.33471, streetOffsetM: 21.3458, slices: {roof: [[1896, 36]], facade: [[1380, 36]], glass: [[912, 24]]}},
  {id: 'XD-S07', side: 'south', center: [-5.42625, 34.48], bounds: [-26.4884, 15.9864, 15.6359, 52.9736], heightM: 5.0, eastToWest: 0.52171, streetOffsetM: -31.8043, slices: {roof: [[1932, 132]], stone: [[516, 132]], glass: [[936, 36]]}},
  {id: 'XD-N05', side: 'north', center: [-11.0771, -50.28235], bounds: [-54.2288, -93.4341, 32.0746, -7.1306], heightM: 5.0, eastToWest: 0.54431, streetOffsetM: 35.9547, slices: {roof: [[1308, 204]], facade: [[936, 204]], glass: [[624, 108]]}},
  {id: 'XD-N06', side: 'north', center: [-18.78275, -48.2275], bounds: [-26.4884, -55.9332, -11.0771, -40.5218], heightM: 5.0, eastToWest: 0.57513, streetOffsetM: 30.0065, slices: {roof: [[1272, 36]], stone: [[336, 36]], glass: [[600, 24]]}},
  {id: 'XD-S08', side: 'south', center: [-30.5981, -1.22295], bounds: [-45.4957, -14.8363, -15.7005, 12.3904], heightM: 5.0, eastToWest: 0.62239, streetOffsetM: -15.776, slices: {roof: [[540, 36]], stone: [[144, 36]], glass: [[312, 24]]}, legacyAlias: 'XD-A01'},
  {id: 'XD-S09', side: 'south', center: [-40.6155, 16.5001], bounds: [-52.174, 3.6573, -29.057, 29.3429], heightM: 5.0, eastToWest: 0.66246, streetOffsetM: -36.092, slices: {roof: [[360, 36]], facade: [[252, 36]], glass: [[192, 24]]}},
  {id: 'XD-N07', side: 'north', center: [-55.5131, -56.70375], bounds: [-79.4007, -74.9405, -31.6255, -38.467], heightM: 5.0, eastToWest: 0.72205, streetOffsetM: 16.9276, slices: {roof: [[612, 36]], facade: [[432, 36]], glass: [[360, 24]]}},
  {id: 'XD-S10', side: 'south', center: [-58.08165, 8.2807], bounds: [-70.6676, -6.1032, -45.4957, 22.6646], heightM: 5.0, eastToWest: 0.73233, streetOffsetM: -38.8095, slices: {roof: [[432, 36]], stone: [[108, 36]], glass: [[240, 24]]}},
  {id: 'XD-S11', side: 'south', center: [-61.9345, -21.25765], bounds: [-85.0515, -39.4944, -38.8175, -3.0209], heightM: 5.0, eastToWest: 0.74774, streetOffsetM: -16.2306, slices: {roof: [[504, 36]], facade: [[360, 36]], glass: [[288, 24]]}},
  {id: 'XD-S12', side: 'south', center: [-78.6301, -7.6443], bounds: [-95.8394, -22.0282, -61.4208, 6.7396], heightM: 5.0, eastToWest: 0.81452, streetOffsetM: -36.7773, slices: {roof: [[468, 36]], facade: [[324, 36]], glass: [[264, 24]]}},
  {id: 'XD-N08', side: 'north', center: [-89.93175, -101.65345], bounds: [-112.2782, -125.7979, -67.5853, -77.509], heightM: 5.0, eastToWest: 0.85973, streetOffsetM: 35.6098, slices: {roof: [[888, 156]], facade: [[612, 156]], glass: [[438, 84]]}},
  {id: 'XD-S13', side: 'south', center: [-117.2689, -31.27505], bounds: [-150.0, -53.3646, -84.5378, -9.1855], heightM: 5.0, eastToWest: 0.96908, streetOffsetM: -38.2347, slices: {roof: [[648, 96]], stone: [[180, 96]], glass: [[384, 36]]}},
  {id: 'XD-N09', side: 'north', center: [-130.88225, -126.0836], bounds: [-150.0, -150.0, -111.7645, -102.1672], heightM: 5.0, eastToWest: 1, streetOffsetM: 33.5515, slices: {roof: [[744, 144]], facade: [[468, 144]], glass: [[420, 18]]}},
]

export function getFootprintById(idOrAlias: string) {
  return XUEDAO_FOOTPRINTS.find(f => f.id === idOrAlias || f.legacyAlias === idOrAlias)
}

function nearby(x: number, z: number, side?: Side) {
  return XUEDAO_FOOTPRINTS.filter(f => !side || f.side === side)
    .map(f => ({ f, distance: Math.hypot(x - f.center[0], z - f.center[1]) }))
    .sort((a, b) => a.distance - b.distance)
}

export function findNearestFootprint(x: number, z: number, side?: Side, maxDistM = Infinity) {
  return nearby(x, z, side).find(item => item.distance <= maxDistM)?.f
}

type RouteMode = 'east_west_roundtrip' | 'west_east_roundtrip' | 'east_to_west' | 'west_to_east'
export interface WalkFrameLocation {
  segment: 'east_to_west_south' | 'west_to_east_north' | 'west_intersection' | 'east_intersection'
  facing: Side | 'west_intersection' | 'east_intersection'
  eastToWest: number
  approxX: number
  approxZ: number
  primaryFootprints: XuedaoFootprint[]
}

export function locateWalkFrame(timeSec: number, durationSec: number, routeMode: RouteMode = 'east_west_roundtrip'): WalkFrameLocation {
  if (!Number.isFinite(timeSec) || !Number.isFinite(durationSec) || durationSec <= 0) throw new RangeError('Invalid walk time')
  const t = Math.max(0, Math.min(1, timeSec / durationSec))
  const roundtrip = routeMode.endsWith('_roundtrip')
  const fromEast = routeMode.startsWith('east')
  const turning = roundtrip && t >= .45 && t <= .55
  const westbound = roundtrip && t > .55 ? !fromEast : fromEast
  const progress = roundtrip ? Math.min(1, Math.min(t, 1 - t) / .45) : t
  const eastToWest = fromEast ? progress : 1 - progress
  const approxX = STREET_AXIS.eastX + eastToWest * (STREET_AXIS.westX - STREET_AXIS.eastX)
  const approxZ = approxX * STREET_AXIS.slopeZ
  const side = westbound ? 'south' : 'north'
  const intersection = fromEast ? 'west_intersection' : 'east_intersection'
  return {
    segment: turning ? intersection : westbound ? 'east_to_west_south' : 'west_to_east_north',
    facing: turning ? intersection : side,
    eastToWest, approxX, approxZ,
    primaryFootprints: nearby(approxX, approxZ, turning ? undefined : side).slice(0, 3).map(item => item.f)
  }
}
