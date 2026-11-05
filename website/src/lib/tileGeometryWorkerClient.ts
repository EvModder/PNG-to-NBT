/**
 * Public API:
 * - getTileBaseGeometry()
 * - discoverTileModes()
 * - resolvePartyVariant()
 * - getTileFinalGeometry()
 *
 * Callers:
 * - src/Index.tsx
 * - src/lib/tileGeometryJoined.ts
 */
import { buildModeUsesLayerGap, isSuppressStepsBuildMode } from "@/utils/conversion";
import { BuildMode, STAIRCASE_PRIORITY, SuppressStepDirection } from "@/types/conversion";
import { MAP_SIZE, isTransparentColor } from "@/utils/color";
import { Shade } from "@/types/color";
import { FlatModeBehavior } from "./colorGridAnalysis";
import { createWorkerPool } from "@/utils/workerPool";
import type {
  TileBaseGeometryWorkerInput,
  TileBaseGeometryWorkerResult,
  TileFinalGeometryWorkerInput,
  TileFinalGeometryWorkerResult,
  TileGeometryWorkerRequest,
  TileWaterSetting,
} from "@/lib/tileGeometryWorkerTypes";

// Entry counts alone can retain gigabytes of dense geometry.
// Cells bound the retained history (not active UI results); Map.size avoids scanning block contents.
const MAX_CACHE_ENTRIES = 4096;
const MAX_CACHE_CELLS = 1_048_576;
const pool = createWorkerPool<Omit<TileGeometryWorkerRequest, "id">, TileBaseGeometryWorkerResult | TileFinalGeometryWorkerResult>(
  () => new Worker(new URL("./tileGeometry.worker.ts", import.meta.url), { type: "module" }),
);
type GeometryResult = TileBaseGeometryWorkerResult | TileFinalGeometryWorkerResult;
type GeometryJob<T> = { promise: Promise<T>; controller: AbortController; users: number };
const baseGeometryCache = createGeometryCache<TileBaseGeometryWorkerResult>();
const finalGeometryCache = createGeometryCache<TileFinalGeometryWorkerResult>();
const baseGeometryInflight = new Map<string, GeometryJob<TileBaseGeometryWorkerResult>>();
const finalGeometryInflight = new Map<string, GeometryJob<TileFinalGeometryWorkerResult>>();

function createGeometryCache<T extends GeometryResult>() {
  const entries = new Map<string, { value: T; size: number }>();
  // The UI keeps the shape map, not the worker response wrapper.
  // Reuse a live result after LRU eviction without pinning the map or relaxing the cell budget.
  const liveResults = new WeakMap<object, { key: string; value: T }>();
  let cells = 0;
  return {
    get(key: string, displayed?: object): T | undefined {
      const entry = entries.get(key);
      if (!entry) {
        const live = displayed && liveResults.get(displayed);
        return live?.key === key ? live.value : undefined;
      }
      entries.delete(key);
      entries.set(key, entry);
      return entry.value;
    },
    set(key: string, value: T, cellCopies: number): void {
      liveResults.set("baseShapeMap" in value ? value.baseShapeMap : value.shapeMap, { key, value });
      const shapes = "baseShapeMap" in value
        ? [...Object.values(value.baseShapeMap), value.baseNorthlineShape]
        : [...Object.values(value.shapeMap), value.northlineShape, value.supportShape];
      const parts = new Set(shapes.flatMap(shape => shape?.parts ?? []));
      const size = cellCopies * [...parts].reduce((sum, part) => sum + part.cells.size + 1, 1);
      if (size > MAX_CACHE_CELLS) return;
      const previous = entries.get(key);
      if (previous) { cells -= previous.size; entries.delete(key); }
      entries.set(key, { value, size });
      cells += size;
      while (entries.size > MAX_CACHE_ENTRIES || cells > MAX_CACHE_CELLS) {
        const [oldest, entry] = entries.entries().next().value!;
        cells -= entry.size;
        entries.delete(oldest);
      }
    },
  };
}

function getCachedGeometry<T extends GeometryResult>(
  cache: ReturnType<typeof createGeometryCache<T>>, inFlight: Map<string, GeometryJob<T>>, key: string,
  run: (signal: AbortSignal) => Promise<T>, onPending: () => void, signal?: AbortSignal, displayed?: object,
  cellCopies = 1,
): Promise<T> {
  if (signal?.aborted) return Promise.reject(signal.reason);
  const cached = cache.get(key, displayed);
  if (cached) return Promise.resolve(cached);
  onPending();
  let job = inFlight.get(key);
  if (!job) {
    const controller = new AbortController();
    const next: GeometryJob<T> = { controller, users: 0, promise: run(controller.signal).then(result => {
      if (!controller.signal.aborted) cache.set(key, result, cellCopies);
      return result;
    }).finally(() => {
      if (inFlight.get(key) === next) inFlight.delete(key);
    }) };
    inFlight.set(key, job = next);
  }
  const pending = job;
  ++pending.users;
  if (!signal) return pending.promise;
  return new Promise((resolve, reject) => {
    const abort = () => {
      if (--pending.users === 0) {
        if (inFlight.get(key) === pending) inFlight.delete(key);
        pending.controller.abort(signal.reason);
      }
      reject(signal.reason);
    };
    signal.addEventListener("abort", abort, { once: true });
    pending.promise.then(result => {
      signal.removeEventListener("abort", abort);
      resolve(result);
    }, error => {
      signal.removeEventListener("abort", abort);
      reject(error);
    });
  });
}

function serializeWaterSetting(waterSetting: TileWaterSetting): string {
  if (!waterSetting) return "";
  if (waterSetting.kind === "top-aligned") return "top";
  return `below:${waterSetting.drops.join(",")}`;
}

function runWorkerRequest(request: { type: "base"; input: TileBaseGeometryWorkerInput }, tileCacheKey: string, signal?: AbortSignal): Promise<TileBaseGeometryWorkerResult>;
function runWorkerRequest(request: { type: "final"; input: TileFinalGeometryWorkerInput }, tileCacheKey: string, signal?: AbortSignal): Promise<TileFinalGeometryWorkerResult>;
function runWorkerRequest(request:
  | { type: "base"; input: TileBaseGeometryWorkerInput }
  | { type: "final"; input: TileFinalGeometryWorkerInput },
  tileCacheKey: string,
  signal?: AbortSignal,
): Promise<TileBaseGeometryWorkerResult | TileFinalGeometryWorkerResult> {
  return pool.run({ ...request, tileCacheKey }, { affinity: request.input.colorGrid, signal });
}

function getTileBaseGeometryCacheKey(tileCacheKey: string, input: TileBaseGeometryWorkerInput): string {
  // The base pass only generates staircase shapes, so layer gap has no effect.
  const includesParty = !input.northlineOnly || input.selectedStaircase === BuildMode.StaircaseParty
    || input.compareModes?.includes(BuildMode.StaircaseParty) || !!input.compactCandidates?.length;
  return [
    tileCacheKey,
    input.northlineOnly ? 1 : 0,
    input.compareModes?.join(",") ?? "-",
    input.compactCandidates?.join(",") ?? "",
    input.selectedStaircase ?? "",
    input.allSameShade ?? "",
    input.hasWater ? 1 : 0,
    input.hasTransparency ? 1 : 0,
    input.includeTransparentBlocks ? 1 : 0,
    serializeWaterSetting(input.waterSetting),
    input.flatModeBehavior,
    includesParty ? input.paletteSeed : 0,
    includesParty && input.partyMinHeight ? 1 : 0,
    input.hasWater && !input.waterSetting && input.enableWaterConvenience ? 1 : 0,
  ].join("|");
}

function getTileFinalGeometryCacheKey(tileCacheKey: string, input: Omit<TileFinalGeometryWorkerInput, "colorGrid">): string {
  const twoLayer = buildModeUsesLayerGap(input.buildMode);
  const includesParty = input.collapseStaircaseModes || input.buildMode === BuildMode.StaircaseParty;
  const steps = isSuppressStepsBuildMode(input.buildMode);
  const independentStepSpacing = steps && !input.uniformSuppressStepSpacing;
  const mixSteps = steps && input.mixSteps;
  const eastWest = input.selectedStepDirection === SuppressStepDirection.EastToWest || input.selectedStepDirection === SuppressStepDirection.WestToEast;
  const raisedSteps = mixSteps && input.mixedStepMaxHeight > 0 && eastWest;
  // Ignore inactive settings, especially the large palette key when no blocks can be raised.
  return [
    tileCacheKey,
    input.environmentalPalette?.key ?? "",
    input.allSameShade ?? "",
    input.hasWater ? 1 : 0,
    input.hasTransparency ? 1 : 0,
    twoLayer && input.requiresTwoLayerLateShading ? 1 : 0,
    input.includeTransparentBlocks ? 1 : 0,
    serializeWaterSetting(input.waterSetting),
    input.buildAtWorldMinY ? 1 : 0,
    input.buildMode,
    input.isFlatShape ? 1 : 0,
    twoLayer ? input.layerGap : 0,
    input.buildMode === BuildMode.Suppress2LayerLatePairs ? input.suppress2LayerLatePairY : 0,
    twoLayer && input.useCrubTech ? 1 : 0,
    mixSteps ? 1 : 0,
    raisedSteps ? input.mixedStepMaxHeight : 0,
    raisedSteps ? input.mixedStepPalette?.key ?? "" : "",
    mixSteps && !eastWest ? input.groundedStepColors?.join() ?? "" : "",
    includesParty ? input.paletteSeed : 0,
    includesParty && input.partyMinHeight ? 1 : 0,
    input.hasWater && !input.waterSetting && input.enableWaterConvenience ? 1 : 0,
    steps && input.skipEmptySuppressSteps ? 1 : 0,
    steps ? input.minSuppressStepOffset : "",
    independentStepSpacing ? 1 : 0,
    independentStepSpacing && input.keepSuppressExtras ? 1 : 0,
    input.collapseStaircaseModes ? 1 : 0,
    input.includeFlatNorthline ? 1 : 0,
    steps ? input.selectedStepDirection : "",
    steps && input.suppressCenterOut ? 1 : 0,
  ].join("|");
}

// Callers:
// - src/Index.tsx
export function getTileBaseGeometry(
  tileCacheKey: string,
  input: TileBaseGeometryWorkerInput,
  onPending: () => void,
  signal?: AbortSignal,
  displayed?: TileBaseGeometryWorkerResult["baseShapeMap"],
): Promise<TileBaseGeometryWorkerResult> {
  // Multi-tile suppression uses grid statistics for the dropdown.
  // Only flatness and the optional world-min-Y probe can require a Northline shape.
  if (input.northlineOnly && !input.compareModes?.length && !signal?.aborted) {
    if (input.flatModeBehavior === FlatModeBehavior.Plain)
      return Promise.resolve({ baseShapeMap: {}, baseNorthlineShape: null, isFlatShape: true });
    if (!input.hasWater && input.flatModeBehavior === FlatModeBehavior.None && input.colorGrid.some(column =>
      column.some((cell, z) => z > 0 && cell.shade !== Shade.Flat && !isTransparentColor(cell)
        && !isTransparentColor(column[z - 1]))))
      return Promise.resolve({ baseShapeMap: {}, baseNorthlineShape: null, isFlatShape: false });
  }
  const cacheKey = getTileBaseGeometryCacheKey(tileCacheKey, input);
  return getCachedGeometry(baseGeometryCache, baseGeometryInflight, cacheKey,
    signal => runWorkerRequest({ type: "base", input }, tileCacheKey, signal), onPending, signal, displayed);
}

// Callers:
// - src/Index.tsx
export async function resolvePartyVariant<T extends { partyDuplicate?: BuildMode; compactDuplicate?: BuildMode }>(
  preferred: boolean, discover: (minHeight: boolean, preferredPass: boolean) => Promise<T>,
) {
  const first = await discover(preferred, true);
  if (first.partyDuplicate && !first.compactDuplicate) {
    const alternative = await discover(!preferred, false);
    if (!alternative.partyDuplicate) return { ...alternative, minHeight: !preferred, disabledBy: first.partyDuplicate };
  }
  return { ...first, minHeight: preferred, disabledBy: first.compactDuplicate };
}

// Callers:
// - src/Index.tsx
export async function discoverTileModes<T extends { signatures?: Partial<Record<BuildMode, string>>; compactMatches?: BuildMode[] }>(
  count: number, analyze: (index: number, compare?: BuildMode[], compactCandidates?: BuildMode[]) => Promise<T>,
  checkCompact = false, dedupe = true,
) {
  let candidates: BuildMode[] = checkCompact ? [...STAIRCASE_PRIORITY] : [];
  if (count === 1) {
    const tile = await analyze(0, undefined, checkCompact ? candidates : undefined);
    const signature = tile.signatures?.[BuildMode.StaircaseParty];
    const partyDuplicate = signature && STAIRCASE_PRIORITY.find(mode => mode !== BuildMode.StaircaseParty && tile.signatures?.[mode] === signature);
    return { tiles: [tile], winners: undefined, compactDuplicate: tile.compactMatches?.[0], partyDuplicate: partyDuplicate || undefined };
  }
  // Modes that match on every tile can still differ once the tiles are joined.
  if (!dedupe) {
    const tiles = await Promise.all(Array.from({ length: count }, (_, i) => analyze(i, [])));
    return { tiles, winners: undefined, compactDuplicate: undefined, partyDuplicate: undefined };
  }
  let groups: BuildMode[][] = [[...STAIRCASE_PRIORITY]];
  const tiles: T[] = [];
  // The first tile usually tells every mode apart, and the others then have nothing to compare.
  // Until that happens each batch is twice the last, in parallel: few tiles compare modes, and none wait in line if modes never differ.
  for (let size = 1; tiles.length < count; size *= 2) {
    const unresolved = groups.filter(group => group.length > 1).flat();
    const compare = candidates.length ? [...new Set([...unresolved, ...candidates])] : unresolved;
    const batch = await Promise.all(Array.from({ length: compare.length ? Math.min(size, count - tiles.length) : count - tiles.length },
      (_, i) => analyze(tiles.length + i, compare, candidates.length ? candidates : undefined)));
    for (const tile of batch) {
      // A pure incline tile gives every staircase the same incline fallback.
      groups = groups.flatMap(group => group.length === 1 ? [group] :
        [...Map.groupBy(group, mode => tile.signatures?.[mode]).values()]);
      candidates = candidates.filter(mode => tile.compactMatches?.includes(mode));
    }
    tiles.push(...batch);
  }
  const winners = new Map(groups.flatMap(group => group.map(mode => [mode, group[0]] as const)));
  // Pure incline tiles have no Party signature under either height policy.
  const winner = tiles.some(tile => tile.signatures?.[BuildMode.StaircaseParty]) ? winners.get(BuildMode.StaircaseParty) : undefined;
  return { tiles, winners, compactDuplicate: candidates[0], partyDuplicate: winner === BuildMode.StaircaseParty ? undefined : winner };
}

// Callers:
// - src/Index.tsx
// - src/lib/tileGeometryJoined.ts
export function getTileFinalGeometry(
  tileCacheKey: string,
  input: TileFinalGeometryWorkerInput | (Omit<TileFinalGeometryWorkerInput, "colorGrid"> & {
    buildJoinedGrid: () => TileFinalGeometryWorkerInput["colorGrid"];
  }),
  onPending: () => void,
  signal?: AbortSignal,
  displayed?: TileFinalGeometryWorkerResult["shapeMap"],
): Promise<TileFinalGeometryWorkerResult> {
  // Joined results also retain tile-local cell maps; charge both copies to the same cell budget.
  // Oversized results still bypass storage, not in-flight reuse.
  const cellCopies = "buildJoinedGrid" in input || input.colorGrid.length > MAP_SIZE || input.colorGrid[0].length > MAP_SIZE ? 2 : 1;
  const cacheKey = getTileFinalGeometryCacheKey(tileCacheKey, input);
  return getCachedGeometry(finalGeometryCache, finalGeometryInflight, cacheKey, signal => {
    if ("buildJoinedGrid" in input) {
      const { buildJoinedGrid, ...options } = input;
      return runWorkerRequest({ type: "final", input: { ...options, colorGrid: buildJoinedGrid() } }, tileCacheKey, signal);
    }
    return runWorkerRequest({ type: "final", input }, tileCacheKey, signal);
  }, onPending, signal, displayed, cellCopies);
}
