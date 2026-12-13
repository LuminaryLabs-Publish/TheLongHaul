import {regionalLamps} from './regional-roadside.mjs';
import {planForestCell,planHighwayVerge} from './forest-population.mjs';
import { freightTerminalGroundHeight, terminalLocalPoint } from './freight-terminal-start.mjs';
import {ROAD_V3_VERSION,roadV3TerrainHeight} from './road-v3-geometry.mjs';
import { landscapeTint } from './landscape-style.mjs';
import { roadCrossSection, roadTerrainHeight } from "./road-surface.mjs";
import { roadSegmentsNear } from "./road-spatial-index.mjs";
import { roadJunctionsInCell,JUNCTION_TERRAIN_SEGMENTS } from "./road-junction-clearance.mjs";
import { CELL_SIZE, TAU, clone, clamp, hashText, segmentInfo } from "./shared.mjs";
import { roadElevation, terrainNoise, naturalTerrainHeight } from "./world-base.mjs";

export function createCourseCellDescriptor(course, cell, options = {}) {
  const bounds = cell.bounds;
  const [cx, cz] = cell.coordinates;
  let terrainSegments = Math.max(8, Math.floor(Number(options.terrainSegments ?? 20)));
  const suppliedSampleHeight = typeof options.sampleHeight === "function" ? options.sampleHeight : null;
  const sampleSurface = typeof options.sampleSurface === "function" ? options.sampleSurface : null;
  const terrainRoadSegments = [];
  const ownedRoadSegments = [];
  const localRoadSamples = [];

  for (const {edge,segmentIndex, a:sourceA, b:sourceB} of roadSegmentsNear(course,bounds)) {
      const index=segmentIndex+1;
      const minX = Math.min(sourceA.x, sourceB.x), maxX = Math.max(sourceA.x, sourceB.x), minZ = Math.min(sourceA.z, sourceB.z), maxZ = Math.max(sourceA.z, sourceB.z);
      if (maxX < bounds.minX - 48 || minX > bounds.maxX + 48 || maxZ < bounds.minZ - 48 || minZ > bounds.maxZ + 48) continue;
      const heightAtRoadPoint = (point, t) => suppliedSampleHeight?.(point.x, point.z) ?? roadElevation(course, { x: point.x, z: point.z, t, distance: 0, edge, segmentIndex });
      const a = edge.modular ? { ...sourceA, y: sourceA.y - .12 } : { x: sourceA.x, y: heightAtRoadPoint(sourceA, 0) + 0.12, z: sourceA.z };
      const b = edge.modular ? { ...sourceB, y: sourceB.y - .12 } : { x: sourceB.x, y: heightAtRoadPoint(sourceB, 1) + 0.12, z: sourceB.z };
      const segment = { id: `${edge.id}:${index - 1}`, edgeId: edge.id, branchId: edge.branchId, branchName: edge.branchName, type: edge.type, roadClass: edge.roadClass ?? "paved-regional", surface: edge.surface ?? (edge.type === "rough-shortcut" ? "dirt" : "paved"), width: edge.width, laneCount: edge.laneCount, laneWidth: edge.laneWidth, roughness: edge.roughness, a, b, modular: Boolean(edge.modular), chunk: edge.chunk };
      if (edge.modular) { segment.width = roadCrossSection(edge, segmentIndex, .5).width; segment.laneFactor = (a.laneFactor + b.laneFactor) / 2; }
      terrainRoadSegments.push(segment);
      localRoadSamples.push({ a: sourceA, b: sourceB, edge, segmentIndex });
      const midpointX = (a.x + b.x) * 0.5, midpointZ = (a.z + b.z) * 0.5;
      if (midpointX >= bounds.minX && midpointX < bounds.maxX && midpointZ >= bounds.minZ && midpointZ < bounds.maxZ) ownedRoadSegments.push(segment);
  }

  // The normal 10 m grid can span an entire narrow junction in one triangle.
  // Refine only cells containing road intersections, preserving the same
  // authoritative height function for worker, main thread, and truck support.
  const junctionDetail=course?.generatorVersion===ROAD_V3_VERSION&&
    roadJunctionsInCell(course,bounds,{maxResults:1}).length>0;
  // The actual worker/main-thread V3 runtime requests 16 samples. Explicit
  // 8-sample inspection/LOD fixtures retain their requested budget.
  const highDetailJunction=junctionDetail&&terrainSegments>=12;
  if(highDetailJunction)terrainSegments=Math.max(terrainSegments,JUNCTION_TERRAIN_SEGMENTS);
  const meshClearancePad=highDetailJunction?CELL_SIZE/terrainSegments*Math.SQRT2+.6:0;

  const localHeightRaw = suppliedSampleHeight ?? ((x, z) => {
    const natural = naturalTerrainHeight(course, x, z);
    if (course?.generatorVersion === ROAD_V3_VERSION) return roadV3TerrainHeight(natural, course, {x,z,meshClearancePad});
    let best = null;
    for (const road of localRoadSamples) {
      const info = segmentInfo({ x, z }, road.a, road.b);
      if (!best || info.distance < best.distance) best = { ...info, edge: road.edge, segmentIndex: road.segmentIndex };
    }
    if (!best) return natural;
    if (best.edge?.modular) return roadTerrainHeight(natural, best, x, z, true, CELL_SIZE / terrainSegments * Math.SQRT2);
    const flattenRadius = best.edge.width * 0.78 + 16;
    const blend = clamp(1 - best.distance / flattenRadius, 0, 1);
    const smoothBlend = blend * blend * (3 - 2 * blend);
    return natural + (roadElevation(course, best) - natural) * smoothBlend;
  });
  const localHeight = (x,z)=>freightTerminalGroundHeight(course,x,z,localHeightRaw(x,z));
  const localSurface = (x, z) => sampleSurface?.(x, z) ?? null;
  const roundabouts = [];
  const roundaboutData = course.roundabouts?.length ? course.roundabouts : (course.optionalRoads ?? [])
    .filter((road) => road.junction === "roundabout" && road.center)
    .map((road) => ({ id: road.roundaboutId ?? road.id, center: road.center, radius: road.radius, roadWidth: road.roadWidth, approaches: road.approaches ?? [] }));
  for (const roundabout of roundaboutData) {
    const center = roundabout.center;
    if (!center || !Number.isFinite(center.x) || !Number.isFinite(center.z)) continue;
    const ownsIsland = center.x >= bounds.minX && center.x < bounds.maxX && center.z >= bounds.minZ && center.z < bounds.maxZ;
    const radius = Math.max(0, Number(roundabout.radius) || 54);
    const roadWidth = Math.max(6, Number(roundabout.roadWidth) || 10);
    const islandRadius = Math.max(0, radius - Math.max(roadWidth * 0.55 + 1.4, roadWidth * 0.5) - 1.6);
    const yields = [];
    for (const approach of roundabout.approaches ?? []) {
      if (approach.yield !== true || !approach.node || !Number.isFinite(approach.node.x) || !Number.isFinite(approach.node.z)) continue;
      const heading = Number.isFinite(approach.heading)
        ? approach.heading
        : Math.atan2(approach.node.x - approach.from?.x, approach.node.z - approach.from?.z);
      const distanceBeforeRing = Math.max(5, roadWidth * 0.85);
      const x = approach.node.x - Math.sin(heading) * distanceBeforeRing;
      const z = approach.node.z - Math.cos(heading) * distanceBeforeRing;
      if (x < bounds.minX || x >= bounds.maxX || z < bounds.minZ || z >= bounds.maxZ) continue;
      yields.push({ id: `${roundabout.id}:${approach.id}:yield`, x, y: localHeight(x, z) + 0.24, z, heading, width: Math.max(6, Number(approach.width) || roadWidth) });
    }
    if (ownsIsland || yields.length) {
      roundabouts.push({
        id: roundabout.id,
        island: ownsIsland ? { x: center.x, y: localHeight(center.x, center.z) + 0.12, z: center.z, radius: islandRadius } : null,
        yields
      });
    }
  }
  const heights = [];
  const colors = [];
  for (let iz = 0; iz <= terrainSegments; iz += 1) {
    for (let ix = 0; ix <= terrainSegments; ix += 1) {
      const x = bounds.minX + (ix / terrainSegments) * CELL_SIZE;
      const z = bounds.minZ + (iz / terrainSegments) * CELL_SIZE;
      const y = localHeight(x, z);
      heights.push(y);
      if(course.generatorVersion==='long-haul-endless-v2'||course.generatorVersion===ROAD_V3_VERSION){
        const [r,g,b]=landscapeTint(course.seed,x,z,y);
        colors.push({r,g,b});
        continue;
      }
      const surface = localSurface(x, z);
      const moisture = (hashText(`${course.seed}:moisture:${Math.floor(x / 24)}:${Math.floor(z / 24)}`) & 0xffff) / 0xffff;
      const elevation = clamp((y + 18) / 46, 0, 1);
      const roadTint = surface?.surface === "road" ? 0.045 : surface?.surface === "shoulder" ? 0.02 : 0;
      colors.push({ r: 0.19 + moisture * 0.1 + elevation * 0.09 + roadTint, g: 0.32 + moisture * 0.19 - elevation * 0.035 - roadTint * 0.7, b: 0.15 + moisture * 0.07 + elevation * 0.07 - roadTint * 0.5 });
    }
  }

  const roads = ownedRoadSegments;
  const depots = course.depots.filter((depot) => depot.x >= bounds.minX && depot.x < bounds.maxX && depot.z >= bounds.minZ && depot.z < bounds.maxZ);
  const signs = course.signs.filter((sign) => sign.x >= bounds.minX && sign.x < bounds.maxX && sign.z >= bounds.minZ && sign.z < bounds.maxZ);
  const vegetation = [];
  const grass = [];
  const rocks = [];
  const scenery = [];
  const seedOffset = hashText(`${course.seed}:${cx}:${cz}`);
  const randomAt = (index, salt) => (hashText(`${seedOffset}:${salt}:${index}`) & 0xffffff) / 0xffffff;
  const clusterCount = 5 + Math.floor(randomAt(0, "clusters") * 6);

  const insideTerminal = (x,z) => {
    if(!course.freightTerminal)return false;
    const point=terminalLocalPoint(course.freightTerminal,{x,y:0,z});
    return point.x>-330&&point.x<60&&point.z>-240&&point.z<230;
  };
  const blockedByRoad = (x, z, extra = 0) => {
    if(insideTerminal(x,z))return true;
    const semantic = localSurface(x, z);
    if (semantic?.surface === "road" || semantic?.surface === "shoulder") return true;
    return terrainRoadSegments.some((road) => {
      const dx = road.b.x - road.a.x, dz = road.b.z - road.a.z, length2 = dx * dx + dz * dz || 1;
      const t = clamp(((x - road.a.x) * dx + (z - road.a.z) * dz) / length2, 0, 1);
      return Math.hypot(x - (road.a.x + dx * t), z - (road.a.z + dz * t)) < road.width * 0.7 + extra;
    });
  };
  // The island is a single solid barrier, even when its footprint crosses
  // cell boundaries. Keep procedural vegetation out of the whole footprint.
  const insideRoundaboutIsland = (x, z) => roundaboutData.some((roundabout) => {
    const center = roundabout.center;
    if (!center || !Number.isFinite(center.x) || !Number.isFinite(center.z)) return false;
    const radius = Math.max(0, Number(roundabout.radius) || 54);
    const width = Math.max(6, Number(roundabout.roadWidth) || 10);
    const islandRadius = Math.max(0, radius - Math.max(width * 0.55 + 1.4, width * 0.5) - 1.6);
    return Math.hypot(x - center.x, z - center.z) < islandRadius + 2;
  });
  const obstructsJunctionOrSign = (x, z, edgeId) => {
    if (insideRoundaboutIsland(x, z)) return true;
    if (course.signs.some((sign) => Math.hypot(sign.x - x, sign.z - z) < 8)) return true;
    return terrainRoadSegments.some((other) => other.edgeId !== edgeId &&
      segmentInfo({ x, z }, other.a, other.b).distance < other.width * 0.5 + 2);
  };

  // V3 scenery is authored by the environment-tile system, never this legacy generator.
  // Keep older saved V1/V2 placement behavior and all terrain/road contracts.
  if (course.generatorVersion !== ROAD_V3_VERSION) {
  for (let cluster = 0; cluster < clusterCount; cluster += 1) {
    const centerX = bounds.minX + 18 + randomAt(cluster, "cx") * (CELL_SIZE - 36);
    const centerZ = bounds.minZ + 18 + randomAt(cluster, "cz") * (CELL_SIZE - 36);
    const clusterSize = 4 + Math.floor(randomAt(cluster, "count") * 9);
    if (randomAt(cluster, "open") > 0.78) continue;
    for (let item = 0; item < clusterSize; item += 1) {
      const index = cluster * 23 + item;
      const angle = randomAt(index, "angle") * TAU;
      const radius = Math.sqrt(randomAt(index, "radius")) * (10 + randomAt(cluster, "spread") * 30);
      const x = centerX + Math.cos(angle) * radius;
      const z = centerZ + Math.sin(angle) * radius;
      if (x < bounds.minX + 3 || x > bounds.maxX - 3 || z < bounds.minZ + 3 || z > bounds.maxZ - 3 || blockedByRoad(x, z, 15) || insideRoundaboutIsland(x, z)) continue;
      if (course.depots.some((depot) => Math.hypot(depot.x - x, depot.z - z) < 70)) continue;
      const y = localHeight(x, z);
      const height = 8 + randomAt(index, "height") * 13;
      vegetation.push({ id: `${cell.id}:tree:${index}`, variant: randomAt(index, "variant") > 0.52 ? "b" : "a", position: [x, y, z], scale: [0.72 + randomAt(index, "width") * 0.62, height / 12, 0.72 + randomAt(index, "width2") * 0.62], rotation: randomAt(index, "rotation") * TAU, obstacleRadius: 0.32 + height * 0.014 });
    }
  }

  for (let index = 0; index < 96; index += 1) {
    const x = bounds.minX + randomAt(index, "grass-x") * CELL_SIZE;
    const z = bounds.minZ + randomAt(index, "grass-z") * CELL_SIZE;
    if (blockedByRoad(x, z, 5) || insideRoundaboutIsland(x, z)) continue;
    const y = localHeight(x, z);
    grass.push({ id: `${cell.id}:grass:${index}`, position: [x, y, z], scale: [0.65 + randomAt(index, "grass-sx") * 1.05, 0.65 + randomAt(index, "grass-sy") * 1.1, 0.65 + randomAt(index, "grass-sz") * 1.05], rotation: randomAt(index, "grass-r") * TAU });
  }

  for (const road of roads.filter((entry) => entry.type === "rough-shortcut")) {
    if (randomAt(hashText(road.id), "rock") < 0.58) continue;
    const t = 0.22 + randomAt(hashText(road.id), "rock-t") * 0.56;
    const x = road.a.x + (road.b.x - road.a.x) * t, z = road.a.z + (road.b.z - road.a.z) * t;
    const headingValue = Math.atan2(road.b.x - road.a.x, road.b.z - road.a.z);
    const side = randomAt(hashText(road.id), "rock-side") > 0.5 ? 1 : -1;
    const px = x + Math.cos(headingValue) * road.width * 0.35 * side, pz = z - Math.sin(headingValue) * road.width * 0.35 * side;
    rocks.push({ id: `${road.id}:rock`, x: px, y: localHeight(px, pz), z: pz, radius: 1.5 });
  }

  for (const road of roads) {
    const code = hashText(`${course.seed}:${road.id}:roadside`);
    const dx = road.b.x - road.a.x, dz = road.b.z - road.a.z, length = Math.hypot(dx, dz) || 1;
    const nx = -dz / length, nz = dx / length;
    const heading = Math.atan2(dx, dz);
    const x = (road.a.x + road.b.x) * 0.5, z = (road.a.z + road.b.z) * 0.5;
    if (road.surface === "paved" && (code & 1) === 0) {
      for (const side of [-1, 1]) {
        const offset = road.width * 0.58 + 1.8;
        const px = x + nx * offset * side, pz = z + nz * offset * side;
        if (!insideTerminal(px,pz)&&!obstructsJunctionOrSign(px, pz, road.edgeId)) scenery.push({ id: `${road.id}:marker:${side}`, kind: "road-marker", x: px, y: localHeight(px, pz), z: pz, heading, side });
      }
    }
    if ((code & 7) === 3) {
      const side = code & 8 ? 1 : -1, offset = road.width * 0.65 + 6;
      const px = x + nx * offset * side, pz = z + nz * offset * side;
      if (!insideTerminal(px,pz)&&!obstructsJunctionOrSign(px, pz, road.edgeId)) scenery.push({ id: `${road.id}:pole`, kind: "utility-pole", x: px, y: localHeight(px, pz), z: pz, heading, side });
    }
    if (road.surface !== "paved" && (code & 5) === 1) {
      const side = code & 16 ? 1 : -1, offset = road.width * 0.7 + 4;
      const px = x + nx * offset * side, pz = z + nz * offset * side;
      if (!insideTerminal(px,pz)&&!obstructsJunctionOrSign(px, pz, road.edgeId)) scenery.push({ id: `${road.id}:boulder`, kind: "roadside-boulder", x: px, y: localHeight(px, pz), z: pz, heading, side });
    }
  }

  } // End legacy World-cell prop generation.

  const patch = { schema: "long-haul.course-cell/4", cellId: cell.id, coordinates: [cx, cz], bounds: clone(bounds), foundationRevision: Number(options.foundationRevision ?? 0), terrain: { segments: terrainSegments, heights, colors }, roads, roundabouts, depots: clone(depots), signs: clone(signs), vegetation, grass, rocks, scenery };
  // Product overlay, no change to route geometry, save identity or original tree placement.
  if(String(course.seed).startsWith("haul-procedural-safe-") && options.forest!==false){
    patch.forestTrees=planForestCell(course,patch);
    if(!course.freightTerminal)patch.lamps=regionalLamps(course,patch,terrainRoadSegments,blockedByRoad);
    patch.verge=planHighwayVerge(course,patch,blockedByRoad);
  }
  return patch;
}
