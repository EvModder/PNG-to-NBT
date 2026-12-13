/**
 * Public API:
 * - DEFAULT_*
 * - MAX_STEP_COLOR_BLOCK_LIFT
 * - MIXED_STEP_REACHABLE_TOP
 * - SUPPRESS_STEP_LIMITS
 * - PIXEL_ART_SCALE_MODE_OPTIONS
 * - PixelArtScaleMode
 * - INVALID_DIMENSIONS_STRATEGY_OPTIONS
 * - InvalidDimensionsStrategy
 * - InvalidDimensionsMode
 * - INVALID_COLORS_PALETTE_OPTIONS
 * - InvalidColorsPalette
 * - SUPPRESS_LOAD_SPOT_MARKER_BLOCK_OPTIONS
 * - SuppressLoadSpotMarkerBlock
 * - MAX_WATER_DROP
 * - DROP_IMAGE_ANYWHERE
 * - WEST_EAST_SLOPE_LIMITS
 * - TWO_LAYER_LIMITS
 *
 * Callers:
 * - src/Index.tsx
 * - src/api/generateTile.ts
 * - src/components/ImageColorNotice.tsx
 * - src/components/PanelImagePreview.tsx
 * - src/components/SecretsSettingsDialog.tsx
 * - src/components/ToolbarBuildSettings.tsx
 * - src/components/ToolbarFillerSettings.tsx
 * - src/lib/blockSupport.ts
 * - src/lib/colorGridParsing.ts
 * - src/lib/environmentalSupport.ts
 * - src/lib/fillerRules.ts
 * - src/lib/generationPolicy.ts
 * - src/lib/messages.ts
 * - src/lib/minecraftVersion.ts
 * - src/lib/mixedStepHeights.ts
 * - src/lib/nbtExport.ts
 * - src/lib/pixelArtScaling.ts
 * - src/lib/placementWarnings.ts
 * - src/lib/previewImageEdits.ts
 * - src/lib/shapeAnalysis.ts
 * - src/lib/shapeModel.ts
 * - src/lib/suppressLoadMarkers.ts
 * - src/utils/colorTableLayout.ts
 */
import type { MinecraftVersion } from "@/data/minecraftVersions";
import { BuildMode, SuppressStepDirection } from "@/types/conversion";
import { SupportMode, type BlockDisplayMode, type ColumnId, type SortDir, type SortKey } from "@/types/ui";

// Callers:
// - src/Index.tsx
// - src/api/generateTile.ts
// - src/components/ToolbarFillerSettings.tsx
// - src/lib/blockSupport.ts
// - src/lib/environmentalSupport.ts
// - src/lib/fillerRules.ts
// - src/lib/mixedStepHeights.ts
// - src/lib/placementWarnings.ts
// - src/lib/shapeModel.ts
export const DEFAULT_ACTIVE_PRESET_NAME = "Fullblock";
export const DEFAULT_SUPPORT_FILLER_BLOCK = "cobblestone";
export const DEFAULT_GROWTH_COVER_BLOCK = "tripwire";
export const DEFAULT_CORAL_SUPPORT_BLOCK = "mangrove_roots[waterlogged=true]";
export const DEFAULT_EXPOSED_WATER_SIDE_SUPPORT_BLOCK = "glass";
export const DEFAULT_SHADE_FILLER_BLOCK = "resin_block";
export const DEFAULT_CRUBTECH_SHADE_BREAKABLE_FILLER_BLOCK = "moss_block";
export const DEFAULT_CRUBTECH_SHADE_PUSHABLE_FILLER_BLOCK = "resin_block";
export const DEFAULT_SUPPRESS_2LAYER_LATE_FILLER_BLOCK = "resin_block";
export const DEFAULT_DOMINATE_VOID_SHADE_FILLER_BLOCK = "slime_block";
export const DEFAULT_RECESSIVE_VOID_SHADE_FILLER_BLOCK = "resin_block";

// Callers:
// - src/lib/nbtExport.ts
export const DEFAULT_NBT_AUTHOR = "evmodder.net/PNG-to-NBT";

// Callers:
// - src/Index.tsx
// - src/api/generateTile.ts
// - src/lib/generationPolicy.ts
// - src/lib/nbtExport.ts
// - src/lib/suppressLoadMarkers.ts
export const DEFAULT_BUILD_MODE = BuildMode.StaircaseGroup;
export const DEFAULT_SUPPORT_MODE = SupportMode.None;
export const DEFAULT_SUPPRESS_STEP_DIRECTION = SuppressStepDirection.EastToWest;
export const DEFAULT_SUPPRESS_CENTER_OUT = false;
export const DEFAULT_VS_FILLER_LOAD_DIRECTION = SuppressStepDirection.NorthToSouth;
export const DEFAULT_PARTY_MIN_HEIGHT = false;
export const DEFAULT_PALETTE_SEED = false;
export const DEFAULT_LAYER_GAP = 5;
export const DEFAULT_SUPPRESS_2LAYER_LATE_PAIRS_GAP = 1;
export const DEFAULT_CRUBTECH_LAYER_GAP = 14;
export const DEFAULT_CRUBTECH_LATE_PAIRS_GAP = 10;
export const DEFAULT_CRUBTECH = false;
export const DEFAULT_MIX_STEPS = true;
export const DEFAULT_KEEP_SUPPRESS_EXTRAS = false;
export const DEFAULT_LIGHT_WATER_DROP = 0;
export const DEFAULT_FLAT_WATER_DROP = 2;
export const DEFAULT_DARK_WATER_DROP = 4;
export const DEFAULT_CRUBTECH_LIGHT_WATER_DROP = 7;
export const DEFAULT_CRUBTECH_FLAT_WATER_DROP = 14;
export const DEFAULT_CRUBTECH_DARK_WATER_DROP = 24;
export const DEFAULT_BUILD_AT_WORLD_MIN_Y = true;
export const DEFAULT_WEST_EAST_SLOPE_ENABLED = false;
// Maximum distance between drops for a water-flush platform.
export const DEFAULT_WEST_EAST_SLOPE_RUN = 7;
export const DEFAULT_WEST_EAST_SLOPE_RISE = 0;

// Callers:
// - src/Index.tsx
// - src/api/generateTile.ts
// - src/components/PanelImagePreview.tsx
// - src/components/SecretsSettingsDialog.tsx
// - src/components/ToolbarBuildSettings.tsx
// - src/lib/generationPolicy.ts
export const TWO_LAYER_LIMITS = { maxLayerGap: 99, maxLatePairsGap: 99 } as const;
export const MAX_WATER_DROP = 64;
// A run stays inside one map.
export const WEST_EAST_SLOPE_LIMITS = { minRun: 1, maxRun: 127, maxRise: 128 } as const;
export const SUPPRESS_STEP_LIMITS = { minOffset: 1, maxOffset: 20, maxLift: 10 } as const;

// Callers:
// - src/Index.tsx
// - src/utils/colorTableLayout.ts
export const DEFAULT_SHOW_VS_FILLERS_IN_PREVIEW = false;
export const DEFAULT_SHOW_IDS = false;
export const DEFAULT_SHOW_NAMES = false;
export const DEFAULT_SHOW_OPTIONS = false;
export const DEFAULT_BLOCK_DISPLAY_MODE: BlockDisplayMode = "textures";
export const DEFAULT_BLOCK_COLUMN_EXPANDED = true;
export const DEFAULT_SORT_KEY: SortKey = "default";
export const DEFAULT_SORT_DIR: SortDir = "asc";
export const DEFAULT_MC_UNITS = true;
export const DEFAULT_MAX_PER_SPLIT = true;
export const DEFAULT_JOIN_TILES = false;
export const DEFAULT_COLUMN_ORDER: ColumnId[] = ["clr", "id", "name", "block", "options", "required"];

// Callers:
// - src/Index.tsx
// - src/api/generateTile.ts
// - src/components/SecretsSettingsDialog.tsx
// - src/lib/mixedStepHeights.ts
// - src/lib/suppressLoadMarkers.ts
export const DEFAULT_SHOW_TRANSPARENT_ROW = false;
export const DEFAULT_SHOW_EXCLUDED_BLOCKS = false;
export const DEFAULT_SHOW_MAP_ART_HASH = false;
export const DEFAULT_COLLAPSE_DUPLICATE_NBT_PALETTE_STATES = true;
export const DEFAULT_FORCE_XZ128 = true;
export const DEFAULT_FORCE_Z129 = false;
export const DEFAULT_APPLY_SUPPORT_FLOOR_YS = true;
export const DEFAULT_BELOW_PLATFORM_WATER = false;
export const DEFAULT_SKIP_EMPTY_SUPPRESS_STEPS = true;
export const DEFAULT_MIN_SUPPRESS_STEP_OFFSET = 1;
export const DEFAULT_UNIFORM_SUPPRESS_STEP_SPACING = true;
export const DEFAULT_SHOW_ALIGNMENT_REMINDER = true;
export const DEFAULT_SHOW_NOOBLINE_WARNINGS = true;
export const DEFAULT_SHOW_VS_FILLER_WARNINGS = true;
export const DEFAULT_SHOW_LIFT_SUPPORT_NOTICE = false;
export const DEFAULT_SHOW_FLAT_NBT_SUPPRESS_STEP_MODES = false;
// Keep raised blocks one-jump-reachable; requires Fragile support and an assumed floor.
export const MIXED_STEP_REACHABLE_TOP = false;
// Experimental E/W land-height cap (0-10).
// At 0, colors stay on the floor and shaders may reach +1.
// Positive caps apply to both; water is unchanged.
export const MAX_STEP_COLOR_BLOCK_LIFT: number = 0;
export const DEFAULT_MARK_SUPPRESS_LOAD_SPOTS_IN_SCHEMATIC = false;
export const SUPPRESS_LOAD_SPOT_MARKER_BLOCK_OPTIONS = ["jigsaw", "barrier"] as const;
export type SuppressLoadSpotMarkerBlock = typeof SUPPRESS_LOAD_SPOT_MARKER_BLOCK_OPTIONS[number];
export const DEFAULT_SUPPRESS_LOAD_SPOT_MARKER_BLOCK: SuppressLoadSpotMarkerBlock = "jigsaw";

// Callers:
// - src/Index.tsx
export const DEFAULT_SWITCH_TO_SUPPRESS_CHECKER_IF_CONTAINS_VOID_SHADOWS = false;

// Callers:
// - src/Index.tsx
export const DROP_IMAGE_ANYWHERE: boolean = true;

// Callers:
// - src/Index.tsx
// - src/components/SecretsSettingsDialog.tsx
// - src/lib/pixelArtScaling.ts
export const DEFAULT_AUTO_SCALE_PIXEL_ART = true;
export const PIXEL_ART_SCALE_MODE_OPTIONS = ["upscale", "downscale", "both"] as const;
export type PixelArtScaleMode = typeof PIXEL_ART_SCALE_MODE_OPTIONS[number];
export const DEFAULT_PIXEL_ART_SCALE_MODE: PixelArtScaleMode = "downscale";

// Callers:
// - src/Index.tsx
// - src/components/PanelImagePreview.tsx
// - src/components/SecretsSettingsDialog.tsx
// - src/lib/colorGridParsing.ts
export const DEFAULT_AUTO_FIX_INVALID_DIMENSIONS = false;
export const INVALID_DIMENSIONS_STRATEGY_OPTIONS = ["crop", "pad"] as const;
export type InvalidDimensionsStrategy = typeof INVALID_DIMENSIONS_STRATEGY_OPTIONS[number];
// What the parser is asked to do: a strategy when auto-fix is on, otherwise reject.
export type InvalidDimensionsMode = InvalidDimensionsStrategy | "reject";
export const DEFAULT_INVALID_DIMENSIONS_STRATEGY: InvalidDimensionsStrategy = "crop";

// Callers:
// - src/Index.tsx
// - src/components/ImageColorNotice.tsx
// - src/components/PanelImagePreview.tsx
// - src/components/SecretsSettingsDialog.tsx
// - src/lib/messages.ts
export const DEFAULT_AUTO_FIX_INVALID_COLORS = false;
export const INVALID_COLORS_PALETTE_OPTIONS = ["full", "current", "current-flat"] as const;
export type InvalidColorsPalette = typeof INVALID_COLORS_PALETTE_OPTIONS[number];
export const DEFAULT_INVALID_COLORS_PALETTE: InvalidColorsPalette = "full";

// Callers:
// - src/Index.tsx
// - src/api/generateTile.ts
// - src/lib/blockSupport.ts
// - src/lib/minecraftVersion.ts
// - src/lib/mixedStepHeights.ts
// - src/lib/nbtExport.ts
// - src/lib/placementWarnings.ts
// - src/lib/previewImageEdits.ts
// - src/lib/shapeAnalysis.ts
// 26.3 changed the NBT block-state format; prefer compatibility with older loaders.
export const DEFAULT_MINECRAFT_VERSION: MinecraftVersion = "26.2";
