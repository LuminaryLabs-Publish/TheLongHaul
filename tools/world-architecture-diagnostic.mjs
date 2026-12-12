#!/usr/bin/env node
// Deterministic M01 source/geometry diagnostics. Not a full test suite or pixel-render acceptance test.
import { auditPair } from './junction-audit.mjs';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import * as N from '../vendor/nexusengine.mjs';
import { createLongHaulProductKits } from '../src/game/product-kits.mjs';
import { createPlayableRoadV3Course } from '../src/game/road-v3-playable-course.mjs';
import { createCourseCellDescriptor } from '../src/game/cell-descriptor.mjs';
import { terrainHeight } from '../src/game/world-base.mjs';
import { sampleTerrainTriangle } from '../src/game/world-contact.mjs';
import { roadJunctionsInCell } from '../src/game/road-junction-clearance.mjs';
import { roadV3SurfacesAt } from '../src/game/road-v3-geometry.mjs';
import { parseSettlementGlb } from '../src/game/settlement-glb.mjs';

const CELL = 160, PROGRESS = 1700;
const SEED_ROADS = 'haul-procedural-safe-1-3b5b5';
const SEED_TOWNS = 'haul-terminal-cohesive-crossings-0';
const r = (n, d = 3) => Number(Number(n).toFixed(d));
const cellFor = (x, z) => {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  return { id: cx + ':' + cz, coordinates: [cx, cz], bounds: {
    minX: cx * CELL, maxX: (cx + 1) * CELL, minZ: cz * CELL, maxZ: (cz + 1) * CELL
  }};
};
function junctionRecords(course, maxPerCell) {
  const visited = new Set(), cells = new Map(), records = new Map();
  for (const edge of course.edges || []) for (const sample of edge.samples || []) {
    const cell = cellFor(sample.x, sample.z);
    if (visited.has(cell.id)) continue;
    visited.add(cell.id);
    const found = roadJunctionsInCell(course, cell.bounds, { maxResults: maxPerCell });
    if (found.length) cells.set(cell.id, cell);
    for (const j of found) {
      const edges = [...(j.edges || [])].sort();
      const key = Math.round(j.x * 10) + ':' + Math.round(j.z * 10) + ':' + edges.join('|');
      if (!records.has(key)) records.set(key, { ...j, edges });
    }
  }
  return { cells: [...cells.values()], junctions: [...records.values()] };
}
function terrainProbe() {
  const course = createPlayableRoadV3Course(SEED_ROADS, { progress: PROGRESS });
  const found = junctionRecords(course, 1);
  let sampled = 0, mismatches = 0, max = 0, worst = null;
  const pads = [], segmentCounts = [];
  for (const cell of found.cells) {
    const patch = createCourseCellDescriptor(course, cell, { terrainSegments: 16 });
    const n = patch.terrain.segments;
    segmentCounts.push(n);
    pads.push(CELL / n * Math.SQRT2 + 0.6);
    for (let iz = 0; iz <= n; iz++) for (let ix = 0; ix <= n; ix++) {
      const x = cell.bounds.minX + ix / n * CELL;
      const z = cell.bounds.minZ + iz / n * CELL;
      const mesh = sampleTerrainTriangle(patch, x, z)?.height;
      const analytic = terrainHeight(course, x, z);
      if (!Number.isFinite(mesh) || !Number.isFinite(analytic)) continue;
      sampled++;
      const delta = mesh - analytic;
      if (Math.abs(delta) > 0.01) mismatches++;
      if (Math.abs(delta) > max) {
        max = Math.abs(delta);
        worst = { cell: cell.id, x: r(x), z: r(z), meshHeight: r(mesh), analyticHeight: r(analytic), delta: r(delta), segments: n };
      }
    }
  }
  return { seed: SEED_ROADS, generatorVersion: course.generatorVersion, edgeCount: course.edges.length,
    junctionCells: found.cells.length, sampledVertices: sampled, clearanceOffsetVerticesOver1cm: mismatches,
    maxClearanceOffsetMeters: r(max), junctionMeshSegments: [...new Set(segmentCounts)],
    meshClearancePadMeters: [...new Set(pads.map(x => r(x, 4)))],
    semantics:'Intentional render-only subgrade excavation: the cell mesh passes a junction mesh-clearance pad to roadV3TerrainHeight; analytic terrainHeight omits it. This is not by itself proof of a defect or physical collision mismatch.',
    worst };
}
function roadProbe() {
  const course = createPlayableRoadV3Course(SEED_ROADS, { progress: PROGRESS });
  const junctions = junctionRecords(course, 8).junctions;
  const candidates=[];
  let multiple = 0, coplanar = 0, example = null;
  for (const j of junctions) {
    const surfaces = roadV3SurfacesAt(course, j, 32).filter(s => s.distance <= s.width / 2 + 0.01);
    const pairs = [];
    for (let i = 0; i < surfaces.length; i++) for (let k = i + 1; k < surfaces.length; k++) {
      const a = surfaces[i], b = surfaces[k];
      if (a.edgeId !== b.edgeId) pairs.push({ a, b, dy: Math.abs(a.y - b.y) });
    }
    if (!pairs.length) continue;
    multiple++;
    const match = pairs.find(p => p.dy < 0.01 && p.a.structure !== 'bridge' && p.b.structure !== 'bridge');
    if (match) {
      coplanar++;
      candidates.push(auditPair(course,j,[match.a.edgeId,match.b.edgeId]));
      if (!example) example = { point: { x: r(j.x), z: r(j.z) }, edges: [match.a.edgeId, match.b.edgeId],
        deckHeights: [r(match.a.y), r(match.b.y)], widths: [r(match.a.width), r(match.b.width)],
        structures: [match.a.structure, match.b.structure] };
    }
  }
  return { seed: SEED_ROADS, generatorVersion: course.generatorVersion, uniqueJunctions: junctions.length,
    junctionsWithMultipleDecks: multiple, coplanarGroundLevelJunctions: coplanar,
    triangleAudit:{candidates,near:candidates.filter(c=>c.within1mmPairAreaM2>0).length,
      crossing:candidates.filter(c=>c.crossingTrianglePairs>0).length,
      scope:'First qualifying pair at each candidate, local road segments. Areas sum triangle pairs and can overlap between records. No pixel claim.'},
    sourceGeometry: 'Raw ribbon baseline before optional batch trimming. Safe V3 paved batches trim loading shortcuts against same-batch highways within 1 mm. See junction-trim-regression for support checks.', example };
}
async function buildingProbe() {
  const course = createPlayableRoadV3Course(SEED_TOWNS, { progress: PROGRESS });
  const root = 'assets/settlements/low-poly-neighborhood/';
  const manifest = JSON.parse(await readFile(root + 'manifest.json', 'utf8'));
  const models = new Map();
  for (const b of manifest.buildings || []) {
    const bytes = await readFile(root + b.file);
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    models.set(b.id, parseSettlementGlb(buffer).bounds);
  }
  let measured = 0, steep = 0, worst = null;
  for (const town of course.towns || []) for (const parcel of [...(town.parcels || []), ...(town.outlyingParcels || [])]) {
    const b = models.get(parcel.assetId);
    if (!b) continue;
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    const center = terrainHeight(course, parcel.x, parcel.z);
    const h = Number(parcel.heading) || 0, co = Math.cos(h), si = Math.sin(h);
    const corners = [[b.minX,b.minZ],[b.minX,b.maxZ],[b.maxX,b.minZ],[b.maxX,b.maxZ]].map(([x,z]) => {
      const lx=x-cx, lz=z-cz;
      return { x:parcel.x+lx*co+lz*si, z:parcel.z-lx*si+lz*co };
    });
    const heights = corners.map(p => terrainHeight(course,p.x,p.z));
    const range = Math.max(...heights)-Math.min(...heights);
    const deviation = Math.max(...heights.map(v => Math.abs(v-center)));
    measured++;
    if (range > 0.5) steep++;
    if (!worst || deviation > worst.maxDeviationMeters) worst = {
      town:town.id, parcel:parcel.id, asset:parcel.assetId,
      footprintMeters:{width:r(b.maxX-b.minX),depth:r(b.maxZ-b.minZ)},centerHeight:r(center),
      cornerHeights:heights.map(v=>r(v)),cornerReliefRangeMeters:r(range),maxDeviationMeters:r(deviation)
    };
  }
  return { seed:SEED_TOWNS,generatorVersion:course.generatorVersion,townCount:(course.towns||[]).length,
    parcelsMeasured:measured,footprintsOverHalfMeterRelief:steep,worst,
    sourcePlacement:'Host uses rotated 3x3 terrain samples and instanced footings. Corner relief measures raw terrain, not post-fit gaps.' };
}
function nexusProbe() {
  const product = createLongHaulProductKits(N);
  const inspect = (childDomains, course) => {
    const engine = N.createEngine({ kits:[N.createCoreWorldDomain({childDomains}),...product.kits] });
    const api = engine.n;
    let loadCourse;
    try { api.longHaulWorldFeatures.loadCourse(course); loadCourse='succeeded'; }
    catch (e) { loadCourse=e.message; }
    return { childDomains,coreWorld:!!api.coreWorld,worldFoundation:!!api.worldFoundation,worldFeatures:!!api.worldFeatures,
      longHaulWorldFeatures:!!api.longHaulWorldFeatures,longHaulWorldProfile:!!api.longHaulWorldProfile,
      longHaulWorldAtlas:!!api.longHaulWorldAtlas,longHaulHorizonLodPolicy:!!api.longHaulHorizonLodPolicy,
      longHaulRoadClasses:!!api.longHaulRoadClasses,longHaulTerrainPolicy:!!api.longHaulTerrainPolicy,
      longHaulRoadV3:!!api.longHaulRoadV3,featureAdapterLoadCourse:loadCourse };
  };
  const course = createPlayableRoadV3Course(SEED_ROADS, { progress: PROGRESS });
  const actualAppComposition = inspect(false, course);
  const childDomainsEnabled = inspect(true, course);
  const engine = N.createEngine({ kits:[N.createCoreWorldDomain({childDomains:true}),...product.kits] });
  const adapter = engine.n.longHaulWorldFeatures;
  let courseLoad='not-run', registeredFeatures=0, sampleElevation={status:'not-run'};
  try {
    adapter.loadCourse(course);
    courseLoad='succeeded';
    registeredFeatures=adapter.getState().registeredFeatureIds.length;
    try {
      const point={x:145,z:-620};
      const height=adapter.sampleElevationAt(point);
      sampleElevation={status:'succeeded',point,height:r(height)};
    } catch (error) {
      sampleElevation={status:'failed',point:{x:145,z:-620},error:String(error?.message??error)};
    }
  } catch (error) { courseLoad=String(error?.message??error); }
  if (sampleElevation.status !== 'succeeded' || !Number.isFinite(sampleElevation.height)) {
    throw new Error(sampleElevation.error ?? courseLoad);
  }
  const compare = (kind, graph, {x,z}) => {
    const foundation = adapter.sampleElevationAt({x,z});
    const terrain = terrainHeight(graph,x,z);
    if (!Number.isFinite(foundation) || !Number.isFinite(terrain)) throw new Error(`Invalid height at ${kind}`);
    if (Math.abs(foundation-terrain)>1e-6) throw new Error(`${kind} foundation mismatch: ${foundation} vs ${terrain}`);
    return {kind,seed:graph.seed,x,z,foundation:r(foundation),terrain:r(terrain),deltaMeters:r(foundation-terrain,6)};
  };
  const road = course.edges.flatMap(e=>e.samples).find(p=>new Set(roadV3SurfacesAt(course,p,32).map(s=>s.edgeId)).size===1);
  const offRoad = {x:4000,z:-620};
  if (roadV3SurfacesAt(course,offRoad,160).length) throw new Error('Off-road fixture intersects corridor');
  const comparisons = [
    compare('road',course,road),
    compare('junction',course,junctionRecords(course,1).junctions[0]),
    compare('off-road',course,offRoad)
  ];
  const bridgeCourse = createPlayableRoadV3Course('probe-0',{progress:PROGRESS});
  const bridge = bridgeCourse.edges.map(e=>e.samples.find((p,i,a)=>
    p.structure==='bridge' && a[i+1]?.structure==='bridge' && a[i-1]?.structure==='bridge')).find(Boolean);
  adapter.loadCourse(bridgeCourse);
  comparisons.push(compare('bridge ground',bridgeCourse,bridge));
  return { comparisons, actualAppComposition, childDomainsEnabled, actualCourseAdapter:{seed:course.seed,edgeCount:course.edges.length,
    courseLoad,registeredFeatures,sampleElevation} };
}
async function rendererCompatibilityProbe() {
  const manifest=JSON.parse(await readFile('vendor/manifest.json','utf8'));
  const paths=['src/app/app-chunk-1.js','src/app/visual-presentation.js','src/app/sobel-outline-host.js'];
  const custom=[];
  for(const path of paths){
    const source=await readFile(path,'utf8');
    const count=(source.match(/new THREE\.ShaderMaterial/g)||[]).length;
    if(count)custom.push({path,shaderMaterialInstances:count});
  }
  return {targetThreeVersion:manifest.threeVersion,targetRenderer:'THREE.WebGLRenderer',
    r1QualifiedThreeVersion:'0.180.0',r1VersionMatch:manifest.threeVersion==='0.180.0',
    customShaderMaterials:custom,r1SupportsTargetShaderMaterial:false,
    decision:'Do not use R1 for target pixels: the target is pinned to Three.js 0.165.0 and contains custom ShaderMaterial GLSL. Do not downgrade or substitute shaders.'};
}
const spine = JSON.parse(await readFile('.agent/spine.json','utf8'));
const baseline = spine.find(x=>x.baseline)?.baseline || {};
const vendor = JSON.parse(await readFile('vendor/manifest.json','utf8'));
let sourceRevision = null;
try { sourceRevision = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim(); }
catch { /* Exported source may have no Git metadata. */ }
const result = { schema:'long-haul.world-architecture-diagnostic/2',sourceRevision,
  nexusEngineRevision:vendor.nexusEngineRevision,threeVersion:vendor.threeVersion,historicalM01Snapshot:baseline.snapshot || null,
  purpose:'M01 geometry and M02 isolated V3 foundation comparisons; targeted diagnostics only, not full validation.',
  fixtures:{junctions:SEED_ROADS,settlements:SEED_TOWNS,progress:PROGRESS},
  terrainMeshClearance:terrainProbe(),roadJunctionOverlaps:roadProbe(),buildingFootprints:await buildingProbe(),
  nexusComposition:nexusProbe(),rendererCompatibility:await rendererCompatibilityProbe(),
  validationBoundary:{fullTestSuiteRun:false,browserPixelCapture:false,
    reason:'Deterministic source/geometry diagnostics only. R1 target admission fails on Three.js version and custom ShaderMaterial; browser rendering is a separate evidence surface.'} };
const output=JSON.stringify(result,null,2)+'\n';
if(process.argv.includes('--write')) await writeFile('.agent/world-architecture-diagnostic.json',output);
process.stdout.write(output);
