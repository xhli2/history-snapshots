import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const file = path.join(root, 'src/data/chinaProvinces.geojson')
const tolerance = 0.018

function perpDist(p, a, b) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len = Math.hypot(dx, dy) || 1
  return Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / len
}

function simplifyOpen(points, tol) {
  if (points.length <= 2) return points
  let maxD = 0
  let idx = 0
  for (let i = 1; i < points.length - 1; i++) {
    const d = perpDist(points[i], points[0], points[points.length - 1])
    if (d > maxD) {
      maxD = d
      idx = i
    }
  }
  if (maxD > tol) {
    const left = simplifyOpen(points.slice(0, idx + 1), tol)
    const right = simplifyOpen(points.slice(idx), tol)
    return left.slice(0, -1).concat(right)
  }
  return [points[0], points[points.length - 1]]
}

function simplifyRing(ring) {
  if (!Array.isArray(ring) || ring.length < 4) return ring
  const closed = ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
  const open = closed ? ring.slice(0, -1) : ring.slice()
  const simplified = simplifyOpen(open, tolerance)
  if (simplified.length < 3) return ring
  return closed ? simplified.concat([simplified[0]]) : simplified
}

function simplifyCoords(coords, depth) {
  if (depth === 0) return simplifyRing(coords)
  return coords.map((child) => simplifyCoords(child, depth - 1))
}

function depthOf(type) {
  if (type === 'Polygon') return 1
  if (type === 'MultiPolygon') return 2
  if (type === 'LineString') return 0
  if (type === 'MultiLineString') return 1
  return -1
}

function countVertices(coords) {
  if (!Array.isArray(coords) || coords.length === 0) return 0
  if (typeof coords[0] === 'number') return 1
  return coords.reduce((sum, child) => sum + countVertices(child), 0)
}

const geo = JSON.parse(await fs.readFile(file, 'utf8'))
let before = 0
let after = 0
for (const feature of geo.features ?? []) {
  const depth = depthOf(feature.geometry?.type)
  if (depth < 0) continue
  before += countVertices(feature.geometry.coordinates)
  feature.geometry.coordinates = simplifyCoords(feature.geometry.coordinates, depth)
  after += countVertices(feature.geometry.coordinates)
}
await fs.writeFile(file, JSON.stringify(geo))
const stat = await fs.stat(file)
console.log(`vertices ${before} -> ${after}; bytes ${stat.size}`)
