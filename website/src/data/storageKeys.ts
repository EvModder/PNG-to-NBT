/**
 * Public API:
 * - STORAGE_KEYS
 *
 * Callers:
 * - src/Index.tsx
 * - src/lib/codecPreset.ts
 * - src/lib/messages.ts
 * - src/lib/theme.ts
 */
// Callers:
// - src/Index.tsx
// - src/lib/codecPreset.ts
// - src/lib/messages.ts
// - src/lib/theme.ts
export const STORAGE_KEYS = {
  presets: "mapart_presets",
  theme: "mapart_theme",
  language: "mapart_language",

  activePreset: "mapart_active_preset",
  supportFiller: "mapart_support_filler",
  growthCover: "mapart_growth_cover",
  shadeFiller: "mapart_shade_filler",
  crubTechShadeBreakableFiller: "mapart_crubtech_shade_breakable_filler",
  crubTechShadePushableFiller: "mapart_crubtech_shade_pushable_filler",
  suppress2LayerLateFiller: "mapart_suppress_2layer_late_filler",
  dominateVoidFiller: "mapart_dominate_void_filler",
  recessiveVoidFiller: "mapart_recessive_void_filler",
  buildMode: "mapart_build_mode",
  supportMode: "mapart_support_mode",
  suppressStepDirection: "mapart_suppress_step_direction",
  suppressCenterOut: "mapart_suppress_center_out",
  vsFillerLoadSpotDirection: "mapart_vs_filler_load_spot_direction",
  partyMinHeight: "mapart_party_min_height",
  paletteSeed: "mapart_palette_seed",
  layerGap: "mapart_layer_gap",
  suppress2LayerLatePairsGap: "mapart_suppress_2layer_late_pairs_gap",
  crubTech: "mapart_crubtech",
  mixSteps: "mapart_mix_steps",
  keepSuppressExtras: "mapart_keep_suppress_extras",
  lightWaterDrop: "mapart_light_water_drop",
  flatWaterDrop: "mapart_flat_water_drop",
  darkWaterDrop: "mapart_dark_water_drop",
  buildAtWorldMinY: "mapart_build_at_world_min_y",
  showVsFillersInPreview: "mapart_show_vs_fillers_in_preview",
  showIds: "mapart_show_ids",
  showNames: "mapart_show_names",
  showOptions: "mapart_show_options",
  blockDisplayMode: "mapart_block_display_mode",
  blockColExpanded: "mapart_block_column_expanded",
  sortKey: "mapart_sort_key",
  sortDir: "mapart_sort_dir",
  showStacks: "mapart_show_stacks",
  maxPerSplit: "mapart_max_per_split",
  joinTiles: "mapart_join_tiles",
  columnOrder: "mapart_column_order",
  showTransparentRow: "mapart_secret_show_transparent_row",
  showExcludedBlocks: "mapart_secret_show_excluded_blocks",
  showMapArtHash: "mapart_secret_show_map_art_hash",
  collapseDuplicateNbtPaletteStates: "mapart_secret_collapse_duplicate_nbt_palette_states",
  forceXZ128: "mapart_secret_force_xz128",
  forceZ129: "mapart_secret_force_z129",
  applySupportFloorYs: "mapart_secret_apply_support_floor_ys",
  belowPlatformWater: "mapart_secret_below_platform_water",
  skipEmptySuppressSteps: "mapart_secret_skip_empty_suppress_steps",
  minSuppressStepOffset: "mapart_secret_min_suppress_step_offset",
  uniformSuppressStepSpacing: "mapart_secret_uniform_suppress_step_spacing",
  showAlignmentReminder: "mapart_secret_show_alignment_reminder",
  showNooblineWarnings: "mapart_secret_show_noobline_warnings",
  showVsFillerWarnings: "mapart_secret_show_vs_filler_warnings",
  showLiftSupportNotice: "mapart_secret_show_lift_support_notice",
  showFlatNbtSuppressStepModes: "mapart_secret_show_flat_nbt_suppress_step_modes",
  mixedStepReachableTop: "mapart_secret_mixed_step_reachable_top",
  maxStepColorBlockLift: "mapart_secret_max_step_color_block_lift",
  markSuppressLoadSpotsInSchematic: "mapart_secret_mark_suppress_load_spots_in_schematic",
  suppressLoadSpotMarkerBlock: "mapart_secret_suppress_load_spot_marker_block",
  autoScalePixelArt: "mapart_secret_auto_scale_pixel_art",
  pixelArtScaleMode: "mapart_secret_pixel_art_scale_mode",
  autoFixInvalidDimensions: "mapart_secret_auto_fix_invalid_dimensions",
  invalidDimensionsStrategy: "mapart_secret_invalid_dimensions_strategy",
  autoFixInvalidColors: "mapart_secret_auto_fix_invalid_colors",
  invalidColorsPalette: "mapart_secret_invalid_colors_palette",
  minecraftVersion: "mapart_secret_minecraft_version",
} as const;
