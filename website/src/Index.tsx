/**
 * Public API:
 * - Index (default)
 *
 * Callers:
 * - src/main.tsx
 */
import { startTransition, useState, useEffect, useCallback, useRef, useMemo, useDeferredValue, useLayoutEffect, useEffectEvent, type ChangeEvent, type Dispatch, type SetStateAction } from "react";
import { Languages, Moon, Sun } from "lucide-react";
import {
  DEFAULT_ACTIVE_PRESET_NAME,
  DEFAULT_SUPPORT_FILLER_BLOCK,
  DEFAULT_GROWTH_COVER_BLOCK,
  DEFAULT_SHADE_FILLER_BLOCK,
  DEFAULT_CRUBTECH_SHADE_BREAKABLE_FILLER_BLOCK,
  DEFAULT_CRUBTECH_SHADE_PUSHABLE_FILLER_BLOCK,
  DEFAULT_SUPPRESS_2LAYER_LATE_FILLER_BLOCK,
  DEFAULT_DOMINATE_VOID_SHADE_FILLER_BLOCK,
  DEFAULT_RECESSIVE_VOID_SHADE_FILLER_BLOCK,
  DEFAULT_BUILD_MODE,
  DEFAULT_SUPPORT_MODE,
  DEFAULT_SUPPRESS_STEP_DIRECTION,
  DEFAULT_SUPPRESS_CENTER_OUT,
  DEFAULT_VS_FILLER_LOAD_DIRECTION,
  DEFAULT_PALETTE_SEED,
  DEFAULT_PARTY_MIN_HEIGHT,
  DEFAULT_LAYER_GAP,
  DEFAULT_SUPPRESS_2LAYER_LATE_PAIRS_GAP,
  DEFAULT_CRUBTECH,
  DEFAULT_MIX_STEPS,
  DEFAULT_KEEP_SUPPRESS_EXTRAS,
  MAX_STEP_COLOR_BLOCK_LIFT,
  SUPPRESS_STEP_LIMITS,
  MIXED_STEP_REACHABLE_TOP,
  DEFAULT_LIGHT_WATER_DROP,
  DEFAULT_FLAT_WATER_DROP,
  DEFAULT_DARK_WATER_DROP,
  DEFAULT_BUILD_AT_WORLD_MIN_Y,
  DEFAULT_SHOW_VS_FILLERS_IN_PREVIEW,
  DEFAULT_SHOW_IDS,
  DEFAULT_SHOW_NAMES,
  DEFAULT_SHOW_OPTIONS,
  DEFAULT_BLOCK_DISPLAY_MODE,
  DEFAULT_BLOCK_COLUMN_EXPANDED,
  DEFAULT_SORT_KEY,
  DEFAULT_SORT_DIR,
  DEFAULT_MC_UNITS,
  DEFAULT_MAX_PER_SPLIT,
  DEFAULT_JOIN_TILES,
  DEFAULT_COLUMN_ORDER,
  DEFAULT_SHOW_TRANSPARENT_ROW,
  DEFAULT_SHOW_EXCLUDED_BLOCKS,
  DEFAULT_SHOW_MAP_ART_HASH,
  DEFAULT_COLLAPSE_DUPLICATE_NBT_PALETTE_STATES,
  DEFAULT_FORCE_XZ128,
  DEFAULT_FORCE_Z129,
  DEFAULT_APPLY_SUPPORT_FLOOR_YS,
  DEFAULT_BELOW_PLATFORM_WATER,
  DEFAULT_SKIP_EMPTY_SUPPRESS_STEPS,
  DEFAULT_MIN_SUPPRESS_STEP_OFFSET,
  DEFAULT_UNIFORM_SUPPRESS_STEP_SPACING,
  DEFAULT_SHOW_ALIGNMENT_REMINDER,
  DEFAULT_SHOW_NOOBLINE_WARNINGS,
  DEFAULT_SHOW_VS_FILLER_WARNINGS,
  DEFAULT_SHOW_LIFT_SUPPORT_NOTICE,
  DEFAULT_SHOW_FLAT_NBT_SUPPRESS_STEP_MODES,
  DEFAULT_MARK_SUPPRESS_LOAD_SPOTS_IN_SCHEMATIC,
  DEFAULT_SUPPRESS_LOAD_SPOT_MARKER_BLOCK,
  SUPPRESS_LOAD_SPOT_MARKER_BLOCK_OPTIONS,
  DEFAULT_SWITCH_TO_SUPPRESS_CHECKER_IF_CONTAINS_VOID_SHADOWS,
  DEFAULT_AUTO_SCALE_PIXEL_ART,
  DEFAULT_PIXEL_ART_SCALE_MODE,
  PIXEL_ART_SCALE_MODE_OPTIONS,
  DEFAULT_AUTO_FIX_INVALID_DIMENSIONS,
  DEFAULT_INVALID_DIMENSIONS_STRATEGY,
  INVALID_DIMENSIONS_STRATEGY_OPTIONS,
  DEFAULT_AUTO_FIX_INVALID_COLORS,
  DEFAULT_INVALID_COLORS_PALETTE,
  INVALID_COLORS_PALETTE_OPTIONS,
  DEFAULT_MINECRAFT_VERSION,
  type SuppressLoadSpotMarkerBlock,
  type PixelArtScaleMode,
  type InvalidDimensionsStrategy,
  type InvalidDimensionsMode,
  type InvalidColorsPalette,
} from "@/data/defaultSettings";
import { BASE_COLORS, TRANSPARENCY_BASE_INDEX, WATER_BASE_INDEX, Shade } from "@/data/mapColors";
import { STORAGE_KEYS as LS_KEYS } from "@/data/storageKeys";
import { getEnvironmentalSettings, isGrowthCoverEnabled, scopeEnvironmentalPalette } from "@/lib/environmentalSupport";
import { getJoinedFlatAnalysis, getJoinedMapGeometry, getJoinedSelection } from "@/lib/tileGeometryJoined";
import { getPlacementWarnings, placeSelectionWarnings } from "@/lib/placementWarnings";
import { getCommonSupportChoices } from "@/lib/blockSupport";
import { getDarkTheme, observeTheme, toggleTheme } from "@/lib/theme";
import { scalePixelArt } from "@/lib/pixelArtScaling";
import { convertToCrubTechLayerSplitNbtEntries, convertToNbtEntries, getCrubTechLayerSplitSectionCount, getExportHeight } from "@/lib/nbtExport";
import {
  convertImageToColorGridSet,
  convertImageToColorGridSetAsync,
  getTargetTileDimensions,
  loadImageDataFromFile,
  type ColorGridSetParseResult,
  type ParsedColorGridTile,
} from "@/lib/colorGridParsing";
import {
  collectShadeCountsByColorRefKey,
  deriveImageStats,
  aggregateDerivedImageStats,
  computeColorGridStats,
  FlatModeBehavior,
  requiresTwoLayerLateShading,
  hasStepMixOpportunity,
  summarizeVoidShadows,
  canUseSuppressDirection,
  getBelowPlatformWaterBlockedDirections,
} from "@/lib/colorGridAnalysis";
import { decodeColorGrid, encodeColorGrid } from "@/lib/codecColorGrid";
import { createImageDataFromColorGrid, MAP_SIZE } from "@/utils/color";
import {
  areCustomColorsEqual,
  areCustomSelectedBlocksEqual,
  buildCustomBlocksByBase,
  cloneCustomColors,
  getParseRelevantCustomColorsKey,
  getSelectedCustomColorBlock,
  normalizeCustomSelectedBlocks,
  removeCustomColorBlock,
  sanitizeCustomRgbDraftValue,
  selectCustomColorBlock,
  upsertCustomColorBlock,
} from "@/utils/customColors";
import type { ColorGrid, ColorRgb } from "@/types/color";
import {
  analyzeMaterialNeeds,
  aggregateMaterialCounts,
  hasStairStepSupport,
} from "@/lib/shapeAnalysis";
import { cacheShapeMaterialNeeds, getCachedShapeFillerNeeds, getCachedShapeMaterialNeeds, getCachedShapeNooblineIsSingleY } from "@/lib/shapeAnalysisCache";
import {
  hasAssignedColorBlock,
  normalizeBlockId,
  resolveAssignedColorBlock,
  resolveExportBlockName,
  sanitizeUserBlockEntry,
  type ColorBlockSelections,
} from "@/lib/blockId";
import { getColorRefKey, parseColorRefKey, type ColorRefKey } from "@/lib/colorRefs";
import {
  buildFillerAssignmentMap,
  createFillerAssignments,
  getSupportModeFillerRoles,
  isCrubTechBreakableValid,
  isCrubTechPushableValid,
  isFillerDisabled,
  isShadeFillerDisabled,
  isWaterSideSupportFillerValid,
  resolveAssignedFillerName,
} from "@/lib/fillerRules";
import {
  LOCALE_BROWSER,
  SUPPORTED_LOCALES,
  getLocaleLabel,
  getLocalePreference,
  setLocalePreference,
  messages,
  type LocalePreference,
} from "@/lib/messages";
import { PaletteNoticeKind, type PaletteNotice } from "@/types/paletteNotice";
import { decodeFullPreset, encodeFullPreset, loadPresets } from "@/lib/codecPreset";
import { buildInputColorPalette, compareInputColorPalettes, presetCoversAllColors } from "@/lib/colorGridParsingCore";
import { getColorGridCacheKey } from "@/utils/colorGridKey";
import { measureToolbarWidths } from "@/utils/toolbarLayout";
import {
  getShapeForBuildMode,
  getTwoLayerSpacing,
  shouldAssumeSupportFloor,
  CRUBTECH_WATER_DROPS,
  WATER_DROP_INPUT_ORDER,
  getUsedWaterShades,
  mergeWaterStats,
  normalizeUsedWaterDrops,
  resolveTileWaterSetting,
  getFlatBuildAtWorldMinYEligible,
  getBuildAtWorldMinYEligibleForBuildMode,
  type WaterDropShade,
  getPaletteSeedOffset,
} from "@/lib/generationPolicy";
import { countUnsupportedLifts, getGroundedStepColors, getMixedStepSettings, scopeMixedStepPalette } from "@/lib/mixedStepHeights";
import {
  offsetPreviewPixelReplacements,
  buildPreviewVisibleMask,
  getPreviewRangeMax,
  collectVsFillerPreviewReplacements,
  useStepPreview,
  useVsFillerPreviewReplacements,
} from "@/lib/previewImageEdits";
import { SupportMode, type BlockDisplayMode, type ColumnId, type SortDir, type SortKey } from "@/types/ui";
import { INITIAL_COLOR_TABLE_LAYOUT, type ColorTableLayout } from "@/utils/colorTableLayout";
import {
  getBuildModeDownloadSuffix,
  buildModeUsesLayerGap,
  isSuppressStepsBuildMode,
  buildModeUsesPaletteSeed,
  cycleSuppressStepDirection,
  buildModeSupportsCenterOut,
  isSuppressStepDirection,
  isStaircaseBuildMode,
  isSuppressBuildMode,
  isCrubTechBuildMode,
  getVisibleSuppressBuildModes,
  resolveBuildModeSelection,
  shouldIncludeTransparentBlocks,
} from "@/utils/conversion";
import { getClipboardImageFile } from "@/utils/imageInput";
import { formatStacks } from "@/utils/minecraft";
import { BuildMode, SuppressStepDirection, FillerRole } from "@/types/conversion";
import { isFragileBlock } from "@/data/blockFragility";
import { MINECRAFT_VERSIONS, type MinecraftVersion } from "@/data/minecraftVersions";
import { getVersionedSelections } from "@/lib/minecraftVersion";
import { areBlockFallbacksEqual, normalizeBlockFallbacks, updatePresetBlockSelection } from "@/lib/presetFallbacks";
import {
  arePresetBlocksEqual,
  BUILTIN_PRESET_NAMES,
  CRUBTECH_PRESET_NAME,
  UNSAVED_PRESET_NAME,
  findMatchingBuiltinPresetName,
  getBuiltinPreset,
  type BlockPreset,
} from "@/data/presets";
import { ToolbarPresetSettings } from "@/components/ToolbarPresetSettings";
import { ToolbarFillerSettings } from "@/components/ToolbarFillerSettings";
import { PanelColorBlockTable } from "@/components/PanelColorBlockTable";
import { PanelCustomColors } from "@/components/PanelCustomColors";
import { PanelCredits } from "@/components/PanelCredits";
import { PanelImagePreview } from "@/components/PanelImagePreview";
import { SecretsSettingsDialog } from "@/components/SecretsSettingsDialog";
import { PresetFallbackDialog } from "@/components/PresetFallbackDialog";
import { createZip } from "@/utils/zip";
import type { GeneratedShape } from "@/types/shape";
import { yieldToMainThread } from "@/utils/asyncWork";
import { discoverTileModes, getTileBaseGeometry, getTileFinalGeometry, resolvePartyVariant } from "@/lib/tileGeometryWorkerClient";
import type { TileWaterSetting } from "@/lib/tileGeometryWorkerTypes";

function loadCached<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    if (v !== null) return JSON.parse(v);
  } catch {
    /* ignore */
  }
  return fallback;
}

// Maximum distance between drops for a water-flush platform.
const DEFAULT_WEST_EAST_SLOPE_RUN = 7;
const DEFAULT_WEST_EAST_SLOPE_RISE = 0;

function clampWestEastSlopeRun(value: number): number {
  const nextValue = Number.isFinite(value) ? Math.trunc(value) : DEFAULT_WEST_EAST_SLOPE_RUN;
  return Math.max(1, Math.min(MAP_SIZE - 1, nextValue));
}

function clampWestEastSlopeRise(value: number): number {
  const nextValue = Number.isFinite(value) ? Math.trunc(value) : DEFAULT_WEST_EAST_SLOPE_RISE;
  return nextValue;
}

type TileSelectionModifiers = {
  shiftKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
};
type DerivedImageStats = ReturnType<typeof deriveImageStats>;
type MaterialCountsLike = Pick<
  ReturnType<typeof analyzeMaterialNeeds>,
  "blockCounts" | "colorCounts" | "fillerRoleCounts"
>;
type TileBaseAnalysis = {
  tile: ParsedColorGridTile;
  derivedImageStats: DerivedImageStats;
  hasWater: boolean;
  waterSetting: TileWaterSetting;
  baseShapeMap: Partial<Record<BuildMode, GeneratedShape>>;
  baseNorthlineShape: GeneratedShape | null;
  flatModeBehavior: FlatModeBehavior;
  isFlatShape: boolean;
  worldMinY?: GeneratedShape["worldMinY"] | null;
};
type TileGeometryAnalysis = TileBaseAnalysis & {
  shapeMap: Partial<Record<BuildMode, GeneratedShape>>;
  northlineShape: GeneratedShape | null;
  supportShape: GeneratedShape | null;
  fillerNeedStats: { roleCounts: Map<FillerRole, number> } | null;
  northRowSingleLine: boolean;
};
type TileAnalysis = TileGeometryAnalysis & {
  materialNeedStats: ReturnType<typeof analyzeMaterialNeeds> | null;
};
type TileAnalysisResult = {
  buildMode: BuildMode;
  staircaseWinners?: Map<BuildMode, BuildMode>;
  compactDuplicate?: BuildMode;
  partyMinHeight: boolean;
  joined?: Awaited<ReturnType<typeof getJoinedMapGeometry>>;
  tileGeometryAnalyses: TileGeometryAnalysis[];
  aggregateFillerRoleCounts: Map<FillerRole, number>;
  useCrubTech: boolean;
};
type AnalysisProgress = {
  completed: number;
  total: number;
};
type TileAnalysisPhase = "generating" | "joining" | "fillerAnalysis";

// One array for every preset without custom colors, and for an image not yet parsed or analysed,
// so that effects keyed on them do not rerun each render.
const EMPTY_CUSTOM_COLORS: ColorRgb[] = [];
const EMPTY_PARSED_TILES: ParsedColorGridTile[] = [];
const EMPTY_TILE_GEOMETRY_ANALYSES: TileGeometryAnalysis[] = [];
const EMPTY_USED_SHADES_BY_COLOR_KEY = new Map<ColorRefKey, Set<Shade>>();
const EMPTY_USED_COLOR_KEYS = new Set<ColorRefKey>();
const EMPTY_FILLER_ROLE_COUNTS = new Map<FillerRole, number>();
const EMPTY_COLOR_COUNTS: Readonly<Record<string, number>> = Object.freeze({});
const EMPTY_MATERIAL_COUNTS: Readonly<MaterialCountsLike> = Object.freeze({
  blockCounts: EMPTY_COLOR_COUNTS,
  colorCounts: EMPTY_COLOR_COUNTS,
  fillerRoleCounts: EMPTY_FILLER_ROLE_COUNTS,
});

function usesEyeblossoms(blockCounts: Readonly<Record<string, number>>): boolean {
  return Object.entries(blockCounts).some(([block, count]) => count > 0 && ["open_eyeblossom", "closed_eyeblossom"].includes(normalizeBlockId(block)));
}

function areTileAnalysesShallowEqual(left: readonly TileAnalysis[], right: readonly TileAnalysis[]): boolean {
  return left.length === right.length && left.every((tile, index) => tile === right[index]);
}

function buildTileSelectionRange(anchorIndex: number, targetIndex: number): number[] {
  const start = Math.min(anchorIndex, targetIndex);
  const end = Math.max(anchorIndex, targetIndex);
  return Array.from({ length: end - start + 1 }, (_, offset) => start + offset);
}

function normalizeTileSelection(selection: readonly number[], tileCount: number): number[] {
  const next = [...new Set(selection)]
    .filter(index => index >= 0 && index < tileCount)
    .toSorted((a, b) => a - b);
  return next.length === 0 || next.length === tileCount ? [] : next;
}

function getEffectiveTileSelection(selection: readonly number[], tileCount: number): number[] {
  if (selection.length > 0) return [...selection];
  return Array.from({ length: tileCount }, (_, index) => index);
}

function mergeTileSelections(current: readonly number[], next: readonly number[]): number[] {
  return [...new Set([...current, ...next])].toSorted((a, b) => a - b);
}

function toggleTileSelectionIndex(current: readonly number[], tileIndex: number): number[] {
  if (current.includes(tileIndex)) return current.filter(index => index !== tileIndex);
  return [...current, tileIndex].toSorted((a, b) => a - b);
}

function buildWaterDropInputs(dark: number, flat: number, light: number): Record<WaterDropShade, number> {
  return {
    [Shade.Dark]: dark,
    [Shade.Flat]: flat,
    [Shade.Light]: light,
  };
}

function hasAnySharedValue<T>(values: Iterable<T>, target: ReadonlySet<T>): boolean {
  for (const value of values) {
    if (target.has(value)) return true;
  }
  return false;
}

function useHeldValueWhilePending<T>(value: T, pending: boolean): T {
  const heldValueRef = useRef(value);

  useEffect(() => {
    if (!pending) {
      heldValueRef.current = value;
    }
  }, [pending, value]);

  return pending ? heldValueRef.current : value;
}

// A handler for memoized panels: its identity never changes, and it runs the version of the latest render.
function useStableHandler<Args extends unknown[], Result>(handler: (...args: Args) => Result): (...args: Args) => Result {
  const latest = useRef(handler);
  useLayoutEffect(() => {
    latest.current = handler;
  });
  return useCallback((...args: Args) => latest.current(...args), []);
}

function hasCurrentTileGeometryAnalyses(
  parsedTiles: readonly ParsedColorGridTile[],
  tileGeometryAnalyses: readonly TileGeometryAnalysis[],
): boolean {
  if (parsedTiles.length === 0 || tileGeometryAnalyses.length !== parsedTiles.length) return false;
  return parsedTiles.every((tile, index) => tileGeometryAnalyses[index]?.tile.cacheKey === tile.cacheKey);
}

function hasCurrentMaterialAnalyses(
  tileGeometryAnalyses: readonly TileGeometryAnalysis[],
  tileAnalyses: readonly TileAnalysis[],
): boolean {
  if (tileAnalyses.length !== tileGeometryAnalyses.length) return false;
  return tileGeometryAnalyses.every((tile, index) => {
    const tileAnalysis = tileAnalyses[index];
    if (!tileAnalysis) return false;
    if (tileAnalysis.tile.cacheKey !== tile.tile.cacheKey) return false;
    if (tileAnalysis.supportShape !== tile.supportShape) return false;
    return !tile.supportShape || tileAnalysis.materialNeedStats !== null;
  });
}

function getAggregatedFlatModeBehavior(tileAnalyses: readonly TileBaseAnalysis[]): FlatModeBehavior {
  if (tileAnalyses.length === 0 || tileAnalyses.some(tile => !tile.isFlatShape)) return FlatModeBehavior.None;
  return tileAnalyses.some(tile => tile.flatModeBehavior === FlatModeBehavior.ToggleableBuildAtWorldMinY)
    ? FlatModeBehavior.ToggleableBuildAtWorldMinY
    : FlatModeBehavior.Plain;
}

function getTilePositionSuffix(tile: ParsedColorGridTile): string {
  return `-${tile.row + 1}_${tile.col + 1}`;
}

function buildExportStem(
  baseName: string,
  buildModeSuffix: string,
  tile: ParsedColorGridTile | null,
  splitName?: string,
): string {
  return `${baseName}${buildModeSuffix}${splitName ? `-${splitName}` : ""}${tile ? getTilePositionSuffix(tile) : ""}`;
}

type TileShape = {
  tileRows: number;
  tileCols: number;
  tileCount: number;
};

function getTileShapeForDimensions(width: number, height: number): TileShape {
  const tileRows = height > 0 && height % MAP_SIZE === 0 ? height / MAP_SIZE : 0;
  const tileCols = width > 0 && width % MAP_SIZE === 0 ? width / MAP_SIZE : 0;
  return {
    tileRows,
    tileCols,
    tileCount: tileRows * tileCols,
  };
}

function getExpectedTileShape(imageData: ImageData | null, mode: InvalidDimensionsMode): TileShape {
  if (!imageData) return { tileRows: 0, tileCols: 0, tileCount: 0 };
  const target = getTargetTileDimensions(imageData.width, imageData.height, mode);
  return getTileShapeForDimensions(target.width, target.height);
}

function shouldUpdateMainThreadProgress(
  completed: number,
  total: number,
  lastUpdateAtMs: number,
  nowMs: number,
): boolean {
  return completed === total || nowMs - lastUpdateAtMs >= MAIN_THREAD_PROGRESS_INTERVAL_MS;
}

type ShapeWarning = {
  text: string;
  invalid: boolean;
  inactive?: boolean;
};
type ModeOption = { value: BuildMode; label: string; disabled?: boolean; muted?: boolean };

const DEFAULT_STAIRCASE_OPTIONS: ModeOption[] = [
  { value: BuildMode.Flat, label: messages.buildMode.optionLabel(BuildMode.Flat) },
  { value: BuildMode.InclineUp, label: messages.buildMode.optionLabel(BuildMode.InclineUp) },
  { value: BuildMode.InclineDown, label: messages.buildMode.optionLabel(BuildMode.InclineDown) },
  { value: BuildMode.StaircaseNorthline, label: messages.buildMode.optionLabel(BuildMode.StaircaseNorthline) },
  { value: BuildMode.StaircaseSouthline, label: messages.buildMode.optionLabel(BuildMode.StaircaseSouthline) },
  { value: BuildMode.StaircaseClassic, label: messages.buildMode.optionLabel(BuildMode.StaircaseClassic) },
  { value: BuildMode.StaircaseValley, label: messages.buildMode.optionLabel(BuildMode.StaircaseValley) },
  { value: BuildMode.StaircaseGroup, label: messages.buildMode.optionLabel(BuildMode.StaircaseGroup) },
  { value: BuildMode.StaircaseParty, label: messages.buildMode.optionLabel(BuildMode.StaircaseParty) },
];
const PAGE_CONTENT_PADDING_PX = 8; // from outer wrapper `p-2`
const LAYOUT_GAP_PX = 8;
const MAIN_THREAD_PROGRESS_INTERVAL_MS = 32;
const PREVIEW_PAGE_COLUMN_MIN_WIDTH_PX = 320;
// Approximate page chrome around the preview (header, padding, panel text and buttons), so the square
// preview can grow with viewport height on wide displays without overflowing vertically.
const PREVIEW_PAGE_COLUMN_VERTICAL_OFFSET_PX = 120;
const PREVIEW_PAGE_COLUMN_MAX_WIDTH_CSS = `calc(100vh - ${PREVIEW_PAGE_COLUMN_VERTICAL_OFFSET_PX}px)`;

const BASE_SUPPRESS_OPTIONS: ModeOption[] = [
  { value: BuildMode.SuppressSplitRow, label: messages.buildMode.optionLabel(BuildMode.SuppressSplitRow), disabled: true, muted: true },
  { value: BuildMode.SuppressSplitChecker, label: messages.buildMode.optionLabel(BuildMode.SuppressSplitChecker), disabled: true, muted: true },
  { value: BuildMode.SuppressStepPairs, label: messages.buildMode.optionLabel(BuildMode.SuppressStepPairs) },
  { value: BuildMode.SuppressStepChecker, label: messages.buildMode.optionLabel(BuildMode.SuppressStepChecker) },
  { value: BuildMode.Suppress2Layer, label: messages.buildMode.optionLabel(BuildMode.Suppress2Layer) },
  { value: BuildMode.Suppress2LayerLateFillers, label: messages.buildMode.optionLabel(BuildMode.Suppress2LayerLateFillers) },
  { value: BuildMode.Suppress2LayerLatePairs, label: messages.buildMode.optionLabel(BuildMode.Suppress2LayerLatePairs) },
];

function getStaircaseModeOptionsForState(
  imageValid: boolean,
  tileBaseAnalyses: readonly TileBaseAnalysis[],
  tileDerivedImageStats: readonly DerivedImageStats[],
  isFlatShape: boolean,
  hasMultipleTiles: boolean,
  showFlatNbtSuppressStepOptions: boolean,
  staircaseWinners?: ReadonlyMap<BuildMode, BuildMode>,
): ModeOption[] {
  if (!imageValid) {
    return DEFAULT_STAIRCASE_OPTIONS;
  }
  if (showFlatNbtSuppressStepOptions) {
    return DEFAULT_STAIRCASE_OPTIONS.filter(option => option.value === BuildMode.Flat);
  }
  if (hasMultipleTiles) {
    if (tileDerivedImageStats.length === 0) return DEFAULT_STAIRCASE_OPTIONS;
    // The analyses, once there, also know whether combined tiles stay flat together.
    const flatVisible = (tileBaseAnalyses.length ? tileBaseAnalyses : tileDerivedImageStats).every(tile => tile.flatModeBehavior !== FlatModeBehavior.None);
    const inclineUpVisible = tileDerivedImageStats.every(tile =>
      tile.allSameShade === Shade.Dark &&
      getUsedWaterShades(tile.usedShadesByColorKey).size === 0 &&
      !tile.hasTransparency,
    );
    const inclineDownVisible = tileDerivedImageStats.every(tile =>
      tile.allSameShade === Shade.Light &&
      getUsedWaterShades(tile.usedShadesByColorKey).size === 0 &&
      !tile.hasTransparency,
    );
    return DEFAULT_STAIRCASE_OPTIONS.filter(option => {
      switch (option.value) {
        case BuildMode.Flat:
          return flatVisible;
        case BuildMode.InclineUp:
          return inclineUpVisible;
        case BuildMode.InclineDown:
          return inclineDownVisible;
        default:
          return !staircaseWinners || (!inclineUpVisible && !inclineDownVisible && staircaseWinners.get(option.value) === option.value);
      }
    });
  }
  if (tileBaseAnalyses.length === 0) {
    return DEFAULT_STAIRCASE_OPTIONS;
  }
  const visibleModes = new Set<BuildMode>();
  for (const tile of tileBaseAnalyses) {
    for (const mode of Object.keys(tile.baseShapeMap) as BuildMode[]) visibleModes.add(mode);
  }
  const inclineUpVisible = tileBaseAnalyses.every(tile => !!tile.baseShapeMap[BuildMode.InclineUp]);
  const inclineDownVisible = tileBaseAnalyses.every(tile => !!tile.baseShapeMap[BuildMode.InclineDown]);
  return DEFAULT_STAIRCASE_OPTIONS.filter(option => {
    switch (option.value) {
      case BuildMode.Flat:
        return isFlatShape;
      case BuildMode.InclineUp:
        return inclineUpVisible;
      case BuildMode.InclineDown:
        return inclineDownVisible;
      default:
        return visibleModes.has(option.value);
    }
  });
}

function getSuppressModeOptionsForState(
  requiresTwoLayerLateShading: boolean,
  hasMultipleTiles: boolean,
  showFlatNbtSuppressStepOptions: boolean,
): ModeOption[] {
  if (showFlatNbtSuppressStepOptions) {
    return BASE_SUPPRESS_OPTIONS.filter(option => isSuppressStepsBuildMode(option.value));
  }
  const visibleModes = new Set(getVisibleSuppressBuildModes(requiresTwoLayerLateShading));
  return BASE_SUPPRESS_OPTIONS.filter(option => {
    if (hasMultipleTiles && (option.value === BuildMode.SuppressSplitRow || option.value === BuildMode.SuppressSplitChecker)) {
      return false;
    }
    return visibleModes.has(option.value);
  });
}

const Index = () => {
  const [presets, setPresets] = useState<BlockPreset[]>(loadPresets);
  const [savedPresetNames, setSavedPresetNames] = useState(() =>
    new Set(presets.slice(BUILTIN_PRESET_NAMES.length).map(preset => preset.name)),
  );
  const [activeIdx, setActiveIdx] = useState(() => {
    try {
      const name = JSON.parse(localStorage.getItem(LS_KEYS.activePreset) || '""');
      const targetName = name || DEFAULT_ACTIVE_PRESET_NAME;
      const idx = loadPresets().findIndex(p => p.name === targetName);
      if (idx >= 0) return idx;
    } catch {
      /* ignore */
    }
    const idx = loadPresets().findIndex(p => p.name === DEFAULT_ACTIVE_PRESET_NAME);
    return idx >= 0 ? idx : 0;
  });
  const [supportFillerBlock, setSupportFillerBlock] = useState(() => loadCached(LS_KEYS.supportFiller, DEFAULT_SUPPORT_FILLER_BLOCK));
  const [growthCoverBlock, setGrowthCoverBlock] = useState(() => loadCached(LS_KEYS.growthCover, DEFAULT_GROWTH_COVER_BLOCK));
  const [shadeFillerBlock, setShadeFillerBlock] = useState(() => loadCached(LS_KEYS.shadeFiller, DEFAULT_SHADE_FILLER_BLOCK));
  const [crubTechShadeBreakableFillerBlock, setCrubTechShadeBreakableFillerBlock] = useState(() =>
    loadCached(LS_KEYS.crubTechShadeBreakableFiller, DEFAULT_CRUBTECH_SHADE_BREAKABLE_FILLER_BLOCK),
  );
  const [crubTechShadePushableFillerBlock, setCrubTechShadePushableFillerBlock] = useState(() =>
    loadCached(LS_KEYS.crubTechShadePushableFiller, DEFAULT_CRUBTECH_SHADE_PUSHABLE_FILLER_BLOCK),
  );
  const [suppress2LayerLateFillerBlock, setSuppress2LayerLateFillerBlock] = useState(() => loadCached(LS_KEYS.suppress2LayerLateFiller, DEFAULT_SUPPRESS_2LAYER_LATE_FILLER_BLOCK));
  const [dominateVoidFillerBlock, setDominateVoidFillerBlock] = useState(() => loadCached(LS_KEYS.dominateVoidFiller, DEFAULT_DOMINATE_VOID_SHADE_FILLER_BLOCK));
  const [recessiveVoidFillerBlock, setRecessiveVoidFillerBlock] = useState(() => loadCached(LS_KEYS.recessiveVoidFiller, DEFAULT_RECESSIVE_VOID_SHADE_FILLER_BLOCK));
  const [preferredBuildMode, setPreferredBuildMode] = useState<BuildMode>(() => {
    const storedBuildMode = loadCached(LS_KEYS.buildMode, DEFAULT_BUILD_MODE);
    return Object.values(BuildMode).includes(storedBuildMode as BuildMode) ? storedBuildMode : DEFAULT_BUILD_MODE;
  });
  // Constraints may change the live modes, but only user choices replace saved preferences.
  const [buildMode, setResolvedBuildMode] = useState(preferredBuildMode);
  const setBuildMode = (mode: BuildMode) => {
    setPreferredBuildMode(mode);
    setResolvedBuildMode(mode);
  };
  const [preferredSupportMode, setPreferredSupportMode] = useState<SupportMode>(() =>
    loadCached(LS_KEYS.supportMode, DEFAULT_SUPPORT_MODE),
  );
  const [resolvedSupportMode, setResolvedSupportMode] = useState(preferredSupportMode);
  const setSupportMode = (mode: SupportMode) => {
    setPreferredSupportMode(mode);
    setResolvedSupportMode(mode);
  };
  const [suppressStepDirection, setSuppressDirection] = useState<SuppressStepDirection>(() => {
    const storedDirection = loadCached(LS_KEYS.suppressStepDirection, DEFAULT_SUPPRESS_STEP_DIRECTION);
    return isSuppressStepDirection(storedDirection) ? storedDirection : DEFAULT_SUPPRESS_STEP_DIRECTION;
  });
  const [suppressCenterOut, setSuppressCenterOut] = useState(() => loadCached(LS_KEYS.suppressCenterOut, DEFAULT_SUPPRESS_CENTER_OUT));
  const calcSuppressCenterOut = useDeferredValue(suppressCenterOut && isSuppressStepsBuildMode(buildMode));
  const [vsFillerLoadSpotDirection, setVsFillerLoadSpotDirection] = useState<SuppressStepDirection>(() => {
    const storedDirection = loadCached(LS_KEYS.vsFillerLoadSpotDirection, DEFAULT_VS_FILLER_LOAD_DIRECTION);
    return isSuppressStepDirection(storedDirection) ? storedDirection : DEFAULT_VS_FILLER_LOAD_DIRECTION;
  });
  const [partyMinHeight, setPartyMinHeight] = useState(() => loadCached(LS_KEYS.partyMinHeight, DEFAULT_PARTY_MIN_HEIGHT));
  const [joinTiles, setJoinTiles] = useState(() => loadCached(LS_KEYS.joinTiles, DEFAULT_JOIN_TILES));
  const [proPaletteSeed, setProPaletteSeed] = useState(() => loadCached(LS_KEYS.paletteSeed, DEFAULT_PALETTE_SEED));
  const calcProPaletteSeed = useDeferredValue(proPaletteSeed);
  const [layerGap, setLayerGap] = useState(() => loadCached(LS_KEYS.layerGap, DEFAULT_LAYER_GAP));
  const calcLayerGap = useDeferredValue(layerGap);
  const [suppress2LayerLatePairsGap, setSuppress2LayerLatePairsGap] = useState(() =>
    loadCached(LS_KEYS.suppress2LayerLatePairsGap, DEFAULT_SUPPRESS_2LAYER_LATE_PAIRS_GAP),
  );
  const calcSuppress2LayerLatePairsGap = useDeferredValue(suppress2LayerLatePairsGap);
  const [crubTech, setCrubTech] = useState(() => loadCached(LS_KEYS.crubTech, DEFAULT_CRUBTECH));
  const supportMode = crubTech && isCrubTechBuildMode(buildMode) ? preferredSupportMode : resolvedSupportMode;
  const [mixSteps, setMixSteps] = useState(() => loadCached(LS_KEYS.mixSteps, DEFAULT_MIX_STEPS));
  const calcMixSteps = useDeferredValue(mixSteps);
  const [keepSuppressExtras, setKeepSuppressExtras] = useState(() => loadCached(LS_KEYS.keepSuppressExtras, DEFAULT_KEEP_SUPPRESS_EXTRAS));
  const activeKeepSuppressExtras = keepSuppressExtras && isSuppressStepsBuildMode(buildMode);
  const calcKeepSuppressExtras = useDeferredValue(activeKeepSuppressExtras);
  const [lightWaterDrop, setLightWaterDrop] = useState(() => loadCached(LS_KEYS.lightWaterDrop, DEFAULT_LIGHT_WATER_DROP));
  const calcLightWaterDrop = useDeferredValue(lightWaterDrop);
  const [flatWaterDrop, setFlatWaterDrop] = useState(() => loadCached(LS_KEYS.flatWaterDrop, DEFAULT_FLAT_WATER_DROP));
  const calcFlatWaterDrop = useDeferredValue(flatWaterDrop);
  const [darkWaterDrop, setDarkWaterDrop] = useState(() => loadCached(LS_KEYS.darkWaterDrop, DEFAULT_DARK_WATER_DROP));
  const calcDarkWaterDrop = useDeferredValue(darkWaterDrop);
  const [buildAtWorldMinY, setBuildAtWorldMinY] = useState(() => loadCached(LS_KEYS.buildAtWorldMinY, DEFAULT_BUILD_AT_WORLD_MIN_Y));
  const [showVsFillersInPreview, setShowVsFillersInPreview] = useState(() => loadCached(LS_KEYS.showVsFillersInPreview, DEFAULT_SHOW_VS_FILLERS_IN_PREVIEW));
  const [showIds, setShowIds] = useState(() => loadCached(LS_KEYS.showIds, DEFAULT_SHOW_IDS));
  const [showNames, setShowNames] = useState(() => loadCached(LS_KEYS.showNames, DEFAULT_SHOW_NAMES));
  const [showOptions, setShowOptions] = useState(() => loadCached(LS_KEYS.showOptions, DEFAULT_SHOW_OPTIONS));
  const [blockDisplayMode, setBlockDisplayMode] = useState<BlockDisplayMode>(() =>
    loadCached(LS_KEYS.blockDisplayMode, DEFAULT_BLOCK_DISPLAY_MODE),
  );
  const [blockColExpanded, setBlockColExpanded] = useState(() => loadCached(LS_KEYS.blockColExpanded, DEFAULT_BLOCK_COLUMN_EXPANDED));
  const [sortKey, setSortKey] = useState<SortKey>(() => loadCached(LS_KEYS.sortKey, DEFAULT_SORT_KEY));
  const [sortDir, setSortDir] = useState<SortDir>(() => loadCached(LS_KEYS.sortDir, DEFAULT_SORT_DIR));
  const [showStacks, setShowStacks] = useState(() => loadCached(LS_KEYS.showStacks, DEFAULT_MC_UNITS));
  const [showMaxPerSplit, setShowMaxPerSplit] = useState(() => loadCached(LS_KEYS.maxPerSplit, DEFAULT_MAX_PER_SPLIT));
  const [columnOrder, setColumnOrder] = useState<ColumnId[]>(() => loadCached(LS_KEYS.columnOrder, DEFAULT_COLUMN_ORDER));
  const [showTransparentRow, setShowTransparentRow] = useState(() => loadCached(LS_KEYS.showTransparentRow, DEFAULT_SHOW_TRANSPARENT_ROW));
  const [showExcludedBlocks, setShowExcludedBlocks] = useState(() => loadCached(LS_KEYS.showExcludedBlocks, DEFAULT_SHOW_EXCLUDED_BLOCKS));
  const [showMapArtHash, setShowMapArtHash] = useState(() => loadCached(LS_KEYS.showMapArtHash, DEFAULT_SHOW_MAP_ART_HASH));
  const [collapseDuplicateNbtPaletteStates, setCollapseDuplicateNbtPaletteStates] = useState(() => loadCached(
    LS_KEYS.collapseDuplicateNbtPaletteStates,
    DEFAULT_COLLAPSE_DUPLICATE_NBT_PALETTE_STATES,
  ));
  const [forceXZ128, setForceXZ128] = useState(() => loadCached(LS_KEYS.forceXZ128, DEFAULT_FORCE_XZ128));
  const [forceZ129, setForceZ129] = useState(() => loadCached(LS_KEYS.forceZ129, DEFAULT_FORCE_Z129));
  const [applySupportFloorYs, setApplySupportFloorYs] = useState(() => loadCached(LS_KEYS.applySupportFloorYs, DEFAULT_APPLY_SUPPORT_FLOOR_YS));
  const [belowPlatformWater, setBelowPlatformWater] = useState(() => loadCached(LS_KEYS.belowPlatformWater, DEFAULT_BELOW_PLATFORM_WATER));
  const [skipEmptySuppressSteps, setSkipEmptySuppressSteps] = useState(() => loadCached(LS_KEYS.skipEmptySuppressSteps, DEFAULT_SKIP_EMPTY_SUPPRESS_STEPS));
  const [minSuppressStepOffset, setMinSuppressStepOffset] = useState(() => {
    const value = loadCached(LS_KEYS.minSuppressStepOffset, DEFAULT_MIN_SUPPRESS_STEP_OFFSET);
    return Number.isSafeInteger(value) && value >= SUPPRESS_STEP_LIMITS.minOffset
      ? Math.min(SUPPRESS_STEP_LIMITS.maxOffset, value) : DEFAULT_MIN_SUPPRESS_STEP_OFFSET;
  });
  const [uniformSuppressStepSpacing, setUniformSuppressStepSpacing] = useState(() => loadCached(LS_KEYS.uniformSuppressStepSpacing, DEFAULT_UNIFORM_SUPPRESS_STEP_SPACING));
  const [showAlignmentReminder, setShowAlignmentReminder] = useState(() => loadCached(LS_KEYS.showAlignmentReminder, DEFAULT_SHOW_ALIGNMENT_REMINDER));
  const [showNooblineWarnings, setShowNooblineWarnings] = useState(() => loadCached(LS_KEYS.showNooblineWarnings, DEFAULT_SHOW_NOOBLINE_WARNINGS));
  const [showVsFillerWarnings, setShowVsFillerWarnings] = useState(() => loadCached(LS_KEYS.showVsFillerWarnings, DEFAULT_SHOW_VS_FILLER_WARNINGS));
  const [showLiftSupportNotice, setShowLiftSupportNotice] = useState(() => loadCached(LS_KEYS.showLiftSupportNotice, DEFAULT_SHOW_LIFT_SUPPORT_NOTICE));
  const [showFlatNbtSuppressStepModes, setShowFlatNbtSuppressStepModes] = useState(() => loadCached(
    LS_KEYS.showFlatNbtSuppressStepModes,
    DEFAULT_SHOW_FLAT_NBT_SUPPRESS_STEP_MODES,
  ));
  const [mixedStepReachableTop, setMixedStepReachableTop] = useState(() => loadCached(LS_KEYS.mixedStepReachableTop, MIXED_STEP_REACHABLE_TOP));
  const [maxStepColorBlockLift, setMaxStepColorBlockLift] = useState(() => {
    const value = loadCached(LS_KEYS.maxStepColorBlockLift, MAX_STEP_COLOR_BLOCK_LIFT);
    return Number.isSafeInteger(value) && value >= 0 ? Math.min(SUPPRESS_STEP_LIMITS.maxLift, value) : MAX_STEP_COLOR_BLOCK_LIFT;
  });
  const [sharedBuildMode, setSharedBuildMode] = useState<BuildMode | null>(null);
  const flatSuppressStepsEnabled = showFlatNbtSuppressStepModes ||
    (buildMode === sharedBuildMode && isSuppressStepsBuildMode(buildMode));
  const [markSuppressLoadSpotsInSchematic, setMarkSuppressLoadSpotsInSchematic] = useState(() =>
    loadCached(LS_KEYS.markSuppressLoadSpotsInSchematic, DEFAULT_MARK_SUPPRESS_LOAD_SPOTS_IN_SCHEMATIC),
  );
  const [suppressLoadSpotMarkerBlock, setSuppressLoadSpotMarkerBlock] = useState<SuppressLoadSpotMarkerBlock>(() => {
    const stored = loadCached(LS_KEYS.suppressLoadSpotMarkerBlock, DEFAULT_SUPPRESS_LOAD_SPOT_MARKER_BLOCK);
    return SUPPRESS_LOAD_SPOT_MARKER_BLOCK_OPTIONS.includes(stored as SuppressLoadSpotMarkerBlock)
      ? stored as SuppressLoadSpotMarkerBlock
      : DEFAULT_SUPPRESS_LOAD_SPOT_MARKER_BLOCK;
  });
  const [autoScalePixelArt, setAutoScalePixelArt] = useState(() =>
    loadCached(LS_KEYS.autoScalePixelArt, DEFAULT_AUTO_SCALE_PIXEL_ART),
  );
  const [pixelArtScaleMode, setPixelArtScaleMode] = useState<PixelArtScaleMode>(() => {
    const stored = loadCached(LS_KEYS.pixelArtScaleMode, DEFAULT_PIXEL_ART_SCALE_MODE);
    return PIXEL_ART_SCALE_MODE_OPTIONS.includes(stored as PixelArtScaleMode)
      ? stored as PixelArtScaleMode : DEFAULT_PIXEL_ART_SCALE_MODE;
  });
  const [invalidDimensionsStrategyOverride, setInvalidDimensionsStrategyOverride] =
    useState<InvalidDimensionsStrategy | null>(null);
  const [autoFixInvalidDimensions, setAutoFixInvalidDimensions] = useState(() =>
    loadCached(LS_KEYS.autoFixInvalidDimensions, DEFAULT_AUTO_FIX_INVALID_DIMENSIONS),
  );
  const [invalidDimensionsStrategy, setInvalidDimensionsStrategy] = useState<InvalidDimensionsStrategy>(() => {
    const stored = loadCached(LS_KEYS.invalidDimensionsStrategy, DEFAULT_INVALID_DIMENSIONS_STRATEGY);
    return INVALID_DIMENSIONS_STRATEGY_OPTIONS.includes(stored as InvalidDimensionsStrategy)
      ? stored as InvalidDimensionsStrategy
      : DEFAULT_INVALID_DIMENSIONS_STRATEGY;
  });
  const [invalidColorsPaletteOverride, setInvalidColorsPaletteOverride] = useState<InvalidColorsPalette | null>(null);
  const [autoFixInvalidColors, setAutoFixInvalidColors] = useState(() =>
    loadCached(LS_KEYS.autoFixInvalidColors, DEFAULT_AUTO_FIX_INVALID_COLORS),
  );
  const [invalidColorsPalette, setInvalidColorsPalette] = useState<InvalidColorsPalette>(() => {
    const stored = loadCached(LS_KEYS.invalidColorsPalette, DEFAULT_INVALID_COLORS_PALETTE);
    return INVALID_COLORS_PALETTE_OPTIONS.includes(stored as InvalidColorsPalette)
      ? stored as InvalidColorsPalette
      : DEFAULT_INVALID_COLORS_PALETTE;
  });
  const [minecraftVersion, setMinecraftVersion] = useState<MinecraftVersion>(() => {
    const stored = loadCached(LS_KEYS.minecraftVersion, DEFAULT_MINECRAFT_VERSION);
    return Object.hasOwn(MINECRAFT_VERSIONS, stored) ? stored as MinecraftVersion : DEFAULT_MINECRAFT_VERSION;
  });
  // Error actions retarget just the loaded image; the saved settings are untouched.
  const effectiveInvalidDimensionsMode = invalidDimensionsStrategyOverride
    ?? (autoFixInvalidDimensions ? invalidDimensionsStrategy : "reject");
  const effectiveInvalidColorsPalette = invalidColorsPaletteOverride ?? (autoFixInvalidColors ? invalidColorsPalette : null);
  const handleAutoFixInvalidDimensionsChange = useCallback<Dispatch<SetStateAction<boolean>>>(value => {
    setInvalidDimensionsStrategyOverride(null);
    setAutoFixInvalidDimensions(value);
  }, []);
  const handleInvalidDimensionsStrategyChange = useCallback<Dispatch<SetStateAction<InvalidDimensionsStrategy>>>(
    value => {
      setInvalidDimensionsStrategyOverride(null);
      setInvalidDimensionsStrategy(value);
    },
    [],
  );
  const handleAutoFixInvalidColorsChange: Dispatch<SetStateAction<boolean>> = value => {
    setInvalidColorsPaletteOverride(null);
    setAutoFixInvalidColors(value);
  };
  const handleInvalidColorsPaletteChange: Dispatch<SetStateAction<InvalidColorsPalette>> = value => {
    setInvalidColorsPaletteOverride(null);
    setInvalidColorsPalette(value);
  };
  const [customColors, setCustomColors] = useState<ColorRgb[]>([]);
  const [selectedBlocksCustom, setSelectedBlocksCustom] = useState<Record<number, string>>({});
  const [customMode, setCustomMode] = useState<"custom" | number>("custom");
  const [newCustom, setNewCustom] = useState({ r: "", g: "", b: "", block: "" });
  const [sourceImageData, setSourceImageData] = useState<ImageData | null>(null);
  const imageData = useMemo(
    () => sourceImageData && scalePixelArt(sourceImageData, autoScalePixelArt ? pixelArtScaleMode : null),
    [sourceImageData, autoScalePixelArt, pixelArtScaleMode],
  );
  const [acceptedUpload, setAcceptedUpload] = useState<ImageData | null>(null);
  const [imageName, setImageName] = useState("");
  const [imageValid, setImageValid] = useState(false);
  const [paletteNotices, setPaletteNotices] = useState<PaletteNotice[]>([]);
  const [converting, setConverting] = useState(false);
  const [showUnusedColors, setShowUnusedColors] = useState(false);
  const [isDark, setIsDark] = useState(getDarkTheme);
  const [localePreference, setLocalePreferenceState] = useState<LocalePreference>(getLocalePreference);
  const [showSecretsDialog, setShowSecretsDialog] = useState(false);
  const [pendingBlockSelection, setPendingBlockSelection] = useState<{
    id: number; block: string; preset: BlockPreset; version: MinecraftVersion;
  } | null>(null);
  useEffect(() => {
    const openSecrets = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.repeat || event.defaultPrevented) return;
      // Text entry keeps Escape while focused; one that blurs itself on Escape hands it on.
      // Closed dropdowns, checkboxes and buttons keep focus after a click but do not use Escape.
      if (event.target instanceof HTMLElement && event.target === document.activeElement && event.target.closest(
        "textarea, [contenteditable], input:not([type=checkbox], [type=radio], [type=range], [type=button], [type=submit], [type=reset], [type=color], [type=file])",
      )) return;
      if (event.target instanceof HTMLElement && event.target.closest("[role=dialog], dialog")) return;
      setShowSecretsDialog(true);
    };
    window.addEventListener("keydown", openSecrets);
    return () => window.removeEventListener("keydown", openSecrets);
  }, []);
  const [copyPosition, setCopyPosition] = useState<{ x: number; y: number } | null>(null);
  const [colRangeEnabled, setColRangeEnabled] = useState(false);
  const [colStart, setColStart] = useState(0);
  const [colEnd, setColEnd] = useState(127);
  const [westEastSlopeEnabled, setWestEastSlopeEnabled] = useState(false);
  const [westEastSlopeRun, setWestEastSlopeRunState] = useState(DEFAULT_WEST_EAST_SLOPE_RUN);
  const [westEastSlopeRise, setWestEastSlopeRiseState] = useState(DEFAULT_WEST_EAST_SLOPE_RISE);
  const setWestEastSlopeRun = useCallback((value: number) => setWestEastSlopeRunState(clampWestEastSlopeRun(value)), []);
  const setWestEastSlopeRise = useCallback((value: number) => setWestEastSlopeRiseState(clampWestEastSlopeRise(value)), []);
  const colStartRef = useRef(0);
  const colEndRef = useRef(127);
  useEffect(() => { colStartRef.current = colStart; }, [colStart]);
  useEffect(() => { colEndRef.current = colEnd; }, [colEnd]);
  const [decodedColorGrid, setDecodedColorGrid] = useState<ColorGrid | null>(null);
  const [autoPickSupports, setAutoPickSupports] = useState(false);
  const [parsedImageSetState, setParsedImageSetState] = useState<ColorGridSetParseResult | null>(null);
  const [isParsingImage, setIsParsingImage] = useState(false);
  const [hasPendingIncomingImage, setHasPendingIncomingImage] = useState(false);
  const pendingIncomingTileCount = hasPendingIncomingImage
    ? getExpectedTileShape(imageData, effectiveInvalidDimensionsMode).tileCount : null;
  const [parseProgress, setParseProgress] = useState<AnalysisProgress | null>(null);
  const [selectedTileIndices, setSelectedTileIndices] = useState<number[]>([]);
  const [tileSelectionAnchorIndex, setTileSelectionAnchorIndex] = useState<number | null>(null);
  const [imageLossyFormatLabel, setImageLossyFormatLabel] = useState<string | null>(null);
  const previousMaterialInputsRef = useRef<{
    autoPickSupports: boolean;
    signature: string;
    colorAssignmentsByKey: Map<ColorRefKey, string>;
    fillerAssignmentsByRole: Map<FillerRole, string>;
    applySupportFloorYs: boolean;
    keepSuppressExtras: boolean;
  } | null>(null);
  const decodedImageSet = useMemo<ColorGridSetParseResult | null>(
    () => decodedColorGrid
      ? {
          imageData: createImageDataFromColorGrid(decodedColorGrid, customColors),
          tiles: [{
            row: 0,
            col: 0,
            startX: 0,
            startZ: 0,
            colorGrid: decodedColorGrid,
            imageStats: computeColorGridStats(decodedColorGrid),
            cacheKey: getColorGridCacheKey(decodedColorGrid),
          }],
          tileRows: 1,
          tileCols: 1,
          paletteNotices: [],
          hasBlockingIssue: false,
        }
      : null,
    [decodedColorGrid, customColors],
  );
  const parsedImageSet = decodedImageSet ?? parsedImageSetState;
  const parsedTiles = parsedImageSet?.tiles ?? EMPTY_PARSED_TILES;
  const joinedSelection = useMemo(() => getJoinedSelection(
    selectedTileIndices.length > 0 ? parsedTiles.filter((_, index) => selectedTileIndices.includes(index)) : parsedTiles,
  ), [parsedTiles, selectedTileIndices]);
  const joinSelection = joinTiles && !markSuppressLoadSpotsInSchematic ? joinedSelection : null;
  // Suppress modes build each tile alone. Tiles combined into one build stand on no platform, so nothing can be assumed below one.
  const combines = (mode: BuildMode) => !!joinSelection && !isSuppressBuildMode(mode);
  // Never flash a new raw upload before validation accepts it.
  const hideUploadedPreview = !decodedColorGrid && imageData !== acceptedUpload;
  const expectedTileShape = getExpectedTileShape(imageData, effectiveInvalidDimensionsMode);
  const tileRows = parsedImageSet?.tileRows ?? expectedTileShape.tileRows;
  const tileCols = parsedImageSet?.tileCols ?? expectedTileShape.tileCols;
  const tileCount = parsedTiles.length > 0 ? parsedTiles.length : expectedTileShape.tileCount;
  const hasMultipleTiles = tileCount > 1;
  const displayImageData =
    hideUploadedPreview
      ? null
      : pendingIncomingTileCount !== null
        ? imageData
        : (parsedImageSet?.imageData ?? imageData);
  const imageColorGrid = tileCount === 1 ? (parsedTiles[0]?.colorGrid ?? null) : null;
  const parseRelevantCustomColorKey = useMemo(() => getParseRelevantCustomColorsKey(customColors), [customColors]);
  const fileRef = useRef<HTMLInputElement>(null);
  const fileLoadRequestIdRef = useRef(0);
  // A new upload clears the tile selection together with the old image, which stays on screen until then.
  const clearSelectionWithImageRef = useRef(false);

  const presetToolbarSectionRef = useRef<HTMLElement>(null);
  const fillerToolbarSectionRef = useRef<HTMLElement>(null);
  const leftColumnRef = useRef<HTMLDivElement>(null);
  const layoutRootRef = useRef<HTMLDivElement>(null);
  const creditsRef = useRef<HTMLDivElement>(null);
  const [presetToolbarMinWidthPx, setPresetToolbarMinWidthPx] = useState(0);
  const [fillerToolbarMinWidthPx, setFillerToolbarMinWidthPx] = useState(0);
  const [colorTableMinWidthPx, setColorTableMinWidthPx] = useState(0);
  const [colorTableLayout, setColorTableLayout] = useState<ColorTableLayout>(INITIAL_COLOR_TABLE_LAYOUT);
  const [isStackedLayout, setIsStackedLayout] = useState(false);
  const [creditsFloatGapPx, setCreditsFloatGapPx] = useState(0);
  const creditsFloatGapRef = useRef(0);

  // Dynamic favicon: outlined version when an image is loaded
  useEffect(() => {
    const link = document.querySelector("link[rel='icon']") as HTMLLinkElement | null;
    if (!link) return;
    const base = import.meta.env.BASE_URL || "/";
    link.href = `${base}${imageData ? "favicon-active.png" : "favicon.png"}`;
  }, [imageData]);
  useEffect(() => observeTheme(setIsDark), []);

  const preset = presets[activeIdx] || getBuiltinPreset(DEFAULT_ACTIVE_PRESET_NAME)!;
  const effectiveSelectedBlocks = useMemo(
    () => getVersionedSelections(preset.selectedBlocks, minecraftVersion, preset.blockFallbacks),
    [preset.selectedBlocks, preset.blockFallbacks, minecraftVersion],
  );
  // Keep parsing stable when swapping blocks with the same allowed colors/shades.
  const selectedColorKey = JSON.stringify([
    ...Object.entries(effectiveSelectedBlocks).filter(([, block]) => block).map(([id]) => getColorRefKey({ id: Number(id), isCustom: false })),
    ...customColors.flatMap((_, id) => getSelectedCustomColorBlock(selectedBlocksCustom, id, customColors) ? [getColorRefKey({ id, isCustom: true })] : []),
  ]);
  const allowedColorKey = effectiveInvalidColorsPalette && effectiveInvalidColorsPalette !== "full" ? selectedColorKey : undefined;
  const hasPresetColors = useMemo(
    () => (JSON.parse(selectedColorKey) as ColorRefKey[]).some(key => key !== getColorRefKey({ id: TRANSPARENCY_BASE_INDEX, isCustom: false })),
    [selectedColorKey],
  );
  const fullInputPalette = useMemo(
    () => presetCoversAllColors(customColors, JSON.parse(selectedColorKey)),
    [parseRelevantCustomColorKey, selectedColorKey],
  );
  const flatInputPalette = effectiveInvalidColorsPalette === "current-flat";
  // Allow dropped water, or top-aligned water columns with room below the surface.
  const allowDeepFlatWater = (belowPlatformWater && !combines(buildMode)) || !buildAtWorldMinY;
  const inputPaletteEquivalence = useMemo(
    () => compareInputColorPalettes(imageData, customColors, JSON.parse(selectedColorKey), allowDeepFlatWater,
      imageData ? getTargetTileDimensions(imageData.width, imageData.height, effectiveInvalidDimensionsMode) : undefined),
    [imageData, parseRelevantCustomColorKey, selectedColorKey, allowDeepFlatWater, effectiveInvalidDimensionsMode],
  );
  const allowedColors = useMemo(
    () => allowedColorKey === undefined ? undefined : buildInputColorPalette(JSON.parse(allowedColorKey), flatInputPalette, allowDeepFlatWater),
    [allowedColorKey, flatInputPalette, allowDeepFlatWater],
  );
  const activePresetBuiltinTooltip = activeIdx < BUILTIN_PRESET_NAMES.length
    ? messages.presets.builtinTooltip(preset.name)
    : undefined;

  const [savedPresetSnapshot, setSavedPresetSnapshot] = useState<{
    selectedBlocks: Record<number, string>;
    blockFallbacks?: BlockPreset["blockFallbacks"];
    customColors: ColorRgb[];
    selectedBlocksCustom: Record<number, string>;
  } | null>(null);
  const preCrubTechPresetRef = useRef<{
    preset: BlockPreset;
    savedSnapshot: typeof savedPresetSnapshot;
  } | null>(null);
  const activePresetCustomColors = preset.customColors ?? EMPTY_CUSTOM_COLORS;
  const activePresetCustomSelectedBlocks = useMemo(
    () => normalizeCustomSelectedBlocks(activePresetCustomColors, preset.selectedBlocksCustom),
    [activePresetCustomColors, preset.selectedBlocksCustom],
  );

  const capturePresetSnapshot = useCallback(
    () => ({
      selectedBlocks: { ...preset.selectedBlocks },
      blockFallbacks: normalizeBlockFallbacks(preset.blockFallbacks, preset.selectedBlocks),
      customColors: cloneCustomColors(customColors),
      selectedBlocksCustom: normalizeCustomSelectedBlocks(customColors, selectedBlocksCustom),
    }),
    [preset.selectedBlocks, preset.blockFallbacks, customColors, selectedBlocksCustom],
  );

  // Compute dirty by comparing current preset-owned state to saved snapshot
  const presetDirty = useMemo(() => {
    if (!savedPresetSnapshot) return false;
    const current = preset.selectedBlocks;
    const allKeys = new Set([...Object.keys(savedPresetSnapshot.selectedBlocks), ...Object.keys(current)]);
    for (const k of allKeys) {
      if ((savedPresetSnapshot.selectedBlocks[Number(k)] ?? "") !== (current[Number(k)] ?? "")) return true;
    }
    return (
      !areBlockFallbacksEqual(preset.blockFallbacks, savedPresetSnapshot.blockFallbacks) ||
      !areCustomColorsEqual(customColors, savedPresetSnapshot.customColors) ||
      !areCustomSelectedBlocksEqual(selectedBlocksCustom, savedPresetSnapshot.selectedBlocksCustom, customColors)
    );
  }, [preset.selectedBlocks, preset.blockFallbacks, customColors, selectedBlocksCustom, savedPresetSnapshot]);
  const currentPresetIsUnsavedAuto = preset.name === UNSAVED_PRESET_NAME;

  const markSavedDeferred = useCallback(() => {
    setSavedPresetSnapshot(null);
    markSavedNextRef.current = true;
  }, []);

  const markSavedImmediate = useCallback(() => {
    setSavedPresetNames(names => new Set(names).add(preset.name));
    setSavedPresetSnapshot(capturePresetSnapshot());
  }, [capturePresetSnapshot, preset.name]);

  const markSavedNextRef = useRef(true);

  useEffect(() => {
    if (markSavedNextRef.current) {
      if (!areCustomColorsEqual(customColors, activePresetCustomColors)) return;
      if (!areCustomSelectedBlocksEqual(selectedBlocksCustom, activePresetCustomSelectedBlocks, activePresetCustomColors)) return;
      setSavedPresetSnapshot(capturePresetSnapshot());
      markSavedNextRef.current = false;
    }
  }, [activePresetCustomColors, activePresetCustomSelectedBlocks, capturePresetSnapshot, customColors, selectedBlocksCustom]);

  useEffect(() => {
    setCustomColors(current =>
      areCustomColorsEqual(current, activePresetCustomColors) ? current : cloneCustomColors(activePresetCustomColors),
    );
    setSelectedBlocksCustom(current =>
      areCustomSelectedBlocksEqual(current, activePresetCustomSelectedBlocks, activePresetCustomColors)
        ? current
        : normalizeCustomSelectedBlocks(activePresetCustomColors, activePresetCustomSelectedBlocks),
    );
  }, [activeIdx, activePresetCustomColors, activePresetCustomSelectedBlocks]);

  // Persist settings to localStorage
  useEffect(() => {
    const persistedPresets = presets.flatMap((p, idx) => {
      if (getBuiltinPreset(p.name) || (idx === activeIdx && currentPresetIsUnsavedAuto)) return [];
      // Keep the last saved version on disk, not the pending edits.
      if (idx === activeIdx && presetDirty && savedPresetNames.has(p.name) && savedPresetSnapshot) {
        return [{ ...p, ...savedPresetSnapshot }];
      }
      return [p];
    });
    try {
      localStorage.setItem(LS_KEYS.presets, JSON.stringify(persistedPresets));
    } catch { /* Presets remain usable in memory when storage is blocked or full. */ }
  }, [presets, activeIdx, currentPresetIsUnsavedAuto, presetDirty, savedPresetNames, savedPresetSnapshot]);
  const savedSettings = useRef<Record<string, unknown>>({});
  useEffect(() => {
    const settings = {
      [LS_KEYS.activePreset]: preset.name,
      [LS_KEYS.supportFiller]: supportFillerBlock,
      [LS_KEYS.growthCover]: growthCoverBlock,
      [LS_KEYS.shadeFiller]: shadeFillerBlock,
      [LS_KEYS.crubTechShadeBreakableFiller]: crubTechShadeBreakableFillerBlock,
      [LS_KEYS.crubTechShadePushableFiller]: crubTechShadePushableFillerBlock,
      [LS_KEYS.suppress2LayerLateFiller]: suppress2LayerLateFillerBlock,
      [LS_KEYS.dominateVoidFiller]: dominateVoidFillerBlock,
      [LS_KEYS.recessiveVoidFiller]: recessiveVoidFillerBlock,
      [LS_KEYS.buildMode]: preferredBuildMode,
      [LS_KEYS.supportMode]: preferredSupportMode,
      [LS_KEYS.suppressStepDirection]: suppressStepDirection,
      [LS_KEYS.suppressCenterOut]: suppressCenterOut,
      [LS_KEYS.vsFillerLoadSpotDirection]: vsFillerLoadSpotDirection,
      [LS_KEYS.paletteSeed]: proPaletteSeed,
      [LS_KEYS.partyMinHeight]: partyMinHeight,
      [LS_KEYS.layerGap]: layerGap,
      [LS_KEYS.suppress2LayerLatePairsGap]: suppress2LayerLatePairsGap,
      [LS_KEYS.crubTech]: crubTech,
      [LS_KEYS.mixSteps]: mixSteps,
      [LS_KEYS.keepSuppressExtras]: keepSuppressExtras,
      [LS_KEYS.lightWaterDrop]: lightWaterDrop,
      [LS_KEYS.flatWaterDrop]: flatWaterDrop,
      [LS_KEYS.darkWaterDrop]: darkWaterDrop,
      [LS_KEYS.buildAtWorldMinY]: buildAtWorldMinY,
      [LS_KEYS.showVsFillersInPreview]: showVsFillersInPreview,
      [LS_KEYS.showIds]: showIds,
      [LS_KEYS.showNames]: showNames,
      [LS_KEYS.showOptions]: showOptions,
      [LS_KEYS.blockDisplayMode]: blockDisplayMode,
      [LS_KEYS.blockColExpanded]: blockColExpanded,
      [LS_KEYS.sortKey]: sortKey,
      [LS_KEYS.sortDir]: sortDir,
      [LS_KEYS.showStacks]: showStacks,
      [LS_KEYS.maxPerSplit]: showMaxPerSplit,
      [LS_KEYS.joinTiles]: joinTiles,
      [LS_KEYS.columnOrder]: columnOrder,
      [LS_KEYS.showTransparentRow]: showTransparentRow,
      [LS_KEYS.showExcludedBlocks]: showExcludedBlocks,
      [LS_KEYS.showMapArtHash]: showMapArtHash,
      [LS_KEYS.collapseDuplicateNbtPaletteStates]: collapseDuplicateNbtPaletteStates,
      [LS_KEYS.forceXZ128]: forceXZ128,
      [LS_KEYS.forceZ129]: forceZ129,
      [LS_KEYS.applySupportFloorYs]: applySupportFloorYs,
      [LS_KEYS.belowPlatformWater]: belowPlatformWater,
      [LS_KEYS.skipEmptySuppressSteps]: skipEmptySuppressSteps,
      [LS_KEYS.minSuppressStepOffset]: minSuppressStepOffset,
      [LS_KEYS.uniformSuppressStepSpacing]: uniformSuppressStepSpacing,
      [LS_KEYS.showAlignmentReminder]: showAlignmentReminder,
      [LS_KEYS.showNooblineWarnings]: showNooblineWarnings,
      [LS_KEYS.showVsFillerWarnings]: showVsFillerWarnings,
      [LS_KEYS.showLiftSupportNotice]: showLiftSupportNotice,
      [LS_KEYS.showFlatNbtSuppressStepModes]: showFlatNbtSuppressStepModes,
      [LS_KEYS.mixedStepReachableTop]: mixedStepReachableTop,
      [LS_KEYS.maxStepColorBlockLift]: maxStepColorBlockLift,
      [LS_KEYS.markSuppressLoadSpotsInSchematic]: markSuppressLoadSpotsInSchematic,
      [LS_KEYS.suppressLoadSpotMarkerBlock]: suppressLoadSpotMarkerBlock,
      [LS_KEYS.autoScalePixelArt]: autoScalePixelArt,
      [LS_KEYS.pixelArtScaleMode]: pixelArtScaleMode,
      [LS_KEYS.autoFixInvalidDimensions]: autoFixInvalidDimensions,
      [LS_KEYS.invalidDimensionsStrategy]: invalidDimensionsStrategy,
      [LS_KEYS.autoFixInvalidColors]: autoFixInvalidColors,
      [LS_KEYS.invalidColorsPalette]: invalidColorsPalette,
      [LS_KEYS.minecraftVersion]: minecraftVersion,
    };
    try {
      for (const [key, value] of Object.entries(settings)) {
        if (savedSettings.current[key] === value) continue;
        localStorage.setItem(key, JSON.stringify(value));
        savedSettings.current[key] = value;
      }
    } catch { /* Persistence must not interrupt the current session. */ }
  });

  const showPaletteSeedToggle = buildModeUsesPaletteSeed(buildMode);
  const paletteSeedOffset = useMemo(
    () => (showPaletteSeedToggle && calcProPaletteSeed ? getPaletteSeedOffset(effectiveSelectedBlocks) : 0),
    [showPaletteSeedToggle, calcProPaletteSeed, effectiveSelectedBlocks],
  );
  const tileImageStats = useMemo(
    () => (parsedTiles.length > 0 && imageValid ? parsedTiles.map(tile => tile.imageStats) : []),
    [parsedTiles, imageValid],
  );
  const tileDerivedImageStats = useMemo(
    () => tileImageStats.map(deriveImageStats),
    [tileImageStats],
  );
  const derivedImageStats = useMemo(
    () => (tileImageStats.length > 0 ? aggregateDerivedImageStats(tileImageStats) : null),
    [tileImageStats],
  );
  const shadeCountsByColorKey = useMemo(() => collectShadeCountsByColorRefKey(tileImageStats), [tileImageStats]);
  const usedShadesByColorKey = derivedImageStats?.usedShadesByColorKey ?? EMPTY_USED_SHADES_BY_COLOR_KEY;
  const usedColorKeys = useMemo(() => new Set(usedShadesByColorKey.keys()), [usedShadesByColorKey]);
  const voidShadowSummary = useMemo(() => summarizeVoidShadows(tileImageStats), [tileImageStats]);
  const usedWaterShades = getUsedWaterShades(usedShadesByColorKey);
  const imageHasWater = usedWaterShades.size > 0;
  const paletteUsageInfo = derivedImageStats?.paletteUsageInfo ?? null;
  const [analysisResult, setAnalysisResult] = useState<TileAnalysisResult | null>(null);
  const getDisplayedGeometry = useEffectEvent((index: number) => analysisResult?.tileGeometryAnalyses[index]);
  const [isAnalyzingTiles, setIsAnalyzingTiles] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState<AnalysisProgress | null>(null);
  const [analysisPhase, setAnalysisPhase] = useState<TileAnalysisPhase>("generating");
  const [tileAnalysesState, setTileAnalysesState] = useState<TileAnalysis[]>([]);
  const [isAnalyzingMaterials, setIsAnalyzingMaterials] = useState(false);
  const [materialAnalysisProgress, setMaterialAnalysisProgress] = useState<AnalysisProgress | null>(null);
  const [isCheckingPlacements, setIsCheckingPlacements] = useState(false);
  const [pendingTransparentMaterialRefresh, setPendingTransparentMaterialRefresh] = useState(false);
  useEffect(() => {
    document.documentElement.lang = messages.locale;
  }, []);
  const selectedTileCount = selectedTileIndices.length;
  const selectedTileIndex = selectedTileCount === 1 ? selectedTileIndices[0] ?? null : null;
  const selectedTileIndexSet = useMemo(() => new Set(selectedTileIndices), [selectedTileIndices]);
  const effectiveSelectedTileIndices = useMemo(
    () => getEffectiveTileSelection(selectedTileIndices, parsedTiles.length),
    [selectedTileIndices, parsedTiles.length],
  );
  const effectiveSelectedTileCount = selectedTileCount === 0 ? tileCount : selectedTileCount;
  // Row by row, as EvMod's MapHasher lists an image's tiles.
  const mapHashGrids = useMemo(() => effectiveSelectedTileIndices.toSorted((a, b) => a - b)
    .map(index => parsedTiles[index]?.colorGrid).filter(grid => !!grid), [effectiveSelectedTileIndices, parsedTiles]);
  const analysisBusy = isParsingImage || isAnalyzingTiles;
  const previewBusy = analysisBusy || isAnalyzingMaterials;
  const colorBlockSelections = useMemo<ColorBlockSelections>(
    () => ({ selectedBlocks: effectiveSelectedBlocks, selectedBlocksCustom, customColors, minecraftVersion }),
    [effectiveSelectedBlocks, selectedBlocksCustom, customColors, minecraftVersion],
  );
  const coverEnabled = isGrowthCoverEnabled(growthCoverBlock);
  const { growthCover: growthCoverRequirement, palette: environmentalPalette } = useMemo(
    () => getEnvironmentalSettings(usedColorKeys, colorBlockSelections, coverEnabled), [usedColorKeys, colorBlockSelections, coverEnabled],
  );
  const buildSelections = useMemo(() => ({ ...colorBlockSelections, autoPickSupports }), [colorBlockSelections, autoPickSupports]);
  const selectedWaterBlock = effectiveSelectedBlocks[WATER_BASE_INDEX];
  const usesWaterForWater = normalizeBlockId(selectedWaterBlock) === "water";
  const usesIceForWater = normalizeBlockId(selectedWaterBlock) === "ice";
  const effectiveSupportFillerBlock = supportFillerBlock.trim() || DEFAULT_SUPPORT_FILLER_BLOCK;
  const effectiveShadeFillerBlock = shadeFillerBlock.trim() || DEFAULT_SHADE_FILLER_BLOCK;
  const effectiveCrubTechShadeBreakableFillerBlock =
    crubTechShadeBreakableFillerBlock.trim() || DEFAULT_CRUBTECH_SHADE_BREAKABLE_FILLER_BLOCK;
  const effectiveCrubTechShadePushableFillerBlock =
    crubTechShadePushableFillerBlock.trim() || DEFAULT_CRUBTECH_SHADE_PUSHABLE_FILLER_BLOCK;
  const effectiveSuppress2LayerLateFillerBlock =
    suppress2LayerLateFillerBlock.trim() || DEFAULT_SUPPRESS_2LAYER_LATE_FILLER_BLOCK;
  const effectiveDominateVoidFillerBlock =
    dominateVoidFillerBlock.trim() || DEFAULT_DOMINATE_VOID_SHADE_FILLER_BLOCK;
  const effectiveRecessiveVoidFillerBlock =
    recessiveVoidFillerBlock.trim() || DEFAULT_RECESSIVE_VOID_SHADE_FILLER_BLOCK;
  const supportFillerDisabled = isFillerDisabled(effectiveSupportFillerBlock);
  const normalizedImmediateWaterDrops = useMemo(
    () => normalizeUsedWaterDrops(buildWaterDropInputs(darkWaterDrop, flatWaterDrop, lightWaterDrop), usedWaterShades),
    [darkWaterDrop, flatWaterDrop, lightWaterDrop, usedWaterShades],
  );
  const normalizedDeferredWaterDrops = useMemo(
    () => normalizeUsedWaterDrops(
      buildWaterDropInputs(calcDarkWaterDrop || 0, calcFlatWaterDrop || 0, calcLightWaterDrop || 0),
      usedWaterShades,
    ),
    [calcDarkWaterDrop, calcFlatWaterDrop, calcLightWaterDrop, usedWaterShades],
  );
  const getTileWaterSetting = useCallback(
    (tileDerivedImageStats: Parameters<typeof resolveTileWaterSetting>[0], targetBuildMode: BuildMode): TileWaterSetting => {
      return resolveTileWaterSetting(
        tileDerivedImageStats, targetBuildMode, belowPlatformWater && !combines(targetBuildMode), crubTech, usesWaterForWater, normalizedDeferredWaterDrops,
      );
    },
    [crubTech, normalizedDeferredWaterDrops, belowPlatformWater, usesWaterForWater, joinSelection],
  );
  const showMixStepsToggle = useMemo(
    () =>
      isSuppressStepsBuildMode(buildMode) &&
      imageValid &&
      parsedTiles.some((tile, index) => {
        const waterSetting = getTileWaterSetting(tileDerivedImageStats[index], buildMode);
        return hasStepMixOpportunity(tile.colorGrid, {
          waterDrops: waterSetting?.kind === "below-platform" ? waterSetting.drops : undefined,
          maxColorBlockLift: maxStepColorBlockLift,
        });
      }),
    [buildMode, imageValid, parsedTiles, tileDerivedImageStats, getTileWaterSetting, maxStepColorBlockLift],
  );
  const twoLayerRequiresLateShading = useMemo(
    () => imageValid && parsedTiles.some((tile, index) => {
      const waterSetting = getTileWaterSetting(tileDerivedImageStats[index], BuildMode.Suppress2Layer);
      return requiresTwoLayerLateShading(
        tile.colorGrid,
        waterSetting?.kind === "below-platform" ? waterSetting.drops : undefined,
      );
    }),
    [imageValid, getTileWaterSetting, parsedTiles, tileDerivedImageStats],
  );
  const crubTechControlsCurrent2LayerSettings = imageValid && crubTech && isCrubTechBuildMode(buildMode);
  const crubTechControlsLatePairsGap = crubTechControlsCurrent2LayerSettings;
  const { minLayerGap, layerGap: effectiveLayerGap, maxLatePairsGap: maxSuppress2LayerLatePairsGap,
    latePairsGap: effectiveSuppress2LayerLatePairsGap, latePairY: effectiveSuppress2LayerLatePairY } =
    getTwoLayerSpacing(supportMode, layerGap, suppress2LayerLatePairsGap, crubTechControlsCurrent2LayerSettings, environmentalPalette?.minimumLayerGap);
  const { layerGap: calcEffectiveLayerGap, latePairY: calcEffectiveSuppress2LayerLatePairY } =
    getTwoLayerSpacing(supportMode, calcLayerGap, calcSuppress2LayerLatePairsGap, crubTechControlsCurrent2LayerSettings, environmentalPalette?.minimumLayerGap);
  const blockedWaterDirections = useMemo(() => getBelowPlatformWaterBlockedDirections(
    parsedTiles, belowPlatformWater && isSuppressStepsBuildMode(buildMode) ? normalizedDeferredWaterDrops : undefined,
  ), [parsedTiles, belowPlatformWater, buildMode, normalizedDeferredWaterDrops]);
  const isSuppressDirectionSelectable = useCallback(
    (direction: SuppressStepDirection, centerOut = suppressCenterOut) =>
      !blockedWaterDirections.has(direction) && canUseSuppressDirection(buildMode, direction, voidShadowSummary, imageHasWater, centerOut),
    [buildMode, suppressCenterOut, imageHasWater, voidShadowSummary, blockedWaterDirections],
  );
  const effectiveSuppressStepDirection = crubTechControlsCurrent2LayerSettings ? SuppressStepDirection.EastToWest
    : isSuppressDirectionSelectable(suppressStepDirection) ? suppressStepDirection
    : cycleSuppressStepDirection(suppressStepDirection, isSuppressDirectionSelectable);
  const supportWaterSidesFillerValid = isWaterSideSupportFillerValid(effectiveSupportFillerBlock);
  const flatAssumeSupportFloor = shouldAssumeSupportFloor(applySupportFloorYs, BuildMode.Flat, supportMode, effectiveSupportFillerBlock);
  const modeAssumeSupportFloor = crubTechControlsCurrent2LayerSettings || shouldAssumeSupportFloor(
    applySupportFloorYs, buildMode, supportMode, effectiveSupportFillerBlock);
  const sanitizeCommittedBlockEntry = useCallback((value: string) => sanitizeUserBlockEntry(value), []);
  const setCommittedSupportFillerBlock = useCallback(
    (value: string) => setSupportFillerBlock(sanitizeCommittedBlockEntry(value)),
    [sanitizeCommittedBlockEntry],
  );
  const setCommittedShadeFillerBlock = useCallback(
    (value: string) => setShadeFillerBlock(sanitizeCommittedBlockEntry(value)),
    [sanitizeCommittedBlockEntry],
  );
  const setCommittedCrubTechShadeBreakableFillerBlock = useCallback(
    (value: string) => setCrubTechShadeBreakableFillerBlock(sanitizeCommittedBlockEntry(value)),
    [sanitizeCommittedBlockEntry],
  );
  const setCommittedCrubTechShadePushableFillerBlock = useCallback(
    (value: string) => setCrubTechShadePushableFillerBlock(sanitizeCommittedBlockEntry(value)),
    [sanitizeCommittedBlockEntry],
  );
  const setCommittedSuppress2LayerLateFillerBlock = useCallback(
    (value: string) => setSuppress2LayerLateFillerBlock(sanitizeCommittedBlockEntry(value)),
    [sanitizeCommittedBlockEntry],
  );
  const setCommittedDominateVoidFillerBlock = useCallback(
    (value: string) => setDominateVoidFillerBlock(sanitizeCommittedBlockEntry(value)),
    [sanitizeCommittedBlockEntry],
  );
  const setCommittedRecessiveVoidFillerBlock = useCallback(
    (value: string) => setRecessiveVoidFillerBlock(sanitizeCommittedBlockEntry(value)),
    [sanitizeCommittedBlockEntry],
  );
  const commitSupportFillerBlock = useCallback((value: string) => {
    const nextValue = sanitizeCommittedBlockEntry(value);
    if (isFillerDisabled(nextValue)) {
      setPreferredSupportMode(SupportMode.None);
      setResolvedSupportMode(SupportMode.None);
    }
  }, [sanitizeCommittedBlockEntry]);
  const shadeFillerShadingDisabled = isShadeFillerDisabled(effectiveShadeFillerBlock);
  const crubTechShadeBreakableFillerShadingDisabled = isShadeFillerDisabled(effectiveCrubTechShadeBreakableFillerBlock);
  const crubTechShadePushableFillerShadingDisabled = isShadeFillerDisabled(effectiveCrubTechShadePushableFillerBlock);
  const lateFillerShadingDisabled = isShadeFillerDisabled(effectiveSuppress2LayerLateFillerBlock);
  const dominateVoidFillerShadingDisabled = isShadeFillerDisabled(effectiveDominateVoidFillerBlock);
  const recessiveVoidFillerShadingDisabled = isShadeFillerDisabled(effectiveRecessiveVoidFillerBlock);
  const activeTransparentBlock = derivedImageStats?.hasTransparency
    ? normalizeBlockId(effectiveSelectedBlocks[TRANSPARENCY_BASE_INDEX] ?? "")
    : "";
  const transparentBlockMapping = useMemo(
    () => ({ [TRANSPARENCY_BASE_INDEX]: activeTransparentBlock }),
    [activeTransparentBlock],
  );
  // Auto-hiding unused supports must not undo the reuse plan that made them unnecessary.
  const stepReuseSupportMode = supportMode === SupportMode.None && preferredSupportMode === SupportMode.Fragile ? preferredSupportMode : supportMode;
  const { maxHeight: mixedStepMaxHeight, palette: mixedStepPalette, unsupported: liftUnsupported } = useMemo(
    () => getMixedStepSettings(
      usedColorKeys, colorBlockSelections, stepReuseSupportMode, effectiveShadeFillerBlock, effectiveSupportFillerBlock,
      applySupportFloorYs, maxStepColorBlockLift, mixedStepReachableTop, growthCoverBlock,
    ),
    [usedColorKeys, colorBlockSelections, stepReuseSupportMode, effectiveShadeFillerBlock, effectiveSupportFillerBlock, applySupportFloorYs, maxStepColorBlockLift, mixedStepReachableTop, growthCoverBlock],
  );
  // Usually empty. Keyed by content, so palette edits that leave the list alone do not recompute geometry.
  const groundedStepColorKey = useMemo(
    () => getGroundedStepColors(usedColorKeys, colorBlockSelections, stepReuseSupportMode, effectiveSupportFillerBlock).join(),
    [usedColorKeys, colorBlockSelections, stepReuseSupportMode, effectiveSupportFillerBlock],
  );
  const groundedStepColors = useMemo(() => groundedStepColorKey ? groundedStepColorKey.split(",").map(Number) : undefined, [groundedStepColorKey]);
  useEffect(() => {
    if (!imageValid || parsedTiles.length === 0) {
      if (!isParsingImage) {
        setAnalysisResult(current => (current === null ? current : null));
        setIsAnalyzingTiles(current => (current ? false : current));
        setAnalysisProgress(current => (current === null ? current : null));
        setAnalysisPhase(current => (current === "generating" ? current : "generating"));
      }
      return;
    }
    let cancelled = false;
    const totalTiles = parsedTiles.length;
    const controller = new AbortController();
    const showTileAnalysisProgress = totalTiles > 1;

    let analysisStarted = false;
    const startAnalysis = () => {
      if (analysisStarted || cancelled) return;
      analysisStarted = true;
      setIsAnalyzingTiles(true);
      setAnalysisPhase("generating");
      setAnalysisProgress(showTileAnalysisProgress ? { completed: 0, total: totalTiles } : null);
    };

    void (async () => {
      try {
        let completedSteps = 0;
        let lastProgressUpdateAt = performance.now();
        const advanceProgress = () => {
          if (!showTileAnalysisProgress) return;
          if (cancelled) return;
          completedSteps += 1;
          const now = performance.now();
          if (!shouldUpdateMainThreadProgress(completedSteps, totalTiles, lastProgressUpdateAt, now)) return;
          lastProgressUpdateAt = now;
          setAnalysisProgress(current =>
            current?.completed === completedSteps && current.total === totalTiles
              ? current
              : { completed: completedSteps, total: totalTiles },
          );
        };

        const discover = (minHeight: boolean, preferredPass: boolean) => discoverTileModes(totalTiles, async (index, compareModes, compactCandidates) => {
          const tile = parsedTiles[index];
          const tileDerivedStats = tileDerivedImageStats[index];
          const hasWater = getUsedWaterShades(tileDerivedStats.usedShadesByColorKey).size > 0;
          const discoveryIncludesTransparentBlocks = shouldIncludeTransparentBlocks(
            transparentBlockMapping,
            tileDerivedStats.hasTransparency,
            BuildMode.StaircaseClassic,
          );
          const waterSetting = getTileWaterSetting(tileDerivedStats, BuildMode.StaircaseClassic);
          const baseGeometry = await getTileBaseGeometry(tile.cacheKey, {
            northlineOnly: hasMultipleTiles && isSuppressBuildMode(buildMode),
            compareModes,
            compactCandidates,
            // A pure incline tile gets its incline without asking, and no other tile can build one.
            selectedStaircase: compareModes && isStaircaseBuildMode(buildMode)
              && buildMode !== BuildMode.InclineUp && buildMode !== BuildMode.InclineDown ? buildMode : undefined,
            colorGrid: tile.colorGrid,
            allSameShade: tileDerivedStats.allSameShade,
            hasWater,
            hasTransparency: tileDerivedStats.hasTransparency,
            includeTransparentBlocks: discoveryIncludesTransparentBlocks,
            waterSetting,
            flatModeBehavior: tileDerivedStats.flatModeBehavior,
            layerGap: calcLayerGap,
            paletteSeed: paletteSeedOffset,
            partyMinHeight: minHeight,
            enableWaterConvenience: supportMode !== SupportMode.None,
          }, startAnalysis, controller.signal, getDisplayedGeometry(index)?.baseShapeMap);
          if (preferredPass) advanceProgress();
          return {
            tile,
            derivedImageStats: tileDerivedStats,
            hasWater,
            waterSetting,
            flatModeBehavior: tileDerivedStats.flatModeBehavior,
            ...baseGeometry,
          } satisfies TileBaseAnalysis;
        }, preferredPass && buildMode === BuildMode.StaircaseParty && !minHeight && !(hasMultipleTiles && joinTiles)
          && !environmentalPalette && !(buildAtWorldMinY && tileImageStats.some(tile => tile.voidShadowStats.flatEligible > 0)), !joinSelection);
        const { tiles: discoveredTiles, winners: staircaseWinners, partyDuplicate, disabledBy: compactDuplicate, minHeight } =
          await resolvePartyVariant(partyMinHeight, discover);

        if (cancelled) return;

        // Tiles combined into one build are flat only if the whole area is, edges included.
        let nextBaseAnalyses: TileBaseAnalysis[] = discoveredTiles;
        const joinedTiles = joinSelection ? discoveredTiles.filter(tile => joinSelection.tiles.includes(tile.tile)) : [];
        if (joinSelection && joinedTiles.every(tile => tile.isFlatShape)) {
          const flat = getJoinedFlatAnalysis(joinSelection,
            getTileWaterSetting(mergeWaterStats(joinedTiles.map(tile => tile.derivedImageStats)), BuildMode.Flat)?.kind === "top-aligned");
          nextBaseAnalyses = discoveredTiles.map(tile => !joinedTiles.includes(tile) ? tile
            : { ...tile, ...flat, isFlatShape: flat.flatModeBehavior !== FlatModeBehavior.None });
        }

        const nextFlatModeBehavior = getAggregatedFlatModeBehavior(nextBaseAnalyses);
        const nextIsFlatShape = nextBaseAnalyses.length > 0 && nextBaseAnalyses.every(tile => tile.isFlatShape);
        const nextFlatBuildAtWorldMinYEligible = getFlatBuildAtWorldMinYEligible(nextBaseAnalyses);
        const nextActiveFlatBuildAtWorldMinY = nextFlatBuildAtWorldMinYEligible && buildAtWorldMinY;
        const nextFlatRequiresVsFillers =
          nextFlatModeBehavior === FlatModeBehavior.ToggleableBuildAtWorldMinY &&
          !nextActiveFlatBuildAtWorldMinY;
        const nextShowFlatNbtSuppressStepOptions =
          nextIsFlatShape &&
          !nextFlatRequiresVsFillers &&
          flatSuppressStepsEnabled;
        const nextLockFlatBuildMode =
          nextIsFlatShape &&
          !nextFlatRequiresVsFillers &&
          !flatSuppressStepsEnabled;
        const nextStaircaseModeOptions = getStaircaseModeOptionsForState(
          imageValid,
          nextBaseAnalyses,
          tileDerivedImageStats,
          nextIsFlatShape,
          hasMultipleTiles,
          nextShowFlatNbtSuppressStepOptions,
          staircaseWinners,
        );
        const nextSuppressModeOptions = getSuppressModeOptionsForState(
          twoLayerRequiresLateShading,
          hasMultipleTiles,
          nextShowFlatNbtSuppressStepOptions,
        );
        const nextResolvedBuildMode = resolveBuildModeSelection(
          (preferredBuildMode === BuildMode.StaircaseParty ? partyDuplicate : undefined) ?? staircaseWinners?.get(preferredBuildMode) ?? preferredBuildMode,
          nextLockFlatBuildMode,
          DEFAULT_SWITCH_TO_SUPPRESS_CHECKER_IF_CONTAINS_VOID_SHADOWS,
          hasVoidShadow,
          crubTech,
          nextStaircaseModeOptions.map(option => option.value),
          nextSuppressModeOptions.map(option => option.value),
        );
        if (nextResolvedBuildMode !== buildMode) {
          startTransition(() => {
            setResolvedBuildMode(nextResolvedBuildMode);
            setIsAnalyzingTiles(false);
            setAnalysisProgress(null);
            setAnalysisPhase("generating");
          });
          return;
        }

        const nextBuildAtWorldMinYEligible = getBuildAtWorldMinYEligibleForBuildMode(nextBaseAnalyses, nextResolvedBuildMode);
        let nextActiveBuildAtWorldMinY = nextBuildAtWorldMinYEligible && buildAtWorldMinY;
        const nextUseCrubTechShadeFillers =
          crubTech &&
          isCrubTechBuildMode(nextResolvedBuildMode);
        let joined: TileAnalysisResult["joined"];
        const selected = joinTiles && selectedTileIndices.length > 0
          ? nextBaseAnalyses.filter((_, index) => selectedTileIndices.includes(index)) : nextBaseAnalyses;
        const selection = combines(nextResolvedBuildMode) && joinSelection;
        if (selection) {
          const hasTransparency = selected.some(tile => tile.derivedImageStats.hasTransparency);
          const generateJoined = () => getJoinedMapGeometry(selection, {
            environmentalPalette: selected.length === totalTiles ? environmentalPalette
              : scopeEnvironmentalPalette(environmentalPalette, key => selected.some(tile => tile.derivedImageStats.usedShadesByColorKey.has(key))),
            buildMode: nextResolvedBuildMode, paletteSeed: paletteSeedOffset, partyMinHeight: minHeight,
            hasWater: selected.some(tile => tile.hasWater), hasTransparency,
            includeTransparentBlocks: shouldIncludeTransparentBlocks(transparentBlockMapping, hasTransparency, nextResolvedBuildMode),
            waterSetting: getTileWaterSetting(mergeWaterStats(selected.map(tile => tile.derivedImageStats)), nextResolvedBuildMode),
            enableWaterConvenience: supportMode !== SupportMode.None,
            buildAtWorldMinY: nextActiveBuildAtWorldMinY, selectedStepDirection: effectiveSuppressStepDirection,
          }, () => {
            startAnalysis();
            // One pass over every tile at once, with no count to show.
            setAnalysisPhase("joining");
          }, controller.signal);
          joined = await generateJoined();
          if (cancelled) return;
          // Only the combined shape shows what the world's lowest Y does to it. Generate again if that changes the answer.
          const worldMinY = joined.shape.worldMinY ?? null;
          nextBaseAnalyses = nextBaseAnalyses.map(tile => joined!.tiles.has(tile.tile) ? { ...tile, worldMinY: tile.worldMinY ?? worldMinY } : tile);
          const active = buildAtWorldMinY && getBuildAtWorldMinYEligibleForBuildMode(nextBaseAnalyses, nextResolvedBuildMode);
          if (active !== nextActiveBuildAtWorldMinY) {
            nextActiveBuildAtWorldMinY = active;
            joined = await generateJoined();
            if (cancelled) return;
          }
        }
        const tilePalettes = environmentalPalette && nextBaseAnalyses.map(tile => hasMultipleTiles
          ? scopeEnvironmentalPalette(environmentalPalette, key => tile.derivedImageStats.usedShadesByColorKey.has(key)) : environmentalPalette);
        const canReuseBaseGeometry = !nextActiveBuildAtWorldMinY && isStaircaseBuildMode(nextResolvedBuildMode);
        const needsFinalGeometry = !canReuseBaseGeometry || tilePalettes?.some(Boolean);
        const nextTileGeometryAnalyses = new Array<TileGeometryAnalysis>(totalTiles);
        if (showTileAnalysisProgress) {
          completedSteps = 0;
          lastProgressUpdateAt = performance.now();
          setAnalysisPhase(needsFinalGeometry ? "generating" : "fillerAnalysis");
          setAnalysisProgress({ completed: 0, total: totalTiles });
        }
        if (canReuseBaseGeometry) {
          for (const [index, tile] of nextBaseAnalyses.entries()) {
            if (tilePalettes?.[index]) continue;
            const waterSetting = getTileWaterSetting(tile.derivedImageStats, nextResolvedBuildMode);
            const joinedTile = joined?.tiles.get(tile.tile);
            if (joinedTile) {
              nextTileGeometryAnalyses[index] = { ...tile, ...joinedTile };
              advanceProgress();
              continue;
            }
            const shapeMap = tile.baseShapeMap;
            const northlineShape = tile.baseNorthlineShape;
            const supportShape = nextResolvedBuildMode === BuildMode.Flat
              ? northlineShape
              : getShapeForBuildMode(shapeMap, nextResolvedBuildMode, tile.isFlatShape);
            const fillerNeedStats = supportShape ? getCachedShapeFillerNeeds(supportShape) : null;
            const northRowSingleLine = supportShape ? getCachedShapeNooblineIsSingleY(supportShape) : true;
            nextTileGeometryAnalyses[index] = {
              ...tile,
              waterSetting,
              shapeMap,
              northlineShape,
              supportShape,
              fillerNeedStats,
              northRowSingleLine,
            };
            if (showTileAnalysisProgress) {
              const completed = ++completedSteps;
              const now = performance.now();
              if (shouldUpdateMainThreadProgress(completed, totalTiles, lastProgressUpdateAt, now)) {
                lastProgressUpdateAt = now;
                setAnalysisProgress(current =>
                  current?.completed === completed && current.total === totalTiles
                    ? current
                    : { completed, total: totalTiles },
                );
                if (!cancelled && completed < totalTiles) await yieldToMainThread();
              }
            }
          }
        }
        if (needsFinalGeometry) {
          await Promise.all(nextBaseAnalyses.map(async (tile, index) => {
            if (nextTileGeometryAnalyses[index]) return;
            const includeTransparentBlocks = shouldIncludeTransparentBlocks(
              transparentBlockMapping,
              tile.derivedImageStats.hasTransparency,
              nextResolvedBuildMode,
            );
            const waterSetting = getTileWaterSetting(tile.derivedImageStats, nextResolvedBuildMode);
            const finalGeometry = joined?.tiles.get(tile.tile) ?? await getTileFinalGeometry(tile.tile.cacheKey, {
              environmentalPalette: tilePalettes?.[index],
              colorGrid: tile.tile.colorGrid,
              allSameShade: tile.derivedImageStats.allSameShade,
              hasWater: tile.hasWater,
              hasTransparency: tile.derivedImageStats.hasTransparency,
              requiresTwoLayerLateShading: twoLayerRequiresLateShading,
              includeTransparentBlocks,
              waterSetting,
              buildAtWorldMinY: nextActiveBuildAtWorldMinY,
              buildMode: nextResolvedBuildMode,
              isFlatShape: tile.isFlatShape,
              layerGap: calcEffectiveLayerGap,
              suppress2LayerLatePairY: calcEffectiveSuppress2LayerLatePairY,
              useCrubTech: nextUseCrubTechShadeFillers,
              mixSteps: isSuppressStepsBuildMode(nextResolvedBuildMode) && calcMixSteps,
              suppressCenterOut: calcSuppressCenterOut,
              mixedStepMaxHeight,
              // Scoped to the tile, so changes to colors used only elsewhere keep its cached geometry.
              mixedStepPalette: scopeMixedStepPalette(mixedStepPalette, tile.derivedImageStats.usedShadesByColorKey.keys()),
              groundedStepColors: groundedStepColors?.filter(key => tile.derivedImageStats.usedShadesByColorKey.has(key)),
              paletteSeed: paletteSeedOffset,
              partyMinHeight: minHeight,
              enableWaterConvenience: supportMode !== SupportMode.None,
              skipEmptySuppressSteps: skipEmptySuppressSteps && !calcKeepSuppressExtras,
              minSuppressStepOffset,
              uniformSuppressStepSpacing,
              keepSuppressExtras: calcKeepSuppressExtras,
              collapseStaircaseModes: !hasMultipleTiles,
              includeFlatNorthline: hasMultipleTiles && tile.flatModeBehavior !== FlatModeBehavior.None,
              selectedStepDirection: effectiveSuppressStepDirection,
            }, startAnalysis, controller.signal, getDisplayedGeometry(index)?.shapeMap);
            advanceProgress();
            nextTileGeometryAnalyses[index] = {
              ...tile,
              waterSetting,
              ...finalGeometry,
            };
          }));
        }

        if (cancelled) return;

        const nextAggregateFillerRoleCounts = new Map<FillerRole, number>();
        for (const tile of nextTileGeometryAnalyses) {
          if (!tile.fillerNeedStats) continue;
          for (const [role, count] of tile.fillerNeedStats.roleCounts) {
            nextAggregateFillerRoleCounts.set(role, (nextAggregateFillerRoleCounts.get(role) ?? 0) + count);
          }
        }

        startTransition(() => {
          setAnalysisResult({
            buildMode: nextResolvedBuildMode,
            staircaseWinners,
            compactDuplicate,
            partyMinHeight: minHeight,
            joined,
            tileGeometryAnalyses: nextTileGeometryAnalyses,
            aggregateFillerRoleCounts: nextAggregateFillerRoleCounts,
            useCrubTech: nextUseCrubTechShadeFillers,
          });
          setIsAnalyzingTiles(false);
          setAnalysisProgress(null);
          setAnalysisPhase("generating");
        });
      } catch (error) {
        if (cancelled) return;
        controller.abort();
        startTransition(() => {
          setAnalysisResult(null);
          setPaletteNotices([messages.parsing.errorNotice((error as Error)?.message || messages.parsing.conversionFailed)]);
          setImageValid(false);
          setIsAnalyzingTiles(false);
          setAnalysisProgress(null);
          setAnalysisPhase("generating");
        });
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    imageValid,
    parsedTiles,
    tileDerivedImageStats,
    transparentBlockMapping,
    preferredBuildMode,
    buildMode,
    getTileWaterSetting,
    twoLayerRequiresLateShading,
    calcLayerGap,
    calcEffectiveLayerGap,
    calcEffectiveSuppress2LayerLatePairY,
    showMixStepsToggle,
    calcMixSteps,
    calcKeepSuppressExtras,
    calcSuppressCenterOut,
    paletteSeedOffset,
    partyMinHeight,
    joinTiles,
    joinSelection,
    joinTiles ? selectedTileIndices : null,
    supportMode,
    mixedStepMaxHeight,
    mixedStepPalette,
    groundedStepColors,
    environmentalPalette,
    skipEmptySuppressSteps,
    minSuppressStepOffset,
    uniformSuppressStepSpacing,
    crubTech,
    effectiveSuppressStepDirection,
    buildAtWorldMinY,
    hasMultipleTiles,
    flatSuppressStepsEnabled,
  ]);
  const tileGeometryAnalyses = analysisResult?.tileGeometryAnalyses ?? EMPTY_TILE_GEOMETRY_ANALYSES;
  const tileBaseAnalyses = tileGeometryAnalyses;
  const aggregateFillerRoleCounts = analysisResult?.aggregateFillerRoleCounts ?? EMPTY_FILLER_ROLE_COUNTS;
  const hasVoidShadow = voidShadowSummary.hasAnyVoidShadow;
  const flatModeBehavior = useMemo(
    () => getAggregatedFlatModeBehavior(tileBaseAnalyses),
    [tileBaseAnalyses],
  );
  const isFlatShape = tileBaseAnalyses.length > 0 && tileBaseAnalyses.every(tile => tile.isFlatShape);
  const flatBuildAtWorldMinYEligible = useMemo(
    () => getFlatBuildAtWorldMinYEligible(tileBaseAnalyses),
    [tileBaseAnalyses],
  );
  const flatShowBuildAtWorldMinYToggle = imageValid && flatBuildAtWorldMinYEligible;
  const activeFlatBuildAtWorldMinY = flatShowBuildAtWorldMinYToggle && buildAtWorldMinY;
  const flatRequiresVsFillers =
    flatModeBehavior === FlatModeBehavior.ToggleableBuildAtWorldMinY &&
    !activeFlatBuildAtWorldMinY;
  const showFlatNbtSuppressStepOptions =
    isFlatShape &&
    !flatRequiresVsFillers &&
    flatSuppressStepsEnabled;
  const lockFlatBuildMode =
    isFlatShape &&
    !flatRequiresVsFillers &&
    !flatSuppressStepsEnabled;
  const effectiveBuildMode = lockFlatBuildMode ? BuildMode.Flat : buildMode;
  const crubTechControlsActive2LayerSettings = imageValid && crubTech && isCrubTechBuildMode(effectiveBuildMode);
  const effectiveSupportMode = crubTechControlsActive2LayerSettings && supportMode !== SupportMode.None
    ? SupportMode.All
    : supportMode;
  const effectiveShowTransparentRow = !crubTechControlsActive2LayerSettings && showTransparentRow;
  const effectiveForceXZ128 = crubTechControlsActive2LayerSettings || forceXZ128;
  const effectiveForceZ129 = crubTechControlsActive2LayerSettings || forceZ129;
  const effectiveApplySupportFloorYs = lockFlatBuildMode ? flatAssumeSupportFloor : modeAssumeSupportFloor;
  const supportFloorLocked = crubTechControlsActive2LayerSettings || effectiveBuildMode === BuildMode.StaircaseParty;
  const effectiveBelowPlatformWater = crubTechControlsActive2LayerSettings || (belowPlatformWater && !combines(effectiveBuildMode));
  const uiFillerAssignments = useMemo(
    () => createFillerAssignments(
      effectiveSupportFillerBlock,
      effectiveShadeFillerBlock,
      effectiveCrubTechShadeBreakableFillerBlock,
      effectiveCrubTechShadePushableFillerBlock,
      effectiveSuppress2LayerLateFillerBlock,
      effectiveDominateVoidFillerBlock,
      effectiveRecessiveVoidFillerBlock,
      effectiveSupportMode,
      crubTechControlsActive2LayerSettings,
      usesWaterForWater,
      usesIceForWater,
      growthCoverBlock,
    ),
    [
      effectiveSupportFillerBlock,
      effectiveShadeFillerBlock,
      effectiveCrubTechShadeBreakableFillerBlock,
      effectiveCrubTechShadePushableFillerBlock,
      effectiveSuppress2LayerLateFillerBlock,
      effectiveDominateVoidFillerBlock,
      effectiveRecessiveVoidFillerBlock,
      effectiveSupportMode,
      crubTechControlsActive2LayerSettings,
      usesWaterForWater,
      usesIceForWater,
      growthCoverBlock,
    ],
  );
  const usedMaterialColorAssignments = useMemo(
    () => [...usedColorKeys]
      .toSorted((a, b) => a - b)
      .map(key => {
        const block = resolveAssignedColorBlock(parseColorRefKey(key), colorBlockSelections);
        return `${key}=${autoPickSupports ? block : normalizeBlockId(block)}`;
      })
      .join("|"),
    [usedColorKeys, colorBlockSelections, autoPickSupports],
  );
  const usedMaterialFillerAssignments = useMemo(() => {
    if (aggregateFillerRoleCounts.size === 0) return "";
    const assignmentByRole = new Map(uiFillerAssignments.map(assignment => [assignment.role, assignment.block]));
    return [...aggregateFillerRoleCounts.keys()]
      .toSorted()
      .map(role => `${role}=${autoPickSupports ? assignmentByRole.get(role) ?? "" : normalizeBlockId(assignmentByRole.get(role) ?? "")}`)
      .join("|");
  }, [aggregateFillerRoleCounts, uiFillerAssignments, autoPickSupports]);
  const currentMaterialInputSignature = useMemo(
    () =>
      [
        usedMaterialColorAssignments,
        usedMaterialFillerAssignments,
        autoPickSupports ? 1 : 0,
        `support=${effectiveSupportMode !== SupportMode.None ? 1 : 0}`,
        `supportFloorY=${effectiveApplySupportFloorYs ? 1 : 0}`,
        activeKeepSuppressExtras ? 1 : 0,
        minecraftVersion,
      ].join("||"),
    [usedMaterialColorAssignments, usedMaterialFillerAssignments, autoPickSupports, effectiveSupportMode, effectiveApplySupportFloorYs, activeKeepSuppressExtras, minecraftVersion],
  );
  const currentWaterDrops = crubTechControlsActive2LayerSettings
    ? CRUBTECH_WATER_DROPS
    : normalizedImmediateWaterDrops;
  const visibleWaterLevelControls = !imageHasWater || !effectiveBelowPlatformWater
    ? []
    : WATER_DROP_INPUT_ORDER
      .filter(shade => usedWaterShades.has(shade))
      .map(shade => ({ shade, value: currentWaterDrops[shade] }));

  // Cached per shape. The banners and the analysis that fills their cache share these settings.
  const checkPlacements = useCallback((shapes: readonly GeneratedShape[]) => getPlacementWarnings(shapes,
    buildSelections, uiFillerAssignments, effectiveApplySupportFloorYs, effectiveBuildMode, crubTechControlsActive2LayerSettings),
  [buildSelections, uiFillerAssignments, effectiveApplySupportFloorYs, effectiveBuildMode, crubTechControlsActive2LayerSettings]);
  useEffect(() => {
    if (tileGeometryAnalyses.length === 0) {
      previousMaterialInputsRef.current = null;
      setTileAnalysesState(current => (current.length === 0 ? current : []));
      setIsAnalyzingMaterials(false);
      setMaterialAnalysisProgress(current => (current === null ? current : null));
      return;
    }

    let cancelled = false;
    const totalTiles = tileGeometryAnalyses.length;
    const previousMaterialInputs = previousMaterialInputsRef.current;
    const materialAnalysisOptions = {
      ...buildSelections,
      fillerAssignments: uiFillerAssignments,
      applySupportFloorYs: effectiveApplySupportFloorYs,
      keepSuppressExtras: activeKeepSuppressExtras,
    };
    const currentColorAssignmentsByKey = new Map(
      [...usedColorKeys].map(key => [key, normalizeBlockId(resolveAssignedColorBlock(parseColorRefKey(key), colorBlockSelections))] as const),
    );
    const currentFillerAssignmentsByRole = new Map(uiFillerAssignments.map(assignment => [assignment.role, normalizeBlockId(assignment.block)]));
    const changedColorKeys = previousMaterialInputs
      ? new Set(
          [...usedColorKeys].filter(key =>
            previousMaterialInputs.colorAssignmentsByKey.get(key) !== currentColorAssignmentsByKey.get(key),
          ),
        )
      : EMPTY_USED_COLOR_KEYS;
    const changedFillerRoles = previousMaterialInputs
      ? new Set(
          [...aggregateFillerRoleCounts.keys()].filter(role =>
            (previousMaterialInputs.fillerAssignmentsByRole.get(role) ?? "") !== (currentFillerAssignmentsByRole.get(role) ?? ""),
          ),
        )
      : new Set<FillerRole>();
    const canReuseMaterialStats = (
      previousTile: TileAnalysis | undefined,
      tile: TileGeometryAnalysis,
    ): previousTile is TileAnalysis => {
      if (!previousTile?.materialNeedStats || !tile.supportShape) return false;
      if (previousMaterialInputs?.autoPickSupports !== autoPickSupports || autoPickSupports && previousMaterialInputs.signature !== currentMaterialInputSignature) return false;
      if (previousTile.tile.cacheKey !== tile.tile.cacheKey || previousTile.supportShape !== tile.supportShape) return false;
      if (!previousMaterialInputs || previousMaterialInputs.applySupportFloorYs !== effectiveApplySupportFloorYs) return false;
      if (previousMaterialInputs.keepSuppressExtras !== activeKeepSuppressExtras) return false;
      if (hasAnySharedValue(tile.derivedImageStats.usedShadesByColorKey.keys(), changedColorKeys)) return false;
      if (hasAnySharedValue(tile.fillerNeedStats?.roleCounts.keys() ?? [], changedFillerRoles)) return false;
      return true;
    };
    const reusableTileAnalyses = tileGeometryAnalyses.map((tile, index) => {
      if (!tile.supportShape) {
        return {
          ...tile,
          materialNeedStats: null,
        } satisfies TileAnalysis;
      }
      const cached = getCachedShapeMaterialNeeds(tile.supportShape, `${tile.tile.cacheKey}|${currentMaterialInputSignature}`);
      if (cached) return { ...tile, materialNeedStats: cached } satisfies TileAnalysis;
      const previousTile = tileAnalysesState[index];
      if (!canReuseMaterialStats(previousTile, tile)) return null;
      return {
        ...tile,
        materialNeedStats: previousTile.materialNeedStats,
      } satisfies TileAnalysis;
    });

    if (reusableTileAnalyses.every((tile): tile is TileAnalysis => tile !== null)) {
      previousMaterialInputsRef.current = {
        autoPickSupports,
        signature: currentMaterialInputSignature,
        colorAssignmentsByKey: new Map(currentColorAssignmentsByKey),
        fillerAssignmentsByRole: new Map(currentFillerAssignmentsByRole),
        applySupportFloorYs: effectiveApplySupportFloorYs,
        keepSuppressExtras: activeKeepSuppressExtras,
      };
      setTileAnalysesState(current => (areTileAnalysesShallowEqual(current, reusableTileAnalyses) ? current : reusableTileAnalyses));
      setIsAnalyzingMaterials(false);
      setMaterialAnalysisProgress(current => (current === null ? current : null));
      return;
    }

    setIsAnalyzingMaterials(true);
    setIsCheckingPlacements(false);
    setMaterialAnalysisProgress(totalTiles > 1 ? { completed: 0, total: totalTiles } : null);
    // The banners read each shape's placement warnings from a cache, once the counts are current.
    // Checking each tile as it is counted fills it, so that no render checks every tile at once.
    // Tiles combined into one shape are also checked as that shape, in one piece.
    const combined = analysisResult?.joined?.buildMode === effectiveBuildMode ? analysisResult.joined : undefined;

    void (async () => {
      await yieldToMainThread();
      if (cancelled) return;
      let lastMainThreadProgressUpdateAt = performance.now();
      const nextTileAnalyses: TileAnalysis[] = [];

      for (const [index, tile] of tileGeometryAnalyses.entries()) {
        const reusableTileAnalysis = reusableTileAnalyses[index];
        if (reusableTileAnalysis) {
          nextTileAnalyses.push(reusableTileAnalysis);
        } else if (!tile.supportShape) {
          nextTileAnalyses.push({
            ...tile,
            materialNeedStats: null,
          });
        } else {
          const materialNeedStats = analyzeMaterialNeeds(tile.tile.colorGrid, tile.supportShape, materialAnalysisOptions);
          cacheShapeMaterialNeeds(tile.supportShape, `${tile.tile.cacheKey}|${currentMaterialInputSignature}`, materialNeedStats);
          nextTileAnalyses.push({
            ...tile,
            materialNeedStats,
          });
        }
        if (tile.supportShape) checkPlacements([tile.supportShape]);

        if (cancelled) return;
        if (totalTiles > 1) {
          const completed = index + 1;
          const now = performance.now();
          if (shouldUpdateMainThreadProgress(completed, totalTiles, lastMainThreadProgressUpdateAt, now)) {
            lastMainThreadProgressUpdateAt = now;
            setMaterialAnalysisProgress(current =>
              current?.completed === completed && current.total === totalTiles
                ? current
                : { completed, total: totalTiles },
            );
            if (completed < totalTiles) await yieldToMainThread();
          }
        }
      }

      if (combined) {
        setIsCheckingPlacements(true);
        // The first frame shows the status, and the check starts in the next.
        await yieldToMainThread();
        await yieldToMainThread();
        if (cancelled) return;
        checkPlacements([combined.shape]);
      }
      if (cancelled) return;
      previousMaterialInputsRef.current = {
        autoPickSupports,
        signature: currentMaterialInputSignature,
        colorAssignmentsByKey: new Map(currentColorAssignmentsByKey),
        fillerAssignmentsByRole: new Map(currentFillerAssignmentsByRole),
        applySupportFloorYs: effectiveApplySupportFloorYs,
        keepSuppressExtras: activeKeepSuppressExtras,
      };
      setTileAnalysesState(current => (areTileAnalysesShallowEqual(current, nextTileAnalyses) ? current : nextTileAnalyses));
      setIsAnalyzingMaterials(false);
      setMaterialAnalysisProgress(null);
    })();

    return () => {
      cancelled = true;
    };
  }, [
    tileGeometryAnalyses,
    usedMaterialColorAssignments,
    usedMaterialFillerAssignments,
    currentMaterialInputSignature,
    effectiveApplySupportFloorYs,
    effectiveSupportMode,
  ]);
  const tileAnalyses = tileAnalysesState;
  // A toggle or another build mode invalidates the old shapes and filler roles before the analysis effect starts.
  const hasCurrentTileGeometryAnalysis =
    analysisResult?.buildMode === buildMode &&
    analysisResult.useCrubTech === crubTechControlsActive2LayerSettings &&
    hasCurrentTileGeometryAnalyses(parsedTiles, tileGeometryAnalyses);
  const materialInputsMatchCurrent = previousMaterialInputsRef.current?.signature === currentMaterialInputSignature;
  const hasCurrentMaterialAnalysis =
    hasCurrentTileGeometryAnalysis &&
    hasCurrentMaterialAnalyses(tileGeometryAnalyses, tileAnalysesState) &&
    materialInputsMatchCurrent &&
    pendingIncomingTileCount === null;

  const setNormalizedWaterDrop = useCallback((shade: WaterDropShade, rawValue: number) => {
    const normalizedValue = Math.max(0, Math.trunc(rawValue) || 0);
    const nextDrops = normalizeUsedWaterDrops(
      buildWaterDropInputs(
        shade === Shade.Dark ? normalizedValue : normalizedImmediateWaterDrops[Shade.Dark],
        shade === Shade.Flat ? normalizedValue : normalizedImmediateWaterDrops[Shade.Flat],
        shade === Shade.Light ? normalizedValue : normalizedImmediateWaterDrops[Shade.Light],
      ),
      usedWaterShades,
      shade,
    );

    setLightWaterDrop(nextDrops[Shade.Light]);
    setFlatWaterDrop(nextDrops[Shade.Flat]);
    setDarkWaterDrop(nextDrops[Shade.Dark]);
  }, [normalizedImmediateWaterDrops, usedWaterShades]);

  const missingColorKeys = useMemo(() => {
    if (!imageValid || usedColorKeys.size === 0) return EMPTY_USED_COLOR_KEYS;
    return new Set(
      [...usedColorKeys].filter(key => {
        const color = parseColorRefKey(key);
        return (color.isCustom || color.id !== TRANSPARENCY_BASE_INDEX) && !hasAssignedColorBlock(color, colorBlockSelections);
      }),
    );
  }, [imageValid, usedColorKeys, colorBlockSelections]);
  const missingBlockCount = missingColorKeys.size;

  const activeSingleTileIndex = hasMultipleTiles ? selectedTileIndex : (tileAnalyses.length > 0 ? 0 : null);
  const selectedTileAnalysis = activeSingleTileIndex === null ? null : (tileAnalyses[activeSingleTileIndex] ?? null);
  const isStepRangeMode = isSuppressStepsBuildMode(effectiveBuildMode);
  const showPreviewRangeControls = selectedTileAnalysis !== null && (!hasMultipleTiles || selectedTileCount === 1);
  const showWestEastSlopeControls = showPreviewRangeControls && !isSuppressBuildMode(effectiveBuildMode);
  const isNorthSouthSuppressStepDirection =
    effectiveSuppressStepDirection === SuppressStepDirection.NorthToSouth ||
    effectiveSuppressStepDirection === SuppressStepDirection.SouthToNorth;
  const isRowRangeMode = buildModeUsesLayerGap(effectiveBuildMode) && isNorthSouthSuppressStepDirection;
  const supportShape = selectedTileAnalysis?.supportShape ?? null;
  const maxRangeIndex = getPreviewRangeMax(
    effectiveBuildMode, supportShape, suppressCenterOut, effectiveBelowPlatformWater && selectedTileAnalysis?.hasWater === true,
  );
  const supportModeVisibilityPending =
    !!imageData &&
    (
      isParsingImage ||
      (
        imageValid &&
        parsedTiles.length > 0 &&
        !hasCurrentTileGeometryAnalysis
      )
    );
  // A level image has no step to find, and every cell of every tile is searched for one.
  const hasStairSteps = useMemo(
    () => tileAnalyses.some(tile => !!tile.supportShape && hasStairStepSupport(tile.supportShape, effectiveApplySupportFloorYs)),
    [tileAnalyses, effectiveApplySupportFloorYs],
  );
  const enableStepsSupportOption = !buildModeUsesLayerGap(effectiveBuildMode) && (!imageData || supportModeVisibilityPending || hasStairSteps);
  const enableFragileSupportOption = useMemo(() => {
    if (crubTechControlsActive2LayerSettings) return false;
    const hasFragileMappedBlock = (block: string) => !!block && isFragileBlock(normalizeBlockId(block));
    if (!imageData) {
      return uiFillerAssignments.some(({ block }) => !isShadeFillerDisabled(block) && hasFragileMappedBlock(block)) ||
        Object.values(effectiveSelectedBlocks).some(hasFragileMappedBlock) ||
        customColors.some((_, customIndex) =>
          hasFragileMappedBlock(getSelectedCustomColorBlock(selectedBlocksCustom, customIndex, customColors))
        );
    }
    if (supportModeVisibilityPending || tileAnalyses.some(tile => tile.supportShape && !tile.materialNeedStats)) return true;
    const assumeFloor = effectiveBuildMode === BuildMode.Flat ? applySupportFloorYs : effectiveApplySupportFloorYs;
    return tileAnalyses.some(tile => {
      const needs = tile.materialNeedStats?.supportNeeds;
      return needs && (needs.aboveFloor > 0 || (!assumeFloor && needs.atFloor > 0));
    });
  }, [
    crubTechControlsActive2LayerSettings,
    imageData,
    supportModeVisibilityPending,
    tileAnalyses,
    colorBlockSelections,
    uiFillerAssignments,
    effectiveApplySupportFloorYs,
    applySupportFloorYs,
    effectiveBuildMode,
  ]);
  const staircaseModeOptions = useMemo(
    () => getStaircaseModeOptionsForState(
      imageValid,
      tileBaseAnalyses,
      tileDerivedImageStats,
      isFlatShape,
      hasMultipleTiles,
      showFlatNbtSuppressStepOptions,
      analysisResult?.staircaseWinners,
    ),
    [
      imageValid,
      tileBaseAnalyses,
      tileDerivedImageStats,
      isFlatShape,
      hasMultipleTiles,
      showFlatNbtSuppressStepOptions,
      analysisResult?.staircaseWinners,
    ],
  );

  const suppressModeOptions = useMemo(
    () => getSuppressModeOptionsForState(twoLayerRequiresLateShading, hasMultipleTiles, showFlatNbtSuppressStepOptions),
    [twoLayerRequiresLateShading, hasMultipleTiles, showFlatNbtSuppressStepOptions],
  );
  const buildAtWorldMinYEligible = useMemo(
    () => getBuildAtWorldMinYEligibleForBuildMode(tileBaseAnalyses, effectiveBuildMode),
    [tileBaseAnalyses, effectiveBuildMode],
  );
  const showBuildAtWorldMinYToggle = imageValid && buildAtWorldMinYEligible;
  const shadingMethodTooltip = messages.buildMode.tooltip(buildMode);
  const supportModeTooltip = messages.supportMode.tooltip(effectiveSupportMode);
  const suppressNorthSouthWarning = useMemo(
    () =>
      !!imageData &&
      imageValid &&
      !lockFlatBuildMode &&
      (isSuppressStepsBuildMode(buildMode) || buildModeUsesLayerGap(buildMode)) &&
      isNorthSouthSuppressStepDirection
        ? messages.preview.suppressNorthSouthWarning(
            buildMode,
            effectiveSuppressStepDirection,
            suppressCenterOut,
          )
        : null,
    [
      buildMode,
      imageData,
      imageValid,
      lockFlatBuildMode,
      effectiveSuppressStepDirection,
      isNorthSouthSuppressStepDirection,
      suppressCenterOut,
    ],
  );
  // State tags affect inventory only when they change an automatic support choice.
  const selectedTileMaterialNeedStats = useMemo(() => {
    if (!selectedTileAnalysis?.supportShape || !imageValid) return null;
    if (!colRangeEnabled) return selectedTileAnalysis.materialNeedStats;
    return analyzeMaterialNeeds(
      selectedTileAnalysis.tile.colorGrid,
      selectedTileAnalysis.supportShape,
      {
        ...buildSelections,
        fillerAssignments: uiFillerAssignments,
        applySupportFloorYs: effectiveApplySupportFloorYs,
        keepSuppressExtras: activeKeepSuppressExtras,
        [isStepRangeMode ? "phaseRange" : isRowRangeMode ? "zColumnRange" : "xColumnRange"]: [colStart, colEnd],
      },
    );
  }, [selectedTileAnalysis, imageValid, colRangeEnabled, currentMaterialInputSignature, isStepRangeMode, isRowRangeMode, colStart, colEnd]);
  const allTileMaterialCountsSum = useMemo(
    () => aggregateMaterialCounts(tileAnalyses.flatMap(tile => (tile.materialNeedStats ? [tile.materialNeedStats] : [])), "sum"),
    [tileAnalyses],
  );
  const selectedTileAnalyses = useMemo(
    () => effectiveSelectedTileIndices.flatMap(index => {
      const tileAnalysis = tileAnalyses[index];
      return tileAnalysis ? [tileAnalysis] : [];
    }),
    [effectiveSelectedTileIndices, tileAnalyses],
  );
  const activeOutputTileAnalyses = selectedTileIndices.length > 0 ? selectedTileAnalyses : tileAnalyses;
  // A banner is shown for the whole image, so that selecting tiles moves nothing below it, and describes the selected tiles.
  // One that concerns none of them is dimmed and keeps the wording for the whole image.
  const selectionGeometryAnalyses = useMemo(
    () => (selectedTileIndices.length > 0 ? selectedTileIndices.flatMap(index => tileGeometryAnalyses[index] ?? []) : tileGeometryAnalyses),
    [selectedTileIndices, analysisResult],
  );
  const selectionFillerRoleCounts = useMemo(() => {
    if (selectedTileIndices.length === 0) return aggregateFillerRoleCounts;
    const counts = new Map<FillerRole, number>();
    for (const tile of selectionGeometryAnalyses) {
      for (const [role, count] of tile.fillerNeedStats?.roleCounts ?? []) counts.set(role, (counts.get(role) ?? 0) + count);
    }
    return counts;
  }, [selectedTileIndices, selectionGeometryAnalyses, aggregateFillerRoleCounts]);
  // A setting-level notice, not a placement fault: these blocks stay valid on the floor.
  const liftCounts = useMemo(
    () => (!showLiftSupportNotice || !imageValid || !liftUnsupported || !mixSteps || !isSuppressStepsBuildMode(effectiveBuildMode) || isNorthSouthSuppressStepDirection ? []
      : tileAnalyses.map(({ tile }) => countUnsupportedLifts(tile.colorGrid, mixedStepPalette, liftUnsupported))),
    [showLiftSupportNotice, imageValid, liftUnsupported, mixSteps, effectiveBuildMode, isNorthSouthSuppressStepDirection, tileAnalyses, mixedStepPalette],
  );
  const liftSupportWarning = useMemo(() => {
    const total = liftCounts.reduce((sum, count) => sum + count, 0);
    if (!total || !liftUnsupported) return null;
    const selected = effectiveSelectedTileIndices.reduce((sum, index) => sum + (liftCounts[index] ?? 0), 0);
    return { ...messages.preview.liftSupportWarning(normalizeBlockId(effectiveSupportFillerBlock), selected || total, liftUnsupported.blocks),
      invalid: false, inactive: !selected };
  }, [liftCounts, liftUnsupported, effectiveSelectedTileIndices, effectiveSupportFillerBlock]);
  const selectionMaterialCountsSum = useMemo(
    () => aggregateMaterialCounts(selectedTileAnalyses.flatMap(tile => (tile.materialNeedStats ? [tile.materialNeedStats] : [])), "sum"),
    [selectedTileAnalyses],
  );
  const selectionMaterialCountsMax = useMemo(
    () => aggregateMaterialCounts(selectedTileAnalyses.flatMap(tile => (tile.materialNeedStats ? [tile.materialNeedStats] : [])), "max"),
    [selectedTileAnalyses],
  );
  // Tiles built as one schematic are one split. The selection tells so at once, before its combined geometry is ready.
  const combinesSelection = combines(effectiveBuildMode);
  // The largest need of any one split is the total unless two splits need the same thing, so only then is there a choice.
  const maxPerSplitDiffers = (
    Object.entries(selectionMaterialCountsSum.blockCounts).some(([block, count]) => selectionMaterialCountsMax.blockCounts[block] !== count)
    || Object.entries(selectionMaterialCountsSum.colorCounts).some(([color, count]) => selectionMaterialCountsMax.colorCounts[color] !== count)
    || [...selectionMaterialCountsSum.fillerRoleCounts].some(([role, count]) => selectionMaterialCountsMax.fillerRoleCounts.get(role) !== count));
  const getSupportModeRoleCount = useCallback(
    (...roles: FillerRole[]) =>
      roles.reduce((sum, role) => sum + (aggregateFillerRoleCounts.get(role) ?? 0), 0),
    [aggregateFillerRoleCounts],
  );
  const allSupportRoles = useMemo(
    () => getSupportModeFillerRoles(
      SupportMode.All,
      usesWaterForWater,
      usesIceForWater,
      false,
    ),
    [usesWaterForWater, usesIceForWater],
  );
  const waterSupportRoles = useMemo(
    () => getSupportModeFillerRoles(SupportMode.Water, usesWaterForWater, usesIceForWater, false),
    [usesWaterForWater, usesIceForWater],
  );
  const activeSupportRoles = useMemo(
    () => getSupportModeFillerRoles(
      effectiveSupportMode,
      usesWaterForWater,
      usesIceForWater,
      crubTechControlsActive2LayerSettings,
    ),
    [effectiveSupportMode, usesWaterForWater, usesIceForWater, crubTechControlsActive2LayerSettings],
  );
  const enableAllSupportOption = crubTechControlsActive2LayerSettings || (
    !imageData || supportModeVisibilityPending || getSupportModeRoleCount(...allSupportRoles) > 0
  );
  const enableWaterSupportOption = !crubTechControlsActive2LayerSettings && (
    !imageData || supportModeVisibilityPending || getSupportModeRoleCount(...waterSupportRoles) > 0
  );
  const showSupportModeSelector = !imageData || supportModeVisibilityPending || (
    enableAllSupportOption ||
    enableStepsSupportOption ||
    enableWaterSupportOption ||
    enableFragileSupportOption
  );
  const materialCountsView = useMemo(
    () => {
      if (selectedTileAnalysis && selectedTileMaterialNeedStats) return selectedTileMaterialNeedStats;
      return showMaxPerSplit && !combinesSelection ? selectionMaterialCountsMax : selectionMaterialCountsSum;
    },
    [
      selectedTileAnalysis,
      selectedTileMaterialNeedStats,
      showMaxPerSplit,
      combinesSelection,
      selectionMaterialCountsMax,
      selectionMaterialCountsSum,
    ],
  );
  // Smooth small-image refreshes only; larger jobs should clear stale requirements.
  // Use padded dimensions so switching Crop/Pad does not change this policy mid-update.
  const holdResolvedMaterialUi =
    pendingIncomingTileCount === null &&
    !!imageData &&
    getExpectedTileShape(imageData, "pad").tileCount <= 4 &&
    imageValid &&
    (pendingTransparentMaterialRefresh || analysisBusy || !hasCurrentMaterialAnalysis);
  const materialCountsDisplayView = useHeldValueWhilePending(
    hasCurrentMaterialAnalysis ? materialCountsView : EMPTY_MATERIAL_COUNTS,
    holdResolvedMaterialUi,
  );
  const allTileMaterialCountsDisplaySum = useHeldValueWhilePending(
    hasCurrentMaterialAnalysis ? allTileMaterialCountsSum : EMPTY_MATERIAL_COUNTS,
    holdResolvedMaterialUi,
  );
  const selectionMaterialCountsDisplaySum = useHeldValueWhilePending(
    hasCurrentMaterialAnalysis ? selectionMaterialCountsSum : EMPTY_MATERIAL_COUNTS,
    holdResolvedMaterialUi,
  );
  // The answer is kept while the same image is recounted.
  // Counts of another image say nothing about this one, so there the option waits for its own.
  const countedTilesRef = useRef(parsedTiles);
  useEffect(() => {
    if (hasCurrentMaterialAnalysis) countedTilesRef.current = parsedTiles;
  }, [hasCurrentMaterialAnalysis, parsedTiles]);
  const maxPerSplitDiffersForImage = useHeldValueWhilePending(
    hasCurrentMaterialAnalysis && maxPerSplitDiffers,
    (holdResolvedMaterialUi || isParsingImage) && countedTilesRef.current === parsedTiles,
  );
  const showMaxPerSplitOption = hasMultipleTiles && selectedTileCount !== 1 && !combinesSelection && maxPerSplitDiffersForImage;
  const formatRequiredCount = useCallback((count: number) => (showStacks ? formatStacks(count) : count), [showStacks]);

  useEffect(() => {
    const clampedStart = Math.max(0, Math.min(colStart, maxRangeIndex));
    const clampedEnd = Math.max(clampedStart, Math.min(colEnd, maxRangeIndex));
    if (clampedStart !== colStart) setColStart(clampedStart);
    if (clampedEnd !== colEnd) setColEnd(clampedEnd);
  }, [colStart, colEnd, maxRangeIndex]);

  useEffect(() => {
    const nextSelected = normalizeTileSelection(selectedTileIndices, tileCount);
    const selectionChanged =
      nextSelected.length !== selectedTileIndices.length ||
      nextSelected.some((index, position) => index !== selectedTileIndices[position]);
    if (selectionChanged) setSelectedTileIndices(nextSelected);
    if (tileSelectionAnchorIndex !== null && tileSelectionAnchorIndex >= tileCount) {
      setTileSelectionAnchorIndex(nextSelected.at(-1) ?? null);
    }
  }, [selectedTileIndices, tileSelectionAnchorIndex, tileCount]);

  useEffect(() => {
    if (!hasMultipleTiles || selectedTileCount === 1 || !colRangeEnabled) return;
    setColRangeEnabled(false);
  }, [hasMultipleTiles, selectedTileCount, colRangeEnabled]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const encodedPreset = params.get("preset");
    const encodedImage = params.get("image");
    let cancelled = false;

    void (async () => {
      const decodedPreset = encodedPreset ? await decodeFullPreset(encodedPreset) : null;
      const decodedColorGrid = encodedImage ? await decodeColorGrid(encodedImage) : null;
      if (cancelled) return;

      if (encodedPreset !== null || encodedImage !== null) {
        const url = new URL(window.location.href);
        url.searchParams.delete("preset");
        url.searchParams.delete("image");
        window.history.replaceState(window.history.state, "", url);
      }
      if (encodedPreset !== null && !decodedPreset) {
        alert(messages.presets.invalidUrlAlert);
        return;
      }

      if (decodedPreset) {
        const imported: BlockPreset = {
          ...decodedPreset.blockPreset,
          customColors: decodedPreset.customColors ? cloneCustomColors(decodedPreset.customColors) : undefined,
          selectedBlocksCustom: decodedPreset.selectedBlocksCustom,
        };
        const builtin = getBuiltinPreset(imported.name);
        // A built-in preset that arrives changed is an edit of it, and no edit is kept under a built-in's name.
        const editsBuiltin = !!builtin && !(!imported.customColors?.length
          && arePresetBlocksEqual(builtin.selectedBlocks, imported.selectedBlocks)
          && areBlockFallbacksEqual(builtin.blockFallbacks, imported.blockFallbacks));
        if (editsBuiltin) imported.name = UNSAVED_PRESET_NAME;
        // What the import is unsaved against: the built-in it edits, or the stored preset it would replace.
        // An unchanged built-in or a new preset is saved as it arrives.
        const saved = editsBuiltin ? builtin : builtin ? null : presets.find(p => p.name === imported.name);
        if (saved) {
          markSavedNextRef.current = false;
          setSavedPresetSnapshot({
            selectedBlocks: { ...saved.selectedBlocks },
            blockFallbacks: normalizeBlockFallbacks(saved.blockFallbacks, saved.selectedBlocks),
            customColors: cloneCustomColors(saved.customColors ?? []),
            selectedBlocksCustom: normalizeCustomSelectedBlocks(saved.customColors ?? [], saved.selectedBlocksCustom),
          });
        } else {
          markSavedDeferred();
          if (!builtin) setSavedPresetNames(names => new Set(names).add(imported.name));
        }
        setPresets(prev => {
          const exists = prev.findIndex(p => p.name === imported.name);
          if (exists >= 0) {
            const n = [...prev];
            n[exists] = imported;
            setActiveIdx(exists);
            return n;
          }
          setActiveIdx(prev.length);
          return [...prev, imported];
        });
        if (decodedPreset.supportFiller !== undefined) setSupportFillerBlock(decodedPreset.supportFiller);
        if (decodedPreset.growthCover !== undefined) setGrowthCoverBlock(decodedPreset.growthCover);
        if (decodedPreset.shadeFiller !== undefined) setShadeFillerBlock(decodedPreset.shadeFiller);
        if (decodedPreset.crubTechShadeBreakableFillerBlock !== undefined) {
          setCrubTechShadeBreakableFillerBlock(decodedPreset.crubTechShadeBreakableFillerBlock);
        }
        if (decodedPreset.crubTechShadePushableFillerBlock !== undefined) {
          setCrubTechShadePushableFillerBlock(decodedPreset.crubTechShadePushableFillerBlock);
        }
        if (decodedPreset.supportMode !== undefined) setSupportMode(decodedPreset.supportMode);
        if (decodedPreset.buildMode) {
          setSharedBuildMode(decodedPreset.buildMode);
          setBuildMode(decodedPreset.buildMode);
        }
        setCustomColors(decodedPreset.customColors ?? []);
        setSelectedBlocksCustom(decodedPreset.selectedBlocksCustom ?? {});
        if (decodedPreset.suppress2LayerLateFillerBlock !== undefined) {
          setSuppress2LayerLateFillerBlock(decodedPreset.suppress2LayerLateFillerBlock);
        }
        if (decodedPreset.suppress2LayerLatePairsGap !== undefined) {
          setSuppress2LayerLatePairsGap(decodedPreset.suppress2LayerLatePairsGap);
        }
        if (decodedPreset.proPaletteSeed !== undefined) setProPaletteSeed(decodedPreset.proPaletteSeed);
        if (decodedPreset.mixSteps !== undefined) setMixSteps(decodedPreset.mixSteps);
        if (decodedPreset.keepSuppressExtras !== undefined) setKeepSuppressExtras(decodedPreset.keepSuppressExtras);
        if (decodedPreset.suppressCenterOut !== undefined) setSuppressCenterOut(decodedPreset.suppressCenterOut);
        if (decodedPreset.buildAtWorldMinY !== undefined) setBuildAtWorldMinY(decodedPreset.buildAtWorldMinY);
        if (decodedPreset.crubTech !== undefined) setCrubTech(decodedPreset.crubTech);
        if (decodedPreset.suppressStepDirection !== undefined && isSuppressStepDirection(decodedPreset.suppressStepDirection)) {
          setSuppressDirection(decodedPreset.suppressStepDirection);
        }
        if (decodedPreset.dominateVoidFillerBlock !== undefined) setDominateVoidFillerBlock(decodedPreset.dominateVoidFillerBlock);
        if (decodedPreset.recessiveVoidFillerBlock !== undefined) setRecessiveVoidFillerBlock(decodedPreset.recessiveVoidFillerBlock);
        if (decodedPreset.layerGap !== undefined) setLayerGap(decodedPreset.layerGap);
        if (decodedPreset.vsFillerLoadSpotDirection !== undefined) setVsFillerLoadSpotDirection(decodedPreset.vsFillerLoadSpotDirection);
        if (decodedPreset.lightWaterDrop !== undefined) setLightWaterDrop(decodedPreset.lightWaterDrop);
        if (decodedPreset.flatWaterDrop !== undefined) setFlatWaterDrop(decodedPreset.flatWaterDrop);
        if (decodedPreset.darkWaterDrop !== undefined) setDarkWaterDrop(decodedPreset.darkWaterDrop);
        if (decodedPreset.minecraftVersion !== undefined) setMinecraftVersion(decodedPreset.minecraftVersion);
        if (decodedPreset.westEastSlopeEnabled !== undefined) setWestEastSlopeEnabled(decodedPreset.westEastSlopeEnabled);
        if (decodedPreset.westEastSlopeRun !== undefined) setWestEastSlopeRun(decodedPreset.westEastSlopeRun);
        if (decodedPreset.westEastSlopeRise !== undefined) setWestEastSlopeRise(decodedPreset.westEastSlopeRise);
        if (decodedPreset.partyMinHeight !== undefined) setPartyMinHeight(decodedPreset.partyMinHeight);
        if (decodedPreset.joinTiles !== undefined) setJoinTiles(decodedPreset.joinTiles);
      }

      if (decodedColorGrid) {
        setDecodedColorGrid(decodedColorGrid);
        setAutoPickSupports(false);
        setSourceImageData(createImageDataFromColorGrid(decodedColorGrid, decodedPreset?.customColors ?? []));
        setImageName(messages.upload.sharedImageName);
        setImageValid(true);
        setPaletteNotices([]);
        setSelectedTileIndices([]);
        setTileSelectionAnchorIndex(null);
        setColRangeEnabled(false);
        setShowUnusedColors(false);
        if (sortKey === "default") {
          setSortKey("required");
          setSortDir("desc");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!imageData || !hasCurrentMaterialAnalysis || previewBusy || crubTechControlsActive2LayerSettings) return;
    const selectable =
      preferredSupportMode === SupportMode.None ||
      (preferredSupportMode === SupportMode.All && enableAllSupportOption) ||
      (preferredSupportMode === SupportMode.Fragile && enableFragileSupportOption) ||
      (preferredSupportMode === SupportMode.Steps && enableStepsSupportOption) ||
      (preferredSupportMode === SupportMode.Water && enableWaterSupportOption);
    setResolvedSupportMode(selectable ? preferredSupportMode : SupportMode.None);
  }, [
    imageData,
    previewBusy,
    hasCurrentMaterialAnalysis,
    crubTechControlsActive2LayerSettings,
    enableAllSupportOption,
    enableStepsSupportOption,
    enableFragileSupportOption,
    enableWaterSupportOption,
    preferredSupportMode,
  ]);

  const customBlocksByBase = useMemo(() => buildCustomBlocksByBase(customColors), [customColors]);

  const applyPresetAndCustomColorUpdate = useCallback((
    nextBlocks: Record<number, string>,
    nextCustomColors: readonly ColorRgb[],
    nextCustomSelectedBlocks: Record<number, string>,
    nextFallbacks = preset.blockFallbacks,
  ) => {
    const blockFallbacks = normalizeBlockFallbacks(nextFallbacks, nextBlocks);
    const normalizedCustomColors = cloneCustomColors(nextCustomColors);
    const normalizedCustomSelectedBlocks = normalizeCustomSelectedBlocks(normalizedCustomColors, nextCustomSelectedBlocks);
    if (
      arePresetBlocksEqual(nextBlocks, preset.selectedBlocks) &&
      areBlockFallbacksEqual(blockFallbacks, preset.blockFallbacks) &&
      areCustomColorsEqual(normalizedCustomColors, customColors) &&
      areCustomSelectedBlocksEqual(normalizedCustomSelectedBlocks, selectedBlocksCustom, normalizedCustomColors)
    ) return;

    const isBuiltin = activeIdx < BUILTIN_PRESET_NAMES.length;
    const matchingBuiltinName = blockFallbacks ? null : findMatchingBuiltinPresetName(nextBlocks);

    if (isBuiltin) {
      setSavedPresetSnapshot(capturePresetSnapshot());
      setPresets(prev => [
        ...prev,
        {
          name: UNSAVED_PRESET_NAME,
          selectedBlocks: nextBlocks,
          blockFallbacks,
          customColors: normalizedCustomColors.length > 0 ? normalizedCustomColors : undefined,
          selectedBlocksCustom: normalizedCustomColors.length > 0 ? normalizedCustomSelectedBlocks : undefined,
        },
      ]);
      setCustomColors(normalizedCustomColors);
      setSelectedBlocksCustom(normalizedCustomSelectedBlocks);
      setActiveIdx(presets.length);
      return;
    }

    setCustomColors(normalizedCustomColors);
    setSelectedBlocksCustom(normalizedCustomSelectedBlocks);

    if (matchingBuiltinName && normalizedCustomColors.length === 0) {
      const matchingBuiltinIdx = BUILTIN_PRESET_NAMES.findIndex(name => name === matchingBuiltinName);
      setPresets(prev => prev.filter((_, idx) => idx !== activeIdx));
      setActiveIdx(matchingBuiltinIdx);
      markSavedDeferred();
      return;
    }

    setPresets(prev => {
      const next = [...prev];
      next[activeIdx] = {
        ...next[activeIdx],
        selectedBlocks: nextBlocks,
        blockFallbacks,
        customColors: normalizedCustomColors.length > 0 ? normalizedCustomColors : undefined,
        selectedBlocksCustom: normalizedCustomColors.length > 0 ? normalizedCustomSelectedBlocks : undefined,
      };
      return next;
    });
  }, [
    activeIdx,
    capturePresetSnapshot,
    customColors,
    selectedBlocksCustom,
    markSavedDeferred,
    preset.selectedBlocks,
    preset.blockFallbacks,
    presets.length,
  ]);

  const applyCustomColorUpdate = useCallback((
    updater: (current: { customColors: readonly ColorRgb[]; selectedBlocksCustom: Record<number, string> }) => {
      customColors: readonly ColorRgb[];
      selectedBlocksCustom: Record<number, string>;
    },
  ) => {
    const nextState = updater({
      customColors,
      selectedBlocksCustom,
    });
    applyPresetAndCustomColorUpdate({ ...preset.selectedBlocks }, nextState.customColors, nextState.selectedBlocksCustom);
  }, [applyPresetAndCustomColorUpdate, customColors, selectedBlocksCustom, preset.selectedBlocks]);

  useEffect(() => {
    if (!pendingTransparentMaterialRefresh) return;
    if (!imageData || (imageValid && hasCurrentMaterialAnalysis && !previewBusy)) {
      setPendingTransparentMaterialRefresh(false);
    }
  }, [pendingTransparentMaterialRefresh, imageData, imageValid, hasCurrentMaterialAnalysis, previewBusy]);

  const updateBlock = useStableHandler((baseIndex: number, block: string, choice?: "replace" | "fallback") => {
    const nextBlock = sanitizeUserBlockEntry(block);
    if (!choice && nextBlock === effectiveSelectedBlocks[baseIndex] && (nextBlock || !preset.selectedBlocks[baseIndex])) return;
    const next = updatePresetBlockSelection(preset, baseIndex, nextBlock, minecraftVersion, choice);
    if (!next) {
      setPendingBlockSelection({ id: baseIndex, block: nextBlock, preset, version: minecraftVersion });
      return;
    }
    if (baseIndex === TRANSPARENCY_BASE_INDEX && nextBlock !== effectiveSelectedBlocks[baseIndex]) setPendingTransparentMaterialRefresh(true);
    applyPresetAndCustomColorUpdate(
      next.selectedBlocks, customColors, selectedBlocksCustom, next.blockFallbacks ?? {},
    );
  });

  const changeMinecraftVersion = (version: MinecraftVersion) => {
    if (version === minecraftVersion) return;
    setMinecraftVersion(version);
    setPendingBlockSelection(null);
  };

  const selectPreset = (idx: number) => {
    preCrubTechPresetRef.current = null;
    setPendingBlockSelection(null);
    const builtin = getBuiltinPreset(presets[idx].name);
    const nextIdx = currentPresetIsUnsavedAuto && idx > activeIdx ? idx - 1 : idx;
    setPresets(prev => {
      let next = [...prev];
      if (idx !== activeIdx && presetDirty && savedPresetNames.has(preset.name) && savedPresetSnapshot) {
        next[activeIdx] = { ...next[activeIdx], ...savedPresetSnapshot };
      }
      if (builtin) next[idx] = builtin;
      if (currentPresetIsUnsavedAuto && idx !== activeIdx) {
        next = next.filter((_, i) => i !== activeIdx);
      }
      return next;
    });
    setCustomColors(cloneCustomColors((builtin ?? presets[idx]).customColors ?? []));
    setSelectedBlocksCustom(normalizeCustomSelectedBlocks(
      (builtin ?? presets[idx]).customColors ?? [],
      (builtin ?? presets[idx]).selectedBlocksCustom,
    ));
    setActiveIdx(nextIdx);
    markSavedDeferred();
  };

  const setCrubTechWithPreset = (enabled: boolean) => {
    setCrubTech(enabled);
    if (enabled) {
      const crubTechPresetIdx = presets.findIndex(p => p.name === CRUBTECH_PRESET_NAME);
      if (crubTechPresetIdx >= 0 && crubTechPresetIdx !== activeIdx) {
        const previous = { preset: { ...preset, ...capturePresetSnapshot() }, savedSnapshot: savedPresetSnapshot };
        selectPreset(crubTechPresetIdx);
        preCrubTechPresetRef.current = previous;
      }
      return;
    }
    const previous = preCrubTechPresetRef.current;
    preCrubTechPresetRef.current = null;
    // Restore only the automatic switch, not a palette chosen or edited afterward.
    if (!previous || preset.name !== CRUBTECH_PRESET_NAME) return;
    setPendingBlockSelection(null);
    const previousIdx = presets.findIndex(p => p.name === previous.preset.name);
    setPresets(current => previousIdx < 0
      ? [...current, previous.preset]
      : current.map((p, idx) => idx === previousIdx ? previous.preset : p));
    setActiveIdx(previousIdx < 0 ? presets.length : previousIdx);
    setCustomColors(previous.preset.customColors ?? []);
    setSelectedBlocksCustom(previous.preset.selectedBlocksCustom ?? {});
    setSavedPresetSnapshot(previous.savedSnapshot);
    markSavedNextRef.current = previous.savedSnapshot === null;
  };

  const createPreset = () => {
    const name = prompt(messages.presets.namePrompt)?.trim();
    if (!name || name === UNSAVED_PRESET_NAME) return;
    // If a preset with this name already exists, switch to it
    const existingIdx = presets.findIndex(p => p.name === name);
    if (existingIdx !== -1) {
      selectPreset(existingIdx);
      return;
    }
    if (currentPresetIsUnsavedAuto) {
      setPresets(prev => {
        const next = [...prev];
        next[activeIdx] = {
          name,
          ...capturePresetSnapshot(),
        };
        return next;
      });
      setActiveIdx(activeIdx);
    } else {
      setPresets(prev => {
        const next = [...prev];
        if (presetDirty && savedPresetNames.has(preset.name) && savedPresetSnapshot) {
          next[activeIdx] = { ...next[activeIdx], ...savedPresetSnapshot };
        }
        return [...next, {
          name,
          ...capturePresetSnapshot(),
        }];
      });
      setActiveIdx(presets.length);
    }
    setSavedPresetNames(names => new Set(names).add(name));
    markSavedDeferred();
  };

  const deletePreset = () => {
    if (activeIdx < BUILTIN_PRESET_NAMES.length) return;
    setSavedPresetNames(names => new Set([...names].filter(name => name !== preset.name)));
    setPresets(prev => prev.filter((_, i) => i !== activeIdx));
    setCustomColors([]);
    setSelectedBlocksCustom({});
    setActiveIdx(0);
    markSavedDeferred();
  };

  const copyUrlToClipboard = useCallback(async (url: string, copiedAlert: string) => {
    await navigator.clipboard.writeText(url);
    alert(copiedAlert);
  }, []);

  // Every link carries the preset and settings, so that it builds the same schematic for whoever opens it.
  const buildShareUrl = useCallback(async (includeImage: boolean) => {
    const params = new URLSearchParams();
    params.set(
      "preset",
      await encodeFullPreset({
        blockPreset: preset,
        supportFiller: supportFillerBlock,
        growthCover: growthCoverBlock,
        shadeFiller: shadeFillerBlock,
        supportMode,
        buildMode: effectiveBuildMode,
        customColors,
        selectedBlocksCustom,
        suppress2LayerLateFillerBlock,
        suppress2LayerLatePairsGap,
        proPaletteSeed,
        mixSteps,
        keepSuppressExtras,
        buildAtWorldMinY,
        crubTech,
        suppressStepDirection,
        suppressCenterOut,
        crubTechShadeBreakableFillerBlock,
        crubTechShadePushableFillerBlock,
        dominateVoidFillerBlock,
        recessiveVoidFillerBlock,
        layerGap,
        vsFillerLoadSpotDirection,
        lightWaterDrop,
        flatWaterDrop,
        darkWaterDrop,
        minecraftVersion,
        westEastSlopeEnabled,
        westEastSlopeRun,
        westEastSlopeRise,
        partyMinHeight,
        joinTiles,
      }),
    );
    if (includeImage && imageColorGrid && imageValid) {
      params.set("image", await encodeColorGrid(imageColorGrid));
    }
    return `${location.origin}${location.pathname}?${params}`;
  }, [
    preset,
    supportFillerBlock,
    growthCoverBlock,
    shadeFillerBlock,
    supportMode,
    effectiveBuildMode,
    customColors,
    selectedBlocksCustom,
    suppress2LayerLateFillerBlock,
    suppress2LayerLatePairsGap,
    proPaletteSeed,
    mixSteps,
    keepSuppressExtras,
    buildAtWorldMinY,
    crubTech,
    suppressStepDirection,
    suppressCenterOut,
    crubTechShadeBreakableFillerBlock,
    crubTechShadePushableFillerBlock,
    dominateVoidFillerBlock,
    recessiveVoidFillerBlock,
    layerGap,
    vsFillerLoadSpotDirection,
    lightWaterDrop,
    flatWaterDrop,
    darkWaterDrop,
    minecraftVersion,
    westEastSlopeEnabled,
    westEastSlopeRun,
    westEastSlopeRise,
    partyMinHeight,
    joinTiles,
    imageColorGrid,
    imageValid,
  ]);

  const copyImageShareUrl = useCallback(async () => {
    const url = await buildShareUrl(true);
    await copyUrlToClipboard(url, messages.upload.copiedImageUrlAlert);
  }, [buildShareUrl, copyUrlToClipboard]);

  const sharePreset = useCallback(async () => {
    if (presetDirty) {
      // The unsaved preset is only kept once it has a name.
      if (currentPresetIsUnsavedAuto) createPreset();
      else markSavedImmediate();
      return;
    }
    const url = await buildShareUrl(false);
    await copyUrlToClipboard(url, messages.presets.copiedUrlAlert);
  }, [presetDirty, currentPresetIsUnsavedAuto, createPreset, markSavedImmediate, buildShareUrl, copyUrlToClipboard]);

  const clearImage = () => {
    setAutoPickSupports(false);
    setAcceptedUpload(null);
    setInvalidColorsPaletteOverride(null);
    fileLoadRequestIdRef.current += 1;
    setHasPendingIncomingImage(false);
    setDecodedColorGrid(null);
    setParsedImageSetState(null);
    setSourceImageData(null);
    setImageName("");
    setImageValid(false);
    setIsParsingImage(false);
    setParseProgress(null);
    setImageLossyFormatLabel(null);
    setPaletteNotices([]);
    setSelectedTileIndices([]);
    setTileSelectionAnchorIndex(null);
    setColRangeEnabled(false);
    setShowUnusedColors(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const isLikelyLossyImageFile = useCallback((file: File) => {
    const type = file.type.toLowerCase();
    const name = file.name.toLowerCase();
    return (
      type === "image/jpeg" ||
      type === "image/jpg" ||
      type === "image/avif" ||
      type === "image/heic" ||
      type === "image/heif" ||
      name.endsWith(".jpg") ||
      name.endsWith(".jpeg") ||
      name.endsWith(".avif") ||
      name.endsWith(".heic") ||
      name.endsWith(".heif")
    );
  }, []);

  const getLossyImageFormatLabel = useCallback((file: File) => {
    const type = file.type.toLowerCase();
    const name = file.name.toLowerCase();
    if (type === "image/jpeg" || type === "image/jpg" || name.endsWith(".jpg") || name.endsWith(".jpeg")) return "JPG";
    if (type === "image/avif" || name.endsWith(".avif")) return "AVIF";
    if (type === "image/heic" || name.endsWith(".heic")) return "HEIC";
    if (type === "image/heif" || name.endsWith(".heif")) return "HEIF";
    return "lossy";
  }, []);

  useEffect(() => {
    if (!imageData) {
      setHasPendingIncomingImage(false);
      setParseProgress(null);
      if (!decodedColorGrid) setParsedImageSetState(null);
      return;
    }
    if (decodedColorGrid) {
      setHasPendingIncomingImage(false);
      setIsParsingImage(false);
      setParseProgress(null);
      return;
    }

    let cancelled = false;
    // In one update with the parsed image, so that the old image is never shown as current in between.
    const finishParsing = () => {
      setHasPendingIncomingImage(false);
      setIsParsingImage(false);
      setParseProgress(null);
      if (!clearSelectionWithImageRef.current) return;
      clearSelectionWithImageRef.current = false;
      setSelectedTileIndices([]);
      setTileSelectionAnchorIndex(null);
      setColRangeEnabled(false);
    };
    const expectedTileCount = getExpectedTileShape(imageData, effectiveInvalidDimensionsMode).tileCount;
    const controller = new AbortController();
    const singleTileImage = expectedTileCount === 1;
    setIsParsingImage(true);
    setParseProgress(!singleTileImage && expectedTileCount > 0 ? { completed: 0, total: expectedTileCount } : null);

    void (async () => {
      try {
        await yieldToMainThread();
        let lastParseProgressUpdateAt = performance.now();
        if (cancelled) return;
        const analysis = singleTileImage
          ? convertImageToColorGridSet(imageData, customColors, effectiveInvalidColorsPalette !== null, effectiveInvalidDimensionsMode, allowedColors)
          : await (async () => {
              return convertImageToColorGridSetAsync(
                imageData,
                customColors,
                effectiveInvalidColorsPalette !== null,
                effectiveInvalidDimensionsMode,
                (completed, total) => {
                  if (cancelled) return;
                  const now = performance.now();
                  if (!shouldUpdateMainThreadProgress(completed, total, lastParseProgressUpdateAt, now)) return;
                  lastParseProgressUpdateAt = now;
                  setParseProgress(current => ({ completed, total: current?.total ?? total }));
                },
                allowedColors,
                controller.signal,
              );
            })();
        if (cancelled) return;
        const paletteNotices = [
          ...(sourceImageData && imageData !== sourceImageData
            ? [messages.parsing.scaledImageNotice(sourceImageData.width, sourceImageData.height, imageData.width)] : []),
          ...analysis.paletteNotices,
        ];
        if (imageLossyFormatLabel && analysis.paletteNotices.some(notice => notice.kind === PaletteNoticeKind.ConvertedPaletteColors && !notice.allInputColorsValid)) {
          paletteNotices.push(messages.parsing.lossyFormatHintNotice(imageLossyFormatLabel));
        }
        startTransition(() => {
          finishParsing();
          setParsedImageSetState(analysis);
          setPaletteNotices(paletteNotices);
          setImageValid(!analysis.hasBlockingIssue);
          setAcceptedUpload(analysis.hasBlockingIssue ? null : imageData);
        });
      } catch (err: unknown) {
        if (cancelled) return;
        startTransition(() => {
          finishParsing();
          setParsedImageSetState(null);
          setPaletteNotices([messages.parsing.errorNotice((err as Error)?.message || messages.parsing.genericDecodeFailure)]);
          setImageValid(false);
          setAcceptedUpload(null);
        });
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [decodedColorGrid, imageData, sourceImageData, parseRelevantCustomColorKey, effectiveInvalidColorsPalette, allowedColors, effectiveInvalidDimensionsMode, imageLossyFormatLabel]);

  const handleFile = useCallback(
    (file: File) => {
      setAutoPickSupports(false);
      setAcceptedUpload(null);
      const requestId = fileLoadRequestIdRef.current + 1;
      fileLoadRequestIdRef.current = requestId;
      setInvalidDimensionsStrategyOverride(null);
      setInvalidColorsPaletteOverride(null);
      setHasPendingIncomingImage(false);
      setDecodedColorGrid(null);
      clearSelectionWithImageRef.current = true;
      setIsParsingImage(true);
      setParseProgress(null);
      loadImageDataFromFile(file)
        .then(nextImageData => {
          if (fileLoadRequestIdRef.current !== requestId) return;
          setHasPendingIncomingImage(true);
          setSourceImageData(nextImageData);
          setImageName(file.name);
          setImageLossyFormatLabel(isLikelyLossyImageFile(file) ? getLossyImageFormatLabel(file) : null);
          setShowUnusedColors(false);
          if (sortKey === "default") {
            setSortKey("required");
            setSortDir("desc");
          }
        })
        .catch((err: unknown) => {
          if (fileLoadRequestIdRef.current !== requestId) return;
          setHasPendingIncomingImage(false);
          setDecodedColorGrid(null);
          setParsedImageSetState(null);
          setSourceImageData(null);
          setImageName("");
          setImageValid(false);
          setIsParsingImage(false);
          setParseProgress(null);
          setImageLossyFormatLabel(null);
          setPaletteNotices([messages.parsing.errorNotice((err as Error)?.message || messages.parsing.genericDecodeFailure)]);
          setSelectedTileIndices([]);
          setTileSelectionAnchorIndex(null);
          setColRangeEnabled(false);
          if (fileRef.current) fileRef.current.value = "";
        });
    },
    [getLossyImageFormatLabel, isLikelyLossyImageFile, sortKey],
  );

  const handlePaste = useEffectEvent((event: ClipboardEvent) => {
    const file = getClipboardImageFile(event.clipboardData);
    if (!file) return;
    event.preventDefault();
    handleFile(file);
  });
  useEffect(() => {
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, []);

  const runConvertAndDownload = async (layerSplit: boolean) => {
    if (!canGenerate || tileAnalyses.length === 0) return;
    setConverting(true);
    try {
      const baseName = imageName.replace(/\.[^/.]+$/, "");
      const suffix = getBuildModeDownloadSuffix(effectiveBuildMode, effectiveSuppressStepDirection, crubTechControlsActive2LayerSettings, suppressCenterOut);
      const exportTileAnalyses = selectedTileIndices.length > 0 ? selectedTileAnalyses : tileAnalyses;
      const exportEntries: { name: string; data: Uint8Array }[] = [];

      const convertTileToNbtEntries = layerSplit ? convertToCrubTechLayerSplitNbtEntries : convertToNbtEntries;
      if (joinedExport && !layerSplit) {
        const entries = await convertToNbtEntries(joinedExport.shape, { ...exportOptions, footprint: joinedExport.footprint });
        // Part of an image is named by its corner tiles, the first and last in reading order.
        const tiles = [...joinedExport.tiles.keys()];
        const corners = tiles.length < tileAnalyses.length ? getTilePositionSuffix(tiles[0]) + getTilePositionSuffix(tiles.at(-1)!) : "";
        exportEntries.push({ name: `${buildExportStem(baseName, suffix, null)}${corners}.nbt`, data: entries[0].data });
      } else for (const tile of exportTileAnalyses) {
        if (!tile.supportShape) throw new Error(messages.parsing.conversionFailed);
        const tileEntries = await convertTileToNbtEntries(tile.supportShape, exportOptions);
        const exportTile = hasMultipleTiles ? tile.tile : null;
        if (tileEntries.length === 1) {
          exportEntries.push({
            name: `${buildExportStem(baseName, suffix, exportTile)}.nbt`,
            data: tileEntries[0].data,
          });
          continue;
        }
        for (const entry of tileEntries) {
          const splitName = entry.name.replace(`${baseName}-`, "").replace(/\.nbt$/, "");
          exportEntries.push({
            name: `${buildExportStem(baseName, suffix, exportTile, splitName)}.nbt`,
            data: entry.data,
          });
        }
      }

      const singleOutputFile = exportEntries.length === 1;
      const singleSelectedTile = exportTileAnalyses.length === 1 ? exportTileAnalyses[0] ?? null : null;
      const downloadName = singleOutputFile
        ? (exportEntries[0]?.name ?? `${buildExportStem(baseName, suffix, singleSelectedTile?.tile ?? null)}.nbt`)
        : singleSelectedTile
          ? `${buildExportStem(baseName, suffix, singleSelectedTile.tile)}.zip`
          : `${baseName}${suffix}.zip`;
      const data = singleOutputFile ? exportEntries[0].data : createZip(exportEntries);
      const mime = singleOutputFile ? "application/octet-stream" : "application/zip";
      const a = Object.assign(document.createElement("a"), {
        href: URL.createObjectURL(new Blob([data.buffer as ArrayBuffer], { type: mime })),
        download: downloadName,
      });
      a.click();
      // Allow the browser to start the download before releasing its backing data.
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    } catch (e: unknown) {
      setPaletteNotices([messages.parsing.errorNotice((e as Error).message || messages.parsing.conversionFailed)]);
    }
    setConverting(false);
  };

  const handleConvertAndDownload = () => {
    void runConvertAndDownload(false);
  };
  const handleLayerSplitConvertAndDownload = () => {
    void runConvertAndDownload(true);
  };

  const addCustomColor = useStableHandler(() => {
    const block = sanitizeUserBlockEntry(newCustom.block);
    if (!block) return;
    let r = 0, g = 0, b = 0;
    if (customMode === "custom") {
      [r, g, b] = [newCustom.r, newCustom.g, newCustom.b].map(v => Number.parseInt(v, 10));
      if ([r, g, b].some(isNaN)) return;
    } else {
      ({ r, g, b } = BASE_COLORS[customMode]);
    }
    let added = false;
    applyCustomColorUpdate(({ customColors: prevColors, selectedBlocksCustom: prevSelections }) => {
      const nextState = upsertCustomColorBlock(prevColors, prevSelections, { r, g, b }, block);
      added = nextState.added;
      return {
        customColors: nextState.customColors,
        selectedBlocksCustom: nextState.selectedBlocksCustom,
      };
    });
    if (added) setNewCustom({ r: "", g: "", b: "", block: "" });
  });

  const handleCustomChannelChange = useCallback((channel: "r" | "g" | "b", value: string) => {
    setNewCustom(prev => ({ ...prev, [channel]: sanitizeCustomRgbDraftValue(value) }));
  }, []);

  const handleCustomBlockChange = useCallback((value: string) => {
    setNewCustom(prev => ({ ...prev, block: value }));
  }, []);
  const commitCustomBlockDraft = useCallback(() => {
    setNewCustom(prev => ({ ...prev, block: sanitizeUserBlockEntry(prev.block) }));
  }, []);

  const handleSelectCustomBlock = useCallback((customIndex: number, block: string) => {
    applyCustomColorUpdate(({ customColors: prevColors, selectedBlocksCustom: prevSelections }) =>
      selectCustomColorBlock(prevColors, prevSelections, customIndex, block),
    );
  }, [applyCustomColorUpdate]);

  const handleRemoveCustomBlock = useCallback((customIndex: number, block: string, baseIndex: number | null) => {
    const nextCustomState = removeCustomColorBlock(
      customColors,
      selectedBlocksCustom,
      customIndex,
      block,
    );

    const nextPresetBlocks =
      baseIndex !== null && (preset.selectedBlocks[baseIndex] ?? "") === block
        ? { ...preset.selectedBlocks, [baseIndex]: "" }
        : { ...preset.selectedBlocks };

    const nextFallbacks = baseIndex === null ? preset.blockFallbacks : {
      ...preset.blockFallbacks,
      [baseIndex]: (preset.blockFallbacks?.[baseIndex] ?? []).filter(candidate => candidate !== block),
    };
    applyPresetAndCustomColorUpdate(nextPresetBlocks, nextCustomState.customColors, nextCustomState.selectedBlocksCustom, nextFallbacks);
  }, [applyPresetAndCustomColorUpdate, customColors, selectedBlocksCustom, preset.selectedBlocks, preset.blockFallbacks]);

  const copyTextToClipboard = useCallback((text: string, position: { x: number; y: number }) => {
    navigator.clipboard?.writeText(text).then(() => setCopyPosition(position), console.error);
  }, []);
  const copyColorToClipboard = useStableHandler((r: number, g: number, b: number, position: { x: number; y: number }) => {
    const hex = `#${[r, g, b].map(c => c.toString(16).padStart(2, "0")).join("")}`;
    copyTextToClipboard(hex, position);
  });
  useEffect(() => {
    if (!copyPosition) return;
    const timeout = setTimeout(() => setCopyPosition(null), 1500);
    return () => clearTimeout(timeout);
  }, [copyPosition]);

  const handleTileSelection = useCallback((tileIndex: number, modifiers: TileSelectionModifiers) => {
    const additive = modifiers.metaKey || modifiers.ctrlKey;
    setSelectedTileIndices(current => {
      const effectiveCurrent = getEffectiveTileSelection(current, tileCount);
      if (modifiers.shiftKey) {
        const anchorIndex = tileSelectionAnchorIndex ?? current.at(-1) ?? tileIndex;
        const range = buildTileSelectionRange(anchorIndex, tileIndex);
        return normalizeTileSelection(additive ? mergeTileSelections(effectiveCurrent, range) : range, tileCount);
      }
      if (additive) return normalizeTileSelection(toggleTileSelectionIndex(effectiveCurrent, tileIndex), tileCount);
      if (current.length === 1 && current[0] === tileIndex) return [];
      return [tileIndex];
    });
    setTileSelectionAnchorIndex(tileIndex);
  }, [tileSelectionAnchorIndex, tileCount]);

  const handleLocalePreferenceChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = event.target.value as LocalePreference;
    if (next === localePreference || !setLocalePreference(next)) return;
    setLocalePreferenceState(next);
    window.location.reload();
  };
  const localePreferenceDisplay = localePreference === LOCALE_BROWSER ? "auto" : localePreference;

  const aggregateNorthRowSingleLine = tileGeometryAnalyses.every(tile => tile.northRowSingleLine);

  const hasRequiredCol = imageValid && (hasCurrentMaterialAnalysis || holdResolvedMaterialUi);
  const transparentSortColorCount = useMemo(() => {
    const transparentShadeCounts = shadeCountsByColorKey.get(getColorRefKey({ id: TRANSPARENCY_BASE_INDEX, isCustom: false }));
    if (!transparentShadeCounts) return 0;
    let total = 0;
    for (const count of transparentShadeCounts.values()) total += count;
    return total;
  }, [shadeCountsByColorKey]);
  const colorTableSortCounts = useMemo(() => {
    if (transparentSortColorCount <= 0) return materialCountsDisplayView.colorCounts;
    return {
      ...materialCountsDisplayView.colorCounts,
      [getColorRefKey({ id: TRANSPARENCY_BASE_INDEX, isCustom: false })]: transparentSortColorCount,
    };
  }, [materialCountsDisplayView.colorCounts, transparentSortColorCount]);
  const preserveSingleTileMaterialUi =
    !!imageData &&
    (
      pendingIncomingTileCount === null
        ? parsedTiles.length === 1
        : pendingIncomingTileCount === 1 && parsedTiles.length === 1
    );
  // Keep small-image recalculations intact, including single-tile -> multi-tile padding.
  // Separate uploads still preserve layout only for single-tile -> single-tile handoffs.
  const colorTableDisplayPending =
    holdResolvedMaterialUi || (preserveSingleTileMaterialUi && isParsingImage);
  const colorTableDisplayState = useHeldValueWhilePending(
    useMemo(
      () => ({
        imageValid,
        hasRequiredCol,
        showUsageInfo: !!paletteUsageInfo && imageValid,
        usedShadesByColorKey,
        shadeCountsByColorKey,
        sortColorCounts: colorTableSortCounts,
        missingColorKeys,
      }),
      [
        imageValid,
        hasRequiredCol,
        paletteUsageInfo,
        usedShadesByColorKey,
        shadeCountsByColorKey,
        colorTableSortCounts,
        missingColorKeys,
      ],
    ),
    colorTableDisplayPending,
  );
  const northRowFillerCount =
    (aggregateFillerRoleCounts.get(FillerRole.ShadeNorthRow) ?? 0) +
    (aggregateFillerRoleCounts.get(FillerRole.ShadeNorthRowBreakable) ?? 0) +
    (aggregateFillerRoleCounts.get(FillerRole.ShadeNorthRowPushable) ?? 0);
  const suppressFillerCount =
    (aggregateFillerRoleCounts.get(FillerRole.ShadeSuppress) ?? 0) +
    (aggregateFillerRoleCounts.get(FillerRole.ShadeSuppressBreakable) ?? 0) +
    (aggregateFillerRoleCounts.get(FillerRole.ShadeSuppressPushable) ?? 0);
  const lateSuppressFillerCount = aggregateFillerRoleCounts.get(FillerRole.ShadeSuppressLate) ?? 0;
  const getAggregateRequiredFillerRoleCount = useCallback(
    (...roles: FillerRole[]) =>
      roles.reduce((sum, role) => sum + (allTileMaterialCountsDisplaySum.fillerRoleCounts.get(role) ?? 0), 0),
    [allTileMaterialCountsDisplaySum],
  );
  const getRequiredFillerRoleCount = useCallback(
    (...roles: FillerRole[]) => roles.reduce((sum, role) => sum + (materialCountsDisplayView.fillerRoleCounts.get(role) ?? 0), 0),
    [materialCountsDisplayView],
  );
  const aggregateLateFillerRequiredCount = getAggregateRequiredFillerRoleCount(FillerRole.ShadeSuppressLate);
  const aggregateDominateVoidFillerRequiredCount = getAggregateRequiredFillerRoleCount(FillerRole.ShadeVoidDominant);
  const aggregateRecessiveVoidFillerRequiredCount = getAggregateRequiredFillerRoleCount(FillerRole.ShadeVoidRecessive);
  const aggregateSupportFillerRequiredCount = getAggregateRequiredFillerRoleCount(...activeSupportRoles);
  const shadeFillerRequiredCount = getRequiredFillerRoleCount(
    FillerRole.ShadeNorthRow,
    FillerRole.ShadeSuppress,
    FillerRole.ShadeNorthRowBreakable,
    FillerRole.ShadeSuppressBreakable,
    FillerRole.ShadeNorthRowPushable,
    FillerRole.ShadeSuppressPushable,
  );
  const crubTechBreakableFillerRequiredCount = getRequiredFillerRoleCount(
    FillerRole.ShadeSuppressBreakable,
    FillerRole.SupportBreakable,
  );
  const crubTechPushableFillerRequiredCount = getRequiredFillerRoleCount(
    FillerRole.ShadeSuppressPushable,
    FillerRole.SupportPushable,
  );
  const lateFillerRequiredCount = getRequiredFillerRoleCount(FillerRole.ShadeSuppressLate);
  const dominateVoidFillerRequiredCount = getRequiredFillerRoleCount(FillerRole.ShadeVoidDominant);
  const recessiveVoidFillerRequiredCount = getRequiredFillerRoleCount(FillerRole.ShadeVoidRecessive);
  const vsFillerSpotCount = dominateVoidFillerRequiredCount + recessiveVoidFillerRequiredCount;
  const directionControlUsesVsFillers =
    markSuppressLoadSpotsInSchematic &&
    !isSuppressBuildMode(buildMode) &&
    vsFillerSpotCount > 0;
  const showCrubTechControl = isCrubTechBuildMode(effectiveBuildMode);
  const showSuppressDirectionControl =
    !!imageData &&
    imageValid &&
    (
      (!lockFlatBuildMode && (isSuppressStepsBuildMode(buildMode) || buildModeUsesLayerGap(buildMode))) ||
      directionControlUsesVsFillers
    );
  const activeSuppressDirection = directionControlUsesVsFillers
    ? vsFillerLoadSpotDirection
    : effectiveSuppressStepDirection;
  const setActiveSuppressDirection = directionControlUsesVsFillers
    ? setVsFillerLoadSpotDirection
    : setSuppressDirection;
  const showLatePairsGapControl =
    effectiveBuildMode === BuildMode.Suppress2LayerLatePairs &&
    twoLayerRequiresLateShading;
  const exportOptions = {
    ...buildSelections,
    blockUnavailableMessage: messages.parsing.blockUnavailableInVersion,
    fillerAssignments: uiFillerAssignments,
    applySupportFloorYs: effectiveApplySupportFloorYs,
    collapseDuplicatePaletteStates: collapseDuplicateNbtPaletteStates,
    forceXZ128: effectiveForceXZ128,
    forceZ129: effectiveForceZ129,
    baseName: imageName.replace(/\.[^/.]+$/, ""),
    buildMode: effectiveBuildMode,
    suppressStepDirection: activeSuppressDirection,
    suppressCenterOut,
    westEastSlope: westEastSlopeEnabled && westEastSlopeRise !== 0 && !isSuppressBuildMode(effectiveBuildMode)
      ? { run: westEastSlopeRun, rise: westEastSlopeRise } : undefined,
    keepSuppressExtras,
    suppress2LayerLatePairY: effectiveSuppress2LayerLatePairY,
    crubTech: crubTechControlsActive2LayerSettings,
    markSuppressLoadSpotsInSchematic,
    suppressLoadSpotMarkerBlock,
  };
  // The analysis says what was combined, since its tiles are then pieces of that build and not builds of their own.
  // Until it catches up with another selection, there is nothing right to export.
  const joinedExport = analysisResult?.joined?.buildMode === effectiveBuildMode
    && analysisResult.joined.tiles.size === activeOutputTileAnalyses.length
    && activeOutputTileAnalyses.every(tile => analysisResult.joined!.tiles.has(tile.tile)) ? analysisResult.joined : undefined;
  const staleCombine = !!analysisResult?.joined && !joinedExport;
  // Suppression encodes phased workflows; its file height is not a static build height.
  // Flat shading already says a build is level.
  const heightShape = isSuppressBuildMode(effectiveBuildMode) || effectiveBuildMode === BuildMode.Flat ? null
    : joinedExport?.shape ?? (hasCurrentMaterialAnalysis && activeOutputTileAnalyses.length === 1 ? activeOutputTileAnalyses[0].supportShape : null);
  const stepShape = isStepRangeMode && activeOutputTileAnalyses.length === 1 ? activeOutputTileAnalyses[0].supportShape : null;
  const suppressStepCount = stepShape?.suppressStepLayout?.buildMode === effectiveBuildMode
    ? stepShape.parts.reduce((count, part) => count + Number(part.suppressStepIndex !== undefined), 0) : null;
  const schematicHeight = useMemo(() => heightShape ? getExportHeight(heightShape, { ...exportOptions, footprint: joinedExport?.footprint }) : null,
    [heightShape, joinedExport?.footprint.width, joinedExport?.footprint.depth, currentMaterialInputSignature,
      effectiveBuildMode, activeSuppressDirection, suppressCenterOut, crubTechControlsActive2LayerSettings,
      markSuppressLoadSpotsInSchematic, suppressLoadSpotMarkerBlock, keepSuppressExtras, effectiveSuppress2LayerLatePairY,
      exportOptions.westEastSlope?.run, exportOptions.westEastSlope?.rise]);

  const toolbarBuildSettingsProps = displayImageData && imageValid ? {
    lockFlatBuildMode: lockFlatBuildMode || (
      !!imageData &&
      imageValid &&
      parsedTiles.length > 0 &&
      !hasCurrentTileGeometryAnalysis &&
      analysisResult === null
    ),
    visibleWaterLevelControls,
    waterDropControlsDisabled: crubTechControlsActive2LayerSettings,
    setNormalizedWaterDrop,
    minLayerGap,
    layerGap: effectiveLayerGap,
    layerGapDisabled: crubTechControlsActive2LayerSettings,
    setLayerGap,
    showCrubTechControl,
    crubTech,
    setCrubTech: setCrubTechWithPreset,
    showLatePairsGapControl,
    latePairsGap: effectiveSuppress2LayerLatePairsGap,
    maxLatePairsGap: maxSuppress2LayerLatePairsGap,
    latePairsGapDisabled: crubTechControlsLatePairsGap,
    setLatePairsGap: setSuppress2LayerLatePairsGap,
    showMixStepsToggle,
    mixSteps,
    setMixSteps,
    keepSuppressExtras,
    setKeepSuppressExtras,
    showSuppressCenterOutToggle: buildModeSupportsCenterOut(effectiveBuildMode),
    suppressCenterOut: suppressCenterOut && buildModeSupportsCenterOut(effectiveBuildMode, crubTech),
    setSuppressCenterOut,
    showPaletteSeedToggle,
    partyMinHeight: hasCurrentTileGeometryAnalysis && analysisResult?.compactDuplicate ? analysisResult.partyMinHeight : partyMinHeight, setPartyMinHeight,
    compactDuplicate: hasCurrentTileGeometryAnalysis ? analysisResult?.compactDuplicate : undefined,
    proPaletteSeed,
    setProPaletteSeed,
    showBuildAtWorldMinYToggle,
    buildAtWorldMinY,
    setBuildAtWorldMinY,
    buildMode,
    setBuildMode,
    showSuppressDirectionControl,
    suppressDirection: activeSuppressDirection,
    setSuppressDirection: setActiveSuppressDirection,
    isSuppressDirectionSelectable,
    staircaseModeOptions,
    suppressModeOptions,
    shadingMethodTooltip,
  } : null;
  const showWaterSideSupportWarning =
    imageValid &&
    !crubTechControlsActive2LayerSettings &&
    (supportMode === SupportMode.All || supportMode === SupportMode.Water) &&
    usesWaterForWater &&
    getSupportModeRoleCount(FillerRole.SupportWaterSides) > 0 &&
    !supportWaterSidesFillerValid;
  const supportFillerRequiredCount = getRequiredFillerRoleCount(...activeSupportRoles);
  const hasInGridFillerNeed = suppressFillerCount + lateSuppressFillerCount > 0;
  const inGridShadingCountsAsWarning = hasInGridFillerNeed && isSuppressBuildMode(effectiveBuildMode);
  const hasComplexNorthNeed = northRowFillerCount > 0 && (showNooblineWarnings || !aggregateNorthRowSingleLine);
  const showNoFillerWarning =
    !crubTechControlsActive2LayerSettings &&
    imageValid &&
    ((inGridShadingCountsAsWarning && shadeFillerShadingDisabled) || (hasComplexNorthNeed && shadeFillerShadingDisabled));
  const showSupportFillerInput =
    effectiveSupportMode !== SupportMode.None &&
    !crubTechControlsActive2LayerSettings &&
    (!imageData || aggregateSupportFillerRequiredCount > 0 || showWaterSideSupportWarning);
  const showShadeFillerControlFamily = !!imageData && (suppressFillerCount + northRowFillerCount) > 0;
  const showShadeFillerInput = showShadeFillerControlFamily && !crubTechControlsActive2LayerSettings;
  const showCrubTechFillerInputs =
    crubTechControlsActive2LayerSettings &&
    crubTechBreakableFillerRequiredCount + crubTechPushableFillerRequiredCount > 0;
  const showLateFillerInput =
    !!imageData &&
    effectiveBuildMode === BuildMode.Suppress2LayerLateFillers &&
    aggregateLateFillerRequiredCount > 0;
  const shadeFillerIsNorthRowOnly = northRowFillerCount > 0 && suppressFillerCount === 0;
  const showDominateVoidFillerInput =
    !!imageData &&
    aggregateDominateVoidFillerRequiredCount > 0;
  const showRecessiveVoidFillerInput =
    !!imageData &&
    aggregateRecessiveVoidFillerRequiredCount > 0;
  const fillerUiVisibilityPending =
    !!imageData &&
    imageValid &&
    (previewBusy || !hasCurrentMaterialAnalysis);
  const fillerUiVisibilityState = useHeldValueWhilePending(
    useMemo(
      () => ({
        growthCover: growthCoverRequirement !== undefined,
        showSupportFillerInput,
        showShadeFillerInput,
        showShadeBreakableFillerInput: showCrubTechFillerInputs,
        showShadePushableFillerInput: showCrubTechFillerInputs,
        showLateFillerInput,
        showDominateVoidFillerInput,
        showRecessiveVoidFillerInput,
      }),
      [
        growthCoverRequirement,
        showSupportFillerInput,
        showShadeFillerInput,
        showCrubTechFillerInputs,
        showLateFillerInput,
        showDominateVoidFillerInput,
        showRecessiveVoidFillerInput,
      ],
    ),
    fillerUiVisibilityPending,
  );
  const previewXColumnRange = useMemo<[number, number] | undefined>(
    () => (selectedTileAnalysis && colRangeEnabled && !isStepRangeMode && !isRowRangeMode ? [colStart, colEnd] : undefined),
    [selectedTileAnalysis, colRangeEnabled, isStepRangeMode, isRowRangeMode, colStart, colEnd],
  );
  const previewZColumnRange = useMemo<[number, number] | undefined>(
    () => (selectedTileAnalysis && colRangeEnabled && isRowRangeMode ? [colStart, colEnd] : undefined),
    [selectedTileAnalysis, colRangeEnabled, isRowRangeMode, colStart, colEnd],
  );
  const previewPhaseRange = useMemo<[number, number] | undefined>(
    () => (selectedTileAnalysis && colRangeEnabled && isStepRangeMode ? [colStart, colEnd] : undefined),
    [selectedTileAnalysis, colRangeEnabled, isStepRangeMode, colStart, colEnd],
  );
  const selectedTilePreviewVsFillerReplacements = useVsFillerPreviewReplacements({
    minecraftVersion,
    shape: selectedTileAnalysis?.supportShape ?? null,
    shadeFillerBlock,
    dominateVoidFillerBlock,
    recessiveVoidFillerBlock,
    xColumnRange: previewXColumnRange,
    zColumnRange: previewZColumnRange,
  });
  const selectedTileStepPreview = useStepPreview({
    shape: previewPhaseRange ? (selectedTileAnalysis?.supportShape ?? null) : null,
    phaseRange: previewPhaseRange,
    retainedState: selectedTileMaterialNeedStats?.retainedState,
    selections: buildSelections,
    fillerAssignments: uiFillerAssignments,
    belowPlatformWater,
  });
  const showVsFillersInPreviewToggle =
    vsFillerSpotCount > 0 && (!dominateVoidFillerShadingDisabled || !recessiveVoidFillerShadingDisabled);
  const previewPixelReplacements = useMemo(
    () => {
      const showVs = showVsFillersInPreview && showVsFillersInPreviewToggle;
      if (selectedTileAnalysis) {
        return offsetPreviewPixelReplacements([
          ...(showVs ? selectedTilePreviewVsFillerReplacements : []),
          ...selectedTileStepPreview.replacements,
        ], selectedTileAnalysis.tile);
      }
      if (!showVs) return [];
      return tileAnalyses.flatMap(tile =>
        !tile.supportShape
          ? []
          : offsetPreviewPixelReplacements(
              collectVsFillerPreviewReplacements({
                minecraftVersion,
                shape: tile.supportShape,
                shadeFillerBlock,
                dominateVoidFillerBlock,
                recessiveVoidFillerBlock,
              }),
              tile.tile,
            ),
      );
    },
    [
      showVsFillersInPreview,
      showVsFillersInPreviewToggle,
      selectedTileAnalysis,
      selectedTilePreviewVsFillerReplacements,
      selectedTileStepPreview.replacements,
      minecraftVersion,
      tileAnalyses,
      shadeFillerBlock,
      dominateVoidFillerBlock,
      recessiveVoidFillerBlock,
    ],
  );
  const previewVisiblePixelMask = useMemo(
    () => {
      if (!displayImageData) return null;
      return buildPreviewVisibleMask(
        displayImageData,
        parsedTiles,
        selectedTileIndices,
        selectedTileAnalysis ? {
          tile: selectedTileAnalysis.tile,
          mask: previewPhaseRange ? selectedTileStepPreview.mask : null,
          xColumnRange: previewXColumnRange,
          zColumnRange: previewZColumnRange,
        } : undefined,
      );
    },
    [displayImageData, parsedTiles, selectedTileIndices, selectedTileAnalysis, previewPhaseRange, selectedTileStepPreview.mask, previewXColumnRange, previewZColumnRange],
  );
  const previewStatusText = useMemo(
    () => {
      if (isParsingImage) {
        if (parseProgress && parseProgress.total > 0) {
          return messages.upload.parsingProgress(parseProgress.completed, parseProgress.total);
        }
        return null;
      }
      if (isAnalyzingTiles) {
        if (!hasMultipleTiles) return null;
        if (analysisPhase === "joining") return messages.upload.joining;
        if (analysisProgress && analysisProgress.total > 0) {
          return analysisPhase === "fillerAnalysis"
            ? messages.upload.fillerAnalysisProgress(analysisProgress.completed, analysisProgress.total)
            : messages.upload.analyzingProgress(analysisProgress.completed, analysisProgress.total);
        }
        return analysisPhase === "fillerAnalysis" ? messages.upload.fillerAnalysis : messages.upload.analyzing;
      }
      if (isAnalyzingMaterials) {
        if (isCheckingPlacements) return messages.upload.placementAnalysis;
        if (!hasMultipleTiles) return messages.upload.materialAnalysis;
        if (materialAnalysisProgress && materialAnalysisProgress.total > 0) {
          return messages.upload.materialAnalysisProgress(
            materialAnalysisProgress.completed,
            materialAnalysisProgress.total,
          );
        }
        return messages.upload.materialAnalysis;
      }
      return null;
    },
    [
      isParsingImage,
      parseProgress,
      isAnalyzingTiles,
      analysisProgress,
      analysisPhase,
      isAnalyzingMaterials,
      isCheckingPlacements,
      materialAnalysisProgress,
      hasMultipleTiles,
    ],
  );
  const showTileSelection = hasMultipleTiles && !!displayImageData && imageValid;
  const generateButtonLabel = messages.upload.convertButton(
    false,
    !joinedExport && (hasMultipleTiles ? effectiveSelectedTileCount !== 1
      : buildMode === BuildMode.SuppressSplitRow || buildMode === BuildMode.SuppressSplitChecker),
  );
  const layerSplitNbtCount = useMemo(
    () => activeOutputTileAnalyses.reduce(
      (sum, tile) => sum + getCrubTechLayerSplitSectionCount(effectiveBuildMode, tile.hasWater),
      0,
    ),
    [activeOutputTileAnalyses, effectiveBuildMode],
  );
  const layerSplitGenerateButtonLabel = useMemo(
    () =>
      hasMultipleTiles && effectiveSelectedTileCount !== 1
        ? messages.upload.convertButtonLayerSplitZip(layerSplitNbtCount)
        : messages.upload.convertButtonLayerSplit(layerSplitNbtCount),
    [hasMultipleTiles, effectiveSelectedTileCount, layerSplitNbtCount],
  );
  const canCopyImageShareUrl = tileCount === 1 && !!imageColorGrid && imageValid;
  const presetPrimaryActionTitle = !presetDirty ? messages.presets.shareTitle
    : currentPresetIsUnsavedAuto ? messages.common.newPresetTitle : messages.presets.saveTitle;
  const hasValidNorthRowShadeFiller =
    northRowFillerCount > 0 && (crubTechControlsActive2LayerSettings || !shadeFillerShadingDisabled);
  const showNorthRowAlignmentInfo =
	    showAlignmentReminder &&
	    imageValid &&
	    tileGeometryAnalyses.length > 0 &&
	    (effectiveForceZ129 || hasValidNorthRowShadeFiller || activeKeepSuppressExtras);
  const describeNoFiller = useCallback((roleCounts: ReadonlyMap<FillerRole, number>, required: ReadonlyMap<FillerRole, number>, northRowSingleLine: boolean) => {
    const count = (counts: ReadonlyMap<FillerRole, number>, ...roles: FillerRole[]) => roles.reduce((sum, role) => sum + (counts.get(role) ?? 0), 0);
    if (crubTechControlsActive2LayerSettings) {
      const breakableCount = count(required, FillerRole.ShadeSuppressBreakable, FillerRole.SupportBreakable);
      const pushableCount = count(required, FillerRole.ShadeSuppressPushable, FillerRole.SupportPushable);
      const parts: string[] = [];
      if (breakableCount > 0) {
        parts.push(
          crubTechShadeBreakableFillerShadingDisabled
            ? messages.preview.crubTechBreakableInvalid(
              effectiveCrubTechShadeBreakableFillerBlock,
              breakableCount,
            )
            : !isCrubTechBreakableValid(effectiveCrubTechShadeBreakableFillerBlock)
              ? messages.preview.crubTechBreakableBehaviorWarning(
                effectiveCrubTechShadeBreakableFillerBlock,
                breakableCount,
              )
              : "",
        );
      }
      if (pushableCount > 0) {
        parts.push(
          crubTechShadePushableFillerShadingDisabled
            ? messages.preview.crubTechPushableInvalid(
              effectiveCrubTechShadePushableFillerBlock,
              pushableCount,
            )
            : !isCrubTechPushableValid(effectiveCrubTechShadePushableFillerBlock)
              ? messages.preview.crubTechPushableBehaviorWarning(
                effectiveCrubTechShadePushableFillerBlock,
                pushableCount,
              )
              : "",
        );
      }
      const nonEmptyParts = parts.filter(Boolean);
      return nonEmptyParts.length > 0 ? { text: nonEmptyParts.join("\n\n"), blocking: false } : null;
    }
    if (!showNoFillerWarning) return null;
    const parts: string[] = [];
    const lateCount = count(roleCounts, FillerRole.ShadeSuppressLate);
    const inGridNeed = lateCount + count(roleCounts, FillerRole.ShadeSuppress, FillerRole.ShadeSuppressBreakable, FillerRole.ShadeSuppressPushable) > 0;
    const northRowCount = count(roleCounts, FillerRole.ShadeNorthRow, FillerRole.ShadeNorthRowBreakable, FillerRole.ShadeNorthRowPushable);
    const suppressLike = isSuppressBuildMode(effectiveBuildMode) || lateCount > 0;
    const blocking = inGridNeed && suppressLike;
    if (!blocking && northRowCount > 0 && (showNooblineWarnings || !northRowSingleLine)) {
      parts.push(messages.preview.noFillerNorthRowLine);
    }
    if (inGridNeed) {
      parts.push(
        suppressLike
          ? messages.preview.noFillerSuppressLine
          : messages.preview.noFillerInGridLine,
      );
    }
    if (parts.length === 0) return null;
    return {
      text: messages.preview.noFillerWarning(effectiveShadeFillerBlock, parts),
      blocking,
    };
  }, [
    effectiveBuildMode,
    effectiveCrubTechShadeBreakableFillerBlock,
    effectiveCrubTechShadePushableFillerBlock,
    effectiveShadeFillerBlock,
    crubTechShadeBreakableFillerShadingDisabled,
    crubTechShadePushableFillerShadingDisabled,
    showNoFillerWarning,
    showNooblineWarnings,
    crubTechControlsActive2LayerSettings,
  ]);
  const noFillerWarning = useMemo(() => {
    const ofImage = describeNoFiller(aggregateFillerRoleCounts, allTileMaterialCountsDisplaySum.fillerRoleCounts, aggregateNorthRowSingleLine);
    // An error stops the whole image from being generated, whichever tiles are selected.
    if (!ofImage || ofImage.blocking) return ofImage;
    return describeNoFiller(selectionFillerRoleCounts, selectionMaterialCountsDisplaySum.fillerRoleCounts, selectionGeometryAnalyses.every(tile => tile.northRowSingleLine))
      ?? { ...ofImage, inactive: true };
  }, [describeNoFiller, aggregateFillerRoleCounts, allTileMaterialCountsDisplaySum, aggregateNorthRowSingleLine,
    selectionFillerRoleCounts, selectionMaterialCountsDisplaySum, selectionGeometryAnalyses]);
  const canGenerate = imageValid && missingBlockCount === 0 && !noFillerWarning?.blocking;
  const waterSideSupportWarning = useMemo<ShapeWarning | null>(() => {
    if (!showWaterSideSupportWarning) return null;
    const value = effectiveSupportFillerBlock;
    return {
      text: messages.preview.waterSideSupportWarning(value, supportFillerDisabled),
      invalid: true,
      inactive: !selectionFillerRoleCounts.get(FillerRole.SupportWaterSides),
    };
  }, [showWaterSideSupportWarning, effectiveSupportFillerBlock, supportFillerDisabled, selectionFillerRoleCounts]);
  const describeVsFillers = useCallback((required: ReadonlyMap<FillerRole, number>): ShapeWarning | null => {
    type VsEntry = {
      label: string;
      value: string;
      invalid: boolean;
      noobPixels: number;
    };
    const makeEntry = (
      show: boolean,
      label: VsEntry["label"],
      value: string,
      noobPixels: number,
    ): VsEntry | null => {
      if (!show || noobPixels <= 0) return null;
      return { label, value, invalid: isShadeFillerDisabled(value), noobPixels };
    };
    const formatInvalid = (entry: VsEntry) => messages.preview.vsFillerInvalid(entry.label, entry.value, entry.noobPixels);
    const formatRequired = (label: string, pixels: number, isPluralLabel = false) =>
      messages.preview.vsFillerRequired(label, pixels, isPluralLabel);

    const dominant = makeEntry(
      showDominateVoidFillerInput,
      messages.fillers.dominateVoidWarningLabel,
      effectiveDominateVoidFillerBlock,
      required.get(FillerRole.ShadeVoidDominant) ?? 0,
    );
    const recessive = makeEntry(
      showRecessiveVoidFillerInput,
      messages.fillers.recessiveVoidWarningLabel,
      effectiveRecessiveVoidFillerBlock,
      required.get(FillerRole.ShadeVoidRecessive) ?? 0,
    );

    if (!dominant && !recessive) return null;
    if (!dominant) {
      if (recessive!.invalid) return { text: formatInvalid(recessive!), invalid: true };
      return showVsFillerWarnings
        ? { text: formatRequired(recessive!.label, recessive!.noobPixels), invalid: false }
        : null;
    }
    if (!recessive) {
      if (dominant.invalid) return { text: formatInvalid(dominant), invalid: true };
      return showVsFillerWarnings
        ? { text: formatRequired(dominant.label, dominant.noobPixels), invalid: false }
        : null;
    }
    if (dominant.invalid && recessive.invalid) {
      const pixels = dominant.noobPixels + recessive.noobPixels;
      return {
        text: messages.preview.vsFillersInvalid([dominant.value, recessive.value], pixels),
        invalid: true,
      };
    }
    if (dominant.invalid || recessive.invalid) {
      return { text: formatInvalid(dominant.invalid ? dominant : recessive), invalid: true };
    }
    if (!showVsFillerWarnings) return null;
    const pixels = dominant.noobPixels + recessive.noobPixels;
    return { text: formatRequired(messages.fillers.voidFillersWarningLabel, pixels, true), invalid: false };
  }, [
    effectiveDominateVoidFillerBlock,
    effectiveRecessiveVoidFillerBlock,
    showDominateVoidFillerInput,
    showRecessiveVoidFillerInput,
    showVsFillerWarnings,
  ]);
  const vsFillerWarning = useMemo(() => {
    const ofImage = describeVsFillers(allTileMaterialCountsDisplaySum.fillerRoleCounts);
    return ofImage && (describeVsFillers(selectionMaterialCountsDisplaySum.fillerRoleCounts) ?? { ...ofImage, inactive: true });
  }, [describeVsFillers, allTileMaterialCountsDisplaySum, selectionMaterialCountsDisplaySum]);
  const lateFillerWarning = useMemo<ShapeWarning | null>(() => {
    if (!showLateFillerInput || aggregateLateFillerRequiredCount <= 0 || !lateFillerShadingDisabled) return null;
    const value = suppress2LayerLateFillerBlock.trim() || effectiveShadeFillerBlock;
    const selected = selectionMaterialCountsDisplaySum.fillerRoleCounts.get(FillerRole.ShadeSuppressLate) ?? 0;
    return {
      text: messages.preview.lateFillerInvalid(value, selected || aggregateLateFillerRequiredCount),
      invalid: true,
      inactive: !selected,
    };
  }, [
    showLateFillerInput,
    aggregateLateFillerRequiredCount,
    selectionMaterialCountsDisplaySum,
    lateFillerShadingDisabled,
    suppress2LayerLateFillerBlock,
    effectiveShadeFillerBlock,
  ]);

  const describePlacements = useCallback((shapes: readonly GeneratedShape[], tiles: readonly TileAnalysis[]) => {
    const warnings = imageValid ? checkPlacements(shapes) : [];
    let supportChoiceWarning = null as (ReturnType<typeof messages.preview.fragileSupportOverrideWarning> & { inactive?: boolean }) | null;
    const placementWarnings = warnings.flatMap(({ kind, blocks, invalid, world, support, missingPlacements, canSelectPodzol, spreadable }) => {
      const message = messages.preview.placementWarning(kind, blocks, support, missingPlacements, spreadable);
      if (kind === "autoSupport" && hasCurrentMaterialAnalysis) {
        supportChoiceWarning = messages.preview.fragileSupportOverrideWarning(getCommonSupportChoices(blocks,
          tiles.flatMap(tile => [...tile.materialNeedStats?.supportNeeds.constrainedBlocks ?? []]),
          [...usedColorKeys].map(key => resolveAssignedColorBlock(parseColorRefKey(key), buildSelections)).concat(uiFillerAssignments.map(a => a.block)),
          MINECRAFT_VERSIONS[minecraftVersion].dataVersion));
        return [];
      }
      return [{ ...message, kind, invalid, world, canSelectPodzol, support, inactive: false }];
    });
    return { supportChoiceWarning, placementWarnings };
  }, [imageValid, checkPlacements, buildSelections, uiFillerAssignments, minecraftVersion, hasCurrentMaterialAnalysis, usedColorKeys]);
  const { supportChoiceWarning, placementWarnings } = useMemo(() => {
    // Placements are checked with the materials, tile by tile. Until those are current, the shapes or the settings are not.
    if (!hasCurrentMaterialAnalysis) return describePlacements([], []);
    const shapesOf = (tiles: readonly TileAnalysis[]) => tiles.flatMap(tile => tile.supportShape ? [tile.supportShape] : []);
    const ofSelection = describePlacements(joinedExport ? [joinedExport.shape] : shapesOf(activeOutputTileAnalyses), activeOutputTileAnalyses);
    if (activeOutputTileAnalyses.length === tileAnalyses.length) return ofSelection;
    // Tile by tile, since tiles are only combined for the selection. Each tile's warnings are cached.
    const ofImage = describePlacements(shapesOf(tileAnalyses), tileAnalyses);
    return {
      supportChoiceWarning: ofSelection.supportChoiceWarning ?? (ofImage.supportChoiceWarning && { ...ofImage.supportChoiceWarning, inactive: true }),
      placementWarnings: placeSelectionWarnings(ofImage.placementWarnings, ofSelection.placementWarnings),
    };
  }, [hasCurrentMaterialAnalysis, describePlacements, joinedExport, activeOutputTileAnalyses, tileAnalyses]);

  // Until the materials are counted, the image alone tells which colors the selected tiles build.
  const selectionImageStats = useMemo(
    () => (selectedTileCount ? aggregateDerivedImageStats(effectiveSelectedTileIndices.flatMap(index => tileImageStats[index] ?? [])) : derivedImageStats),
    [selectedTileCount, effectiveSelectedTileIndices, tileImageStats, derivedImageStats],
  );
  // Supports and fillers are only known once counted.
  // Until then count the blocks of the image's colors, which may share one block (a log's top and side, or a custom color) or have none.
  const materialBreakdown = useMemo(() => {
    const blocksOfColors = (colorKeys: number[]) => new Set(colorKeys.flatMap(key => {
      const block = resolveAssignedColorBlock(parseColorRefKey(key), buildSelections);
      return block ? normalizeBlockId(resolveExportBlockName(block)) : [];
    }));
    const materials: Record<"colorBlocks" | "supports" | "fillers", string[]> = { colorBlocks: [], supports: [], fillers: [] };
    if (!hasCurrentMaterialAnalysis) {
      materials.colorBlocks = [...blocksOfColors([...(selectionImageStats?.usedShadesByColorKey.keys() ?? [])].filter(key => key !== getColorRefKey({ id: TRANSPARENCY_BASE_INDEX, isCustom: false })
        || shouldIncludeTransparentBlocks(transparentBlockMapping, selectionImageStats!.hasTransparency, effectiveBuildMode)))];
      return materials;
    }
    const { blockCounts, colorCounts, fillerRoleCounts } = materialCountsDisplayView;
    const colorBlocks = blocksOfColors(Object.keys(colorCounts).filter(key => colorCounts[key] > 0).map(Number));
    const assignments = buildFillerAssignmentMap(uiFillerAssignments);
    const blocksOf = (hasRole: (role: FillerRole) => boolean) => new Set([...fillerRoleCounts].flatMap(([role, count]) =>
      count > 0 && hasRole(role) ? normalizeBlockId(resolveAssignedFillerName(assignments, role) ?? "") : []));
    // A noobline in one level line, as in every flat or Northline build, can stay on the platform between maps.
    const nooblineStays = (joinedExport ? [joinedExport.shape] : activeOutputTileAnalyses.map(tile => tile.supportShape))
      .every(shape => !shape || getCachedShapeNooblineIsSingleY(shape));
    const isNoobline = (role: FillerRole) => nooblineStays && role.startsWith("shade_north_row");
    const uses = { colorBlocks, supports: blocksOf(role => !role.startsWith("shade_")), fillers: blocksOf(role => role.startsWith("shade_") && !isNoobline(role)) };
    const noobline = blocksOf(isNoobline), kinds = Object.keys(uses) as (keyof typeof uses)[];
    // A block is listed under each of its uses, or as a support if none is known.
    // A noobline that stays is assumed, like the platform: a block that is nothing else is not listed.
    for (const [block, count] of Object.entries(blockCounts)) {
      if (count <= 0) continue;
      const used = kinds.filter(kind => uses[kind].has(block));
      for (const kind of used.length || noobline.has(block) ? used : ["supports" as const]) materials[kind].push(block);
    }
    for (const blocks of Object.values(materials)) blocks.sort();
    return materials;
  }, [hasCurrentMaterialAnalysis, materialCountsDisplayView, uiFillerAssignments, selectionImageStats, transparentBlockMapping, effectiveBuildMode, buildSelections,
    joinedExport, activeOutputTileAnalyses]);

  // Keep small-image notices and counts together; larger jobs use their live loading state.
  const previewAnalysisDisplay = useHeldValueWhilePending(
    {
      missingBlockCount,
      eyeblossomWarning: imageValid && usesEyeblossoms(allTileMaterialCountsDisplaySum.blockCounts)
        ? { text: messages.preview.eyeblossomWarning, invalid: false, inactive: !usesEyeblossoms(materialCountsDisplayView.blockCounts) } : null,
      noFillerWarning,
      suppressNorthSouthWarning,
      liftSupportWarning,
      waterSideSupportWarning,
      fragileSupportOverrideWarning: supportChoiceWarning,
      unsupportedScaffoldFiller: placementWarnings.some(w => !w.inactive && w.kind === "scaffoldSupportFiller"),
      placementWarnings: placementWarnings.filter(w => w.kind !== "scaffoldSupportFiller" || !fillerUiVisibilityState.showSupportFillerInput),
      vsFillerWarning,
      lateFillerWarning,
      showNorthRowAlignmentInfo,
      canGenerate,
      imageHasWater,
      selectionHasWater: activeOutputTileAnalyses.some(tile => tile.hasWater),
      showVsFillersInPreviewToggle,
      showUsageInfo: !!paletteUsageInfo && imageValid,
      numUniqueColorShadesForPart: selectedTileMaterialNeedStats?.numUniqueColorShadesForPart ?? (selectionImageStats?.paletteUsageInfo.uniqueShadeCount ?? 0),
      materialBreakdown,
      materialsPending: !hasCurrentMaterialAnalysis,
      schematicHeight,
      suppressStepCount,
    },
    holdResolvedMaterialUi,
  );

  const handleColorTableMinWidthChange = useCallback((nextWidthPx: number) => {
    setColorTableMinWidthPx(prev => (Math.abs(prev - nextWidthPx) > 1 ? nextWidthPx : prev));
  }, []);
  const handleColorTableLayoutChange = useCallback((layout: ColorTableLayout) => {
    setColorTableLayout(current =>
      current.blockWidthPx === layout.blockWidthPx &&
      current.requiredWidthPx === layout.requiredWidthPx &&
      current.blockExpanded === layout.blockExpanded
        ? current
        : layout,
    );
  }, []);

  const measureToolbarMinWidths = useCallback(() => {
    const { presetWidth, fillerWidth } = measureToolbarWidths(
      presetToolbarSectionRef.current, fillerToolbarSectionRef.current,
    );
    setPresetToolbarMinWidthPx(prev => (Math.abs(prev - presetWidth) > 1 ? presetWidth : prev));
    setFillerToolbarMinWidthPx(prev => (Math.abs(prev - fillerWidth) > 1 ? fillerWidth : prev));
  }, []);

  const recalcCreditsFloatGap = useCallback(() => {
    // Keep simple flow order for stacked/mobile layouts.
    if (isStackedLayout) {
      if (creditsFloatGapRef.current !== 0) {
        creditsFloatGapRef.current = 0;
        setCreditsFloatGapPx(0);
      }
      return;
    }
    const leftCol = leftColumnRef.current;
    const creditsEl = creditsRef.current;
    if (!leftCol || !creditsEl) return;

    const currentGap = creditsFloatGapRef.current;
    const leftBottom = leftCol.getBoundingClientRect().bottom;
    const creditsRect = creditsEl.getBoundingClientRect();
    const viewportBottom = window.innerHeight;
    const targetBottomRaw = Math.min(viewportBottom - PAGE_CONTENT_PADDING_PX, leftBottom);
    // Keep credits visible on-screen even after scrolling past the left-column bottom.
    const targetBottom = Math.max(creditsRect.height, targetBottomRaw);
    // Read the rendered offset; currentGap may be awaiting a React commit.
    const naturalTop = creditsRect.top - new DOMMatrixReadOnly(getComputedStyle(creditsEl).transform).m42;
    const desiredTop = targetBottom - creditsRect.height;
    const nextGap = Math.max(0, Math.round(desiredTop - naturalTop));
    if (Math.abs(nextGap - currentGap) > 1) {
      creditsFloatGapRef.current = nextGap;
      setCreditsFloatGapPx(nextGap);
    }
  }, [isStackedLayout]);

  useLayoutEffect(() => {
    measureToolbarMinWidths();
    let rafId = 0;
    const scheduleMeasure = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(measureToolbarMinWidths);
    };

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(scheduleMeasure) : null;
    if (presetToolbarSectionRef.current) ro?.observe(presetToolbarSectionRef.current);
    if (fillerToolbarSectionRef.current) ro?.observe(fillerToolbarSectionRef.current);
    // Counts, controls and committed filler values can change intrinsic width without resizing the section.
    const mo = new MutationObserver(scheduleMeasure);
    for (const el of [presetToolbarSectionRef.current, fillerToolbarSectionRef.current]) {
      if (el) mo.observe(el, { childList: true, subtree: true, characterData: true, attributeFilter: ["data-fit-value"] });
    }
    window.addEventListener("resize", scheduleMeasure);
    return () => {
      window.removeEventListener("resize", scheduleMeasure);
      ro?.disconnect();
      mo.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, [measureToolbarMinWidths, isStackedLayout, fillerUiVisibilityState]);

  useLayoutEffect(() => {
    recalcCreditsFloatGap();
    let rafId = 0;
    const schedule = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(recalcCreditsFloatGap);
    };
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
    if (layoutRootRef.current) ro?.observe(layoutRootRef.current);
    if (leftColumnRef.current) ro?.observe(leftColumnRef.current);
    if (creditsRef.current) ro?.observe(creditsRef.current);
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, { passive: true });
    return () => {
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule);
      ro?.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, [recalcCreditsFloatGap]);

  // Image-driven layout changes may fire no resize event; re-measure after key state changes.
  useLayoutEffect(() => {
    let r1 = 0, r2 = 0;
    r1 = requestAnimationFrame(() => {
      recalcCreditsFloatGap();
      r2 = requestAnimationFrame(recalcCreditsFloatGap);
    });
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
    };
  }, [
    recalcCreditsFloatGap,
    imageData,
    imageValid,
    paletteNotices.length,
    missingBlockCount,
    showNoFillerWarning,
    showNorthRowAlignmentInfo,
    colRangeEnabled,
    colStart,
    colEnd,
    colorTableMinWidthPx,
    buildMode,
  ]);

  const leftColumnMinWidthPx = useMemo(
    () => Math.max(colorTableMinWidthPx, presetToolbarMinWidthPx, fillerToolbarMinWidthPx),
    [colorTableMinWidthPx, presetToolbarMinWidthPx, fillerToolbarMinWidthPx],
  );

  useLayoutEffect(() => {
    const measure = () => {
      const root = layoutRootRef.current;
      if (!root) return;
      const rootStyle = getComputedStyle(root);
      const paddingInline =
        parseFloat(rootStyle.paddingLeft || "0") +
        parseFloat(rootStyle.paddingRight || "0");
      const availableWidth = root.clientWidth - paddingInline;
      const gap = parseFloat(rootStyle.columnGap || rootStyle.gap || "0") || LAYOUT_GAP_PX;
      const threshold = Math.ceil(leftColumnMinWidthPx + PREVIEW_PAGE_COLUMN_MIN_WIDTH_PX + gap);
      const stackCalc = availableWidth <= threshold;
      if (stackCalc !== isStackedLayout) setIsStackedLayout(stackCalc);
    };

    measure();
    let rafId = 0;
    const schedule = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(measure);
    };
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
    if (layoutRootRef.current) ro?.observe(layoutRootRef.current);
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("resize", schedule);
      ro?.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, [
    leftColumnMinWidthPx,
    isStackedLayout,
    colorTableMinWidthPx,
    presetToolbarMinWidthPx,
    fillerToolbarMinWidthPx,
    imageData,
    buildMode,
  ]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {copyPosition && (
        <div role="status" className="fixed z-[60] rounded border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md pointer-events-none whitespace-nowrap"
          style={{
            left: copyPosition.x,
            top: copyPosition.y,
            transform: `translate(${copyPosition.x > window.innerWidth / 2 ? "calc(-100% - 0.75rem)" : "0.75rem"}, ${copyPosition.y < 48 ? "0.75rem" : "calc(-100% - 0.75rem)"})`,
          }}>
          {messages.common.copied}
        </div>
      )}
      <header className="border-b border-border pl-[17px] pr-2 py-1.5 flex items-center justify-between bg-[hsl(var(--header-bg))]">
        <h1 className="text-lg font-bold text-primary">
          <button
            type="button"
            className="hover:underline decoration-dotted underline-offset-2"
            onClick={() => setShowSecretsDialog(true)}
            aria-keyshortcuts="Escape"
            title={messages.common.openSecretsSettings}
          >
            {messages.app.title}
          </button>
        </h1>
        <div className="flex items-center gap-1">
          <label
            className="relative flex h-7 w-14 items-center justify-start gap-1 rounded-md bg-secondary px-1.5 text-secondary-foreground hover:bg-muted focus-within:ring-1 focus-within:ring-primary transition-colors"
            title={messages.common.languageAriaLabel}
          >
            <Languages className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="text-xs tabular-nums">{localePreferenceDisplay}</span>
            <select
              value={localePreference}
              onChange={handleLocalePreferenceChange}
              aria-label={messages.common.languageAriaLabel}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            >
              <option value={LOCALE_BROWSER}>↻ {messages.common.languageBrowserOption}</option>
              {SUPPORTED_LOCALES.map(locale => (
                <option key={locale} value={locale}>
                  {getLocaleLabel(locale)}
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={() => setIsDark(toggleTheme())}
            className="h-7 w-7 rounded-md bg-secondary text-secondary-foreground hover:bg-muted transition-colors grid place-items-center"
            aria-label={messages.common.toggleThemeAriaLabel}
            title={messages.common.toggleThemeAriaLabel}
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>
      </header>

      <div
        ref={layoutRootRef}
        className={`flex gap-2 p-2 w-full ${
          isStackedLayout ? "flex-col" : "flex-row flex-wrap items-start"
        }`}
      >
        {/* LEFT COLUMN */}
        <div
          ref={leftColumnRef}
          className={isStackedLayout ? "contents" : "block flex-[3_1_0%] min-w-[var(--left-column-min-width)]"}
          style={{
            ["--color-table-min-width" as any]: `${colorTableMinWidthPx}px`,
            ["--left-column-min-width" as any]: `${leftColumnMinWidthPx}px`,
          }}
        >
          <div className={`${isStackedLayout ? "order-1" : ""} space-y-2`}>
          {/* Preset Manager */}
          <ToolbarPresetSettings
            toolbarRef={presetToolbarSectionRef}
            isStackedLayout={isStackedLayout}
            presets={presets}
            builtInPresetCount={BUILTIN_PRESET_NAMES.length}
            showCrubTechPreset={crubTechControlsActive2LayerSettings}
            activeIdx={activeIdx}
            selectPreset={selectPreset}
            activePresetBuiltinTooltip={activePresetBuiltinTooltip}
            presetDirty={presetDirty}
            sharePreset={sharePreset}
            presetPrimaryActionTitle={presetPrimaryActionTitle}
            deletePreset={deletePreset}
            createPreset={createPreset}
            showSupportModeSelector={showSupportModeSelector}
            supportMode={effectiveSupportMode}
            setSupportMode={setSupportMode}
            supportModeTooltip={supportModeTooltip}
            enableAllSupportOption={enableAllSupportOption}
            enableStepsSupportOption={enableStepsSupportOption}
            enableWaterSupportOption={enableWaterSupportOption}
            enableFragileSupportOption={enableFragileSupportOption}
            buildSettingsProps={toolbarBuildSettingsProps}
          />

          {/* Filler Block + Support + Shading Method */}
          <ToolbarFillerSettings
            growthCover={{ visible: fillerUiVisibilityState.growthCover, required: growthCoverRequirement === "required", block: growthCoverBlock,
              setBlock: value => setGrowthCoverBlock(sanitizeUserBlockEntry(value)), count: getRequiredFillerRoleCount(FillerRole.GrowthCover) }}
            toolbarRef={fillerToolbarSectionRef}
            isStackedLayout={isStackedLayout}
            hasImageData={!!displayImageData}
            crubTechIncludesSupport={effectiveSupportMode !== SupportMode.None}
            showSupportFillerInput={fillerUiVisibilityState.showSupportFillerInput}
            supportFillerBlock={supportFillerBlock}
            unsupportedScaffoldFiller={previewAnalysisDisplay.unsupportedScaffoldFiller && normalizeBlockId(effectiveSupportFillerBlock) === "scaffolding"}
            setSupportFillerBlock={setCommittedSupportFillerBlock}
            commitSupportFillerBlock={commitSupportFillerBlock}
            supportFillerDisabled={supportFillerDisabled}
            supportFillerRequiredCount={supportFillerRequiredCount}
            showShadeFillerInput={fillerUiVisibilityState.showShadeFillerInput}
            shadeFillerBlock={shadeFillerBlock}
            setShadeFillerBlock={setCommittedShadeFillerBlock}
            shadeFillerIsNorthRowOnly={shadeFillerIsNorthRowOnly}
            shadeFillerShadingDisabled={shadeFillerShadingDisabled}
            shadeFillerRequiredCount={shadeFillerRequiredCount}
            showShadeBreakableFillerInput={fillerUiVisibilityState.showShadeBreakableFillerInput}
            shadeBreakableFillerBlock={crubTechShadeBreakableFillerBlock}
            setShadeBreakableFillerBlock={setCommittedCrubTechShadeBreakableFillerBlock}
            shadeBreakableFillerShadingDisabled={crubTechShadeBreakableFillerShadingDisabled}
            shadeBreakableFillerRequiredCount={crubTechBreakableFillerRequiredCount}
            showShadePushableFillerInput={fillerUiVisibilityState.showShadePushableFillerInput}
            shadePushableFillerBlock={crubTechShadePushableFillerBlock}
            setShadePushableFillerBlock={setCommittedCrubTechShadePushableFillerBlock}
            shadePushableFillerShadingDisabled={crubTechShadePushableFillerShadingDisabled}
            shadePushableFillerRequiredCount={crubTechPushableFillerRequiredCount}
            showLateFillerInput={fillerUiVisibilityState.showLateFillerInput}
            suppress2LayerLateFillerBlock={suppress2LayerLateFillerBlock}
            setSuppress2LayerLateFillerBlock={setCommittedSuppress2LayerLateFillerBlock}
            lateFillerShadingDisabled={lateFillerShadingDisabled}
            lateFillerRequiredCount={lateFillerRequiredCount}
            showDominateVoidFillerInput={fillerUiVisibilityState.showDominateVoidFillerInput}
            dominateVoidFillerBlock={dominateVoidFillerBlock}
            setDominateVoidFillerBlock={setCommittedDominateVoidFillerBlock}
            dominateVoidFillerShadingDisabled={dominateVoidFillerShadingDisabled}
            dominateVoidFillerRequiredCount={dominateVoidFillerRequiredCount}
            showRecessiveVoidFillerInput={fillerUiVisibilityState.showRecessiveVoidFillerInput}
            recessiveVoidFillerBlock={recessiveVoidFillerBlock}
            setRecessiveVoidFillerBlock={setCommittedRecessiveVoidFillerBlock}
            recessiveVoidFillerShadingDisabled={recessiveVoidFillerShadingDisabled}
            recessiveVoidFillerRequiredCount={recessiveVoidFillerRequiredCount}
            formatRequiredCount={formatRequiredCount}
          />
          </div>

          <div className={`${isStackedLayout ? "order-3" : "mt-2"} space-y-2`}>
          {/* Color → Block */}
          <PanelColorBlockTable
            minecraftVersion={minecraftVersion}
            isStackedLayout={isStackedLayout}
            imageValid={colorTableDisplayState.imageValid}
            restrictToPresetColors={allowedColors !== undefined}
            belowPlatformWater={effectiveBelowPlatformWater}
            hasRequiredCol={colorTableDisplayState.hasRequiredCol}
            showUsageInfo={colorTableDisplayState.showUsageInfo}
            showIds={showIds}
            setShowIds={setShowIds}
            showNames={showNames}
            setShowNames={setShowNames}
            showOptions={showOptions}
            setShowOptions={setShowOptions}
            showStacks={showStacks}
            setShowStacks={setShowStacks}
            showMaxPerSplit={showMaxPerSplit}
            setShowMaxPerSplit={setShowMaxPerSplit}
            showMaxPerSplitOption={showMaxPerSplitOption}
            blockDisplayMode={blockDisplayMode}
            setBlockDisplayMode={setBlockDisplayMode}
            blockColExpanded={blockColExpanded}
            setBlockColExpanded={setBlockColExpanded}
            sortKey={sortKey}
            setSortKey={setSortKey}
            sortDir={sortDir}
            setSortDir={setSortDir}
            showUnusedColors={showUnusedColors}
            setShowUnusedColors={setShowUnusedColors}
            showTransparentRow={effectiveShowTransparentRow}
            showExcludedBlocks={showExcludedBlocks}
            columnOrder={columnOrder}
            setColumnOrder={setColumnOrder}
            selectedBlocks={effectiveSelectedBlocks}
            customBlocksByBase={customBlocksByBase}
            usedShadesByColorKey={colorTableDisplayState.usedShadesByColorKey}
            shadeCountsByColorKey={colorTableDisplayState.shadeCountsByColorKey}
            sortColorCounts={colorTableDisplayState.sortColorCounts}
            displayColorCounts={materialCountsDisplayView.colorCounts}
            formatRequiredCount={formatRequiredCount}
            missingColorKeys={colorTableDisplayState.missingColorKeys}
            onUpdateBlock={updateBlock}
            onCopyColorToClipboard={copyColorToClipboard}
            onLayoutChange={handleColorTableLayoutChange}
            onMinWidthChange={handleColorTableMinWidthChange}
          />

          <PanelCustomColors
            isStackedLayout={isStackedLayout}
            customColors={customColors}
            selectedBlocksCustom={selectedBlocksCustom}
            selectedBlocks={effectiveSelectedBlocks}
            columnOrder={columnOrder}
            blockColumnWidthPx={colorTableLayout.blockWidthPx}
            requiredColumnWidthPx={colorTableLayout.requiredWidthPx}
            blockColumnExpanded={colorTableLayout.blockExpanded}
            blockDisplayMode={blockDisplayMode}
            sortKey={sortKey}
            sortDir={sortDir}
            customMode={customMode}
            setCustomMode={setCustomMode}
            newCustom={newCustom}
            onCustomChannelChange={handleCustomChannelChange}
            onCustomBlockChange={handleCustomBlockChange}
            onCustomBlockCommit={commitCustomBlockDraft}
            addCustomColor={addCustomColor}
            onUpdateBlock={updateBlock}
            onSelectCustomBlock={handleSelectCustomBlock}
            onRemoveCustomBlock={handleRemoveCustomBlock}
            onCopyColorToClipboard={copyColorToClipboard}
            sortColorCounts={colorTableDisplayState.sortColorCounts}
            displayColorCounts={materialCountsDisplayView.colorCounts}
            formatRequiredCount={formatRequiredCount}
            usedShadesByColorKey={colorTableDisplayState.usedShadesByColorKey}
            shadeCountsByColorKey={colorTableDisplayState.shadeCountsByColorKey}
            missingColorKeys={colorTableDisplayState.missingColorKeys}
            imageValid={colorTableDisplayState.imageValid}
            hasRequiredCol={colorTableDisplayState.hasRequiredCol}
            showIds={showIds}
            showNames={showNames}
            showOptions={showOptions}
          />
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div
          className={
            isStackedLayout
              ? "contents"
              : "flex-[1_1_0%] flex flex-col"
          }
          style={isStackedLayout ? undefined : { minWidth: PREVIEW_PAGE_COLUMN_MIN_WIDTH_PX, maxWidth: PREVIEW_PAGE_COLUMN_MAX_WIDTH_CSS }}
        >
          <div className={isStackedLayout ? "order-2" : ""}>
            <PanelImagePreview
              fileRef={fileRef}
              imageData={displayImageData}
              originalImageDimensions={imageData}
              previewPixelReplacements={previewPixelReplacements}
              previewVisiblePixelMask={previewVisiblePixelMask}
              imageName={hideUploadedPreview ? "" : imageName}
              onCopyHash={copyTextToClipboard}
              reserveMapHash={showMapArtHash && !!displayImageData}
              hashGrids={showMapArtHash && imageValid && displayImageData && !isParsingImage && pendingIncomingTileCount === null
                && mapHashGrids.length ? mapHashGrids : null}
              handleFile={handleFile}
              canCopyImageShareUrl={canCopyImageShareUrl}
              copyImageShareUrl={copyImageShareUrl}
              showVsFillersInPreview={showVsFillersInPreview}
              setShowVsFillersInPreview={setShowVsFillersInPreview}
              paletteNotices={paletteNotices}
              onResolveInvalidDimensions={setInvalidDimensionsStrategyOverride}
              onSelectSupport={setCommittedSupportFillerBlock}
              autoPickSupports={autoPickSupports}
              setAutoPickSupports={setAutoPickSupports}
              supportModeFix={{ select: setSupportMode, fragile: enableFragileSupportOption, all: enableAllSupportOption }}
              onResolveInvalidColors={imageData && !decodedColorGrid ? setInvalidColorsPaletteOverride : undefined}
              inputColorsPalette={effectiveInvalidColorsPalette}
              inputPaletteEquivalence={inputPaletteEquivalence}
              fullInputPalette={fullInputPalette}
              hasPresetColors={hasPresetColors}
              imageValid={imageValid}
              usesIceForWater={usesIceForWater}
              clearImage={clearImage}
              handleConvertAndDownload={handleConvertAndDownload}
              showLayerSplitButton={crubTechControlsActive2LayerSettings}
              handleLayerSplitConvertAndDownload={handleLayerSplitConvertAndDownload}
              layerSplitButtonLabel={layerSplitGenerateButtonLabel}
              converting={converting}
              generateButtonLabel={generateButtonLabel}
              joinedExportSettings={effectiveSelectedTileCount > 1 && !isSuppressBuildMode(effectiveBuildMode) ? {
                enabled: combinesSelection,
                eligible: !markSuppressLoadSpotsInSchematic && !!joinedSelection,
                setEnabled: setJoinTiles, height: joinedExport ? schematicHeight : null,
                hasTransparency: joinedExport?.hasTransparency ?? false,
              } : undefined}
              busy={previewBusy || holdResolvedMaterialUi || staleCombine}
              busyText={previewStatusText}
              {...previewAnalysisDisplay}
              showRangeControls={showPreviewRangeControls}
              showWestEastSlopeControls={showWestEastSlopeControls}
              westEastSlopeEnabled={westEastSlopeEnabled}
              setWestEastSlopeEnabled={setWestEastSlopeEnabled}
              westEastSlopeRun={westEastSlopeRun}
              setWestEastSlopeRun={setWestEastSlopeRun}
              westEastSlopeRise={westEastSlopeRise}
              setWestEastSlopeRise={setWestEastSlopeRise}
              showTileSelection={showTileSelection}
              tileRows={tileRows}
              tileCols={tileCols}
              selectedTileIndices={selectedTileIndexSet}
              onTileSelection={handleTileSelection}
              colRangeEnabled={colRangeEnabled}
              setColRangeEnabled={setColRangeEnabled}
              isStepRangeMode={isStepRangeMode}
              isRowRangeMode={isRowRangeMode}
              colStart={colStart}
              colEnd={colEnd}
              maxRangeIndex={maxRangeIndex}
              colStartRef={colStartRef}
              colEndRef={colEndRef}
              setColStart={setColStart}
              setColEnd={setColEnd}
            />
          </div>

          <PanelCredits
            creditsRef={creditsRef}
            isStackedLayout={isStackedLayout}
            creditsFloatGapPx={creditsFloatGapPx}
          />
        </div>
      </div>
      {pendingBlockSelection?.preset === preset && pendingBlockSelection.version === minecraftVersion && (
        <PresetFallbackDialog
          preferred={preset.selectedBlocks[pendingBlockSelection.id]}
          block={pendingBlockSelection.block}
          colorId={pendingBlockSelection.id}
          onClose={() => setPendingBlockSelection(null)}
          onSelect={action => {
            updateBlock(pendingBlockSelection.id, pendingBlockSelection.block, action);
            setPendingBlockSelection(null);
          }}
        />
      )}
      <SecretsSettingsDialog
        open={showSecretsDialog}
        onClose={() => setShowSecretsDialog(false)}
        showTransparentRow={effectiveShowTransparentRow}
        setShowTransparentRow={setShowTransparentRow}
        showTransparentRowDisabled={crubTechControlsActive2LayerSettings}
        showExcludedBlocks={showExcludedBlocks}
        setShowExcludedBlocks={setShowExcludedBlocks}
        showMapArtHash={showMapArtHash}
        setShowMapArtHash={setShowMapArtHash}
        collapseDuplicateNbtPaletteStates={collapseDuplicateNbtPaletteStates}
        setCollapseDuplicateNbtPaletteStates={setCollapseDuplicateNbtPaletteStates}
        forceXZ128={effectiveForceXZ128}
        setForceXZ128={setForceXZ128}
        forceXZ128Disabled={crubTechControlsActive2LayerSettings}
        forceZ129={effectiveForceZ129}
        setForceZ129={setForceZ129}
        forceZ129Disabled={crubTechControlsActive2LayerSettings}
        applySupportFloorYs={supportFloorLocked ? effectiveApplySupportFloorYs : applySupportFloorYs}
        setApplySupportFloorYs={setApplySupportFloorYs}
        applySupportFloorYsDisabled={supportFloorLocked}
        belowPlatformWater={effectiveBelowPlatformWater}
        setBelowPlatformWater={setBelowPlatformWater}
        belowPlatformWaterDisabled={crubTechControlsActive2LayerSettings || combinesSelection}
        skipEmptySuppressSteps={skipEmptySuppressSteps && !activeKeepSuppressExtras}
        setSkipEmptySuppressSteps={setSkipEmptySuppressSteps}
        skipEmptySuppressStepsDisabled={activeKeepSuppressExtras}
        minSuppressStepOffset={minSuppressStepOffset}
        setMinSuppressStepOffset={setMinSuppressStepOffset}
        uniformSuppressStepSpacing={uniformSuppressStepSpacing}
        setUniformSuppressStepSpacing={setUniformSuppressStepSpacing}
        suppressStepSpacingDisabled={!isSuppressStepsBuildMode(buildMode)}
        showAlignmentReminder={showAlignmentReminder}
        setShowAlignmentReminder={setShowAlignmentReminder}
        showNooblineWarnings={showNooblineWarnings}
        setShowNooblineWarnings={setShowNooblineWarnings}
        showVsFillerWarnings={showVsFillerWarnings}
        setShowVsFillerWarnings={setShowVsFillerWarnings}
        showLiftSupportNotice={showLiftSupportNotice}
        setShowLiftSupportNotice={setShowLiftSupportNotice}
        showFlatNbtSuppressStepModes={showFlatNbtSuppressStepModes}
        setShowFlatNbtSuppressStepModes={setShowFlatNbtSuppressStepModes}
        mixedStepReachableTop={mixedStepReachableTop}
        setMixedStepReachableTop={setMixedStepReachableTop}
        maxStepColorBlockLift={maxStepColorBlockLift}
        setMaxStepColorBlockLift={setMaxStepColorBlockLift}
        markSuppressLoadSpotsInSchematic={markSuppressLoadSpotsInSchematic}
        setMarkSuppressLoadSpotsInSchematic={setMarkSuppressLoadSpotsInSchematic}
        suppressLoadSpotMarkerBlock={suppressLoadSpotMarkerBlock}
        setSuppressLoadSpotMarkerBlock={setSuppressLoadSpotMarkerBlock}
        autoScalePixelArt={autoScalePixelArt}
        setAutoScalePixelArt={setAutoScalePixelArt}
        pixelArtScaleMode={pixelArtScaleMode}
        setPixelArtScaleMode={setPixelArtScaleMode}
        autoFixInvalidDimensions={autoFixInvalidDimensions}
        setAutoFixInvalidDimensions={handleAutoFixInvalidDimensionsChange}
        invalidDimensionsStrategy={invalidDimensionsStrategy}
        setInvalidDimensionsStrategy={handleInvalidDimensionsStrategyChange}
        autoFixInvalidColors={autoFixInvalidColors}
        setAutoFixInvalidColors={handleAutoFixInvalidColorsChange}
        invalidColorsPalette={invalidColorsPalette}
        setInvalidColorsPalette={handleInvalidColorsPaletteChange}
        hasPresetColors={hasPresetColors}
        minecraftVersion={minecraftVersion}
        setMinecraftVersion={changeMinecraftVersion}
      />
    </div>
  );
};

// Callers:
// - src/main.tsx
export default Index;
