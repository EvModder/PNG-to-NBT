/**
 * Public API:
 * - Shade
 * - SHADE_MULTIPLIERS
 * - TRANSPARENCY_BASE_INDEX
 * - WATER_BASE_INDEX
 * - BASE_COLORS
 *
 * Callers:
 * - src/Index.tsx
 * - src/api/generateTile.ts
 * - src/components/ColorSwatch.tsx
 * - src/components/PanelColorBlockTable.tsx
 * - src/components/PanelCustomColors.tsx
 * - src/components/ToolbarBuildSettings.tsx
 * - src/data/colorSortOrder.ts
 * - src/data/mapColorsExcluded.ts
 * - src/data/presets.ts
 * - src/lib/blockId.ts
 * - src/lib/codecColorGrid.ts
 * - src/lib/codecPresetLegacy.ts
 * - src/lib/colorGridAnalysis.ts
 * - src/lib/colorGridParsingCore.ts
 * - src/lib/fillerRules.ts
 * - src/lib/generationPolicy.ts
 * - src/lib/minecraftVersion.ts
 * - src/lib/mixedStepHeights.ts
 * - src/lib/nbtExport.ts
 * - src/lib/placementWarnings.ts
 * - src/lib/presetFallbacks.ts
 * - src/lib/previewImageEdits.ts
 * - src/lib/shapeAnalysis.ts
 * - src/lib/suppressLoadMarkers.ts
 * - src/utils/color.ts
 * - src/utils/colorTableLayout.ts
 * - src/utils/conversion.ts
 * - src/utils/customColors.ts
 */
// Callers:
// - src/Index.tsx
// - src/components/ColorSwatch.tsx
// - src/components/PanelColorBlockTable.tsx
// - src/components/PanelCustomColors.tsx
// - src/components/ToolbarBuildSettings.tsx
// - src/lib/nbtExport.ts
export { Shade } from "@/types/color";
import type { ColorRgbBase } from "@/types/color";

/* Intentional omission policy (enforced/audited by `bun run audit:mapcolors`):
 * - Unobtainable blocks intentionally excluded from the default list:
 *   - `command_block`, `chain_command_block`, `repeating_command_block`
 *   - `jigsaw`, `structure_block`
 *   - `end_portal`, `reinforced_deepslate`,
 *   - `spawner`, `trial_spawner`, `vault`
 *   - `barrier`, `structure_void`, `light`
 *   - `bedrock`
 *   - `budding_amethyst`
 *   - `infested_*`
 * - Obtainable blocks intentionally excluded from the default list:
 *   - `dragon_egg`, `nether_portal`, `hopper`, `cauldron`, `farmland`, `dirt_path`, `lily_pad`, `shulker_box`, `end_portal_frame`
 *   - `grindstone`, `brewing_stand`, `heavy_core`
 *   - `.*_head` and `.*_skull`
 *   - `.*_stairs`, `.*_slab`
 *   - `.*_shulker_box`, except `purple_shulker_box`
 *   - `.*_button`
 *   - `.*_wall`
 *   - `.*_fence`
 *   - `.*_fence_gate`
 *   - `.*_trapdoor`
 *   - `.*_sign`
 *   - `.*_stained_glass_pane`
 *   - `.*lightning_rod`
 *   - Copper bulbs/chests/statues, including stable variants.
 *   - Rails, lever, torches, redstone wire, repeaters and comparators (require support).
 *   - Conventional one-block flowers other than poppy (all share plant map color).
 * - Doors, banners and potted plants are omitted entirely.
 * - Sniffer eggs are omitted entirely: scheduled hatching continues without support or light.
 * - Wall- or ceiling-only attachments are omitted entirely, even from excluded options.
 * - Weathering copper is also omitted entirely unless waxed or fully oxidized; ores, raw copper and torches do not oxidize.
 * - State-specific entries are used where one block ID can map to multiple map colors
 * depending on state (for example, `*_log[axis=x]` vs `*_log`).
 * - Twisting vines use `age=25` (sheared) to prevent natural growth from changing shading.
 * - Chorus blocks are hidden; flowers use `age=5` (dead) to prevent growth in pasted schematics.
 * - Saplings need growth-blocking covers; living coral needs waterlogged support below.
 *   Both are hidden by default. Exports add environmental blocks; assumed platforms remain user-provided.
 * - Bamboo stems are omitted; only covered bamboo saplings are offered.
 * - Upright icicles use `attached=true` to match floor placement; a single supported icicle neither grows nor melts.
 */
// Callers:
// - src/utils/color.ts
export const SHADE_MULTIPLIERS = [180, 220, 255, 135] as const;

// Callers:
// - src/Index.tsx
// - src/components/PanelColorBlockTable.tsx
// - src/lib/colorGridAnalysis.ts
// - src/lib/colorGridParsingCore.ts
// - src/lib/fillerRules.ts
// - src/lib/previewImageEdits.ts
// - src/lib/shapeAnalysis.ts
// - src/utils/color.ts
// - src/utils/conversion.ts
export const TRANSPARENCY_BASE_INDEX = 0;

// WATER is the only base color with special logic; current hardcoding has it stored at index 12
// Callers:
// - src/Index.tsx
// - src/api/generateTile.ts
// - src/components/PanelColorBlockTable.tsx
// - src/lib/colorGridAnalysis.ts
// - src/lib/colorGridParsingCore.ts
// - src/lib/generationPolicy.ts
// - src/lib/mixedStepHeights.ts
// - src/lib/nbtExport.ts
// - src/lib/placementWarnings.ts
// - src/lib/previewImageEdits.ts
// - src/lib/shapeAnalysis.ts
// - src/lib/suppressLoadMarkers.ts
// - src/utils/color.ts
export const WATER_BASE_INDEX = 12;

// 62 base colors (index 0 = transparent/NONE)
// Callers:
// - src/Index.tsx
// - src/api/generateTile.ts
// - src/components/PanelColorBlockTable.tsx
// - src/components/PanelCustomColors.tsx
// - src/data/colorSortOrder.ts
// - src/data/mapColorsExcluded.ts
// - src/data/presets.ts
// - src/lib/blockId.ts
// - src/lib/codecColorGrid.ts
// - src/lib/codecPresetLegacy.ts
// - src/lib/colorGridParsingCore.ts
// - src/lib/fillerRules.ts
// - src/lib/generationPolicy.ts
// - src/lib/minecraftVersion.ts
// - src/lib/mixedStepHeights.ts
// - src/lib/placementWarnings.ts
// - src/lib/presetFallbacks.ts
// - src/lib/previewImageEdits.ts
// - src/utils/color.ts
// - src/utils/colorTableLayout.ts
// - src/utils/customColors.ts
// Latest catalog (26.4); lib/minecraftVersion.ts derives older catalogs without changing these colors.
// Shared preset URLs use alphabetical indices filtered to their Minecraft DataVersion.
// Register new-version blocks in BLOCK_INTRODUCTIONS before adding them here.
// Display reordering is safe.
// Adding/removing/renaming already-available blocks or moving them between color/visibility lists can still break affected links.
export const BASE_COLORS: ColorRgbBase[] = [
  { name: "NONE", r: 0, g: 0, b: 0, blocks: ["glass", "glass_pane", "end_rod", "tripwire", "flower_pot", "cake", "iron_bars", "waxed_copper_bars", "waxed_exposed_copper_bars", "waxed_weathered_copper_bars", "waxed_oxidized_copper_bars", "oxidized_copper_bars", "iron_chain", "waxed_copper_chain", "waxed_exposed_copper_chain", "waxed_weathered_copper_chain", "waxed_oxidized_copper_chain", "oxidized_copper_chain"] },
  { name: "GRASS", r: 127, g: 178, b: 56, blocks: ["grass_block", "slime_block"] },
  { name: "SAND", r: 247, g: 233, b: 163, blocks: ["sand", "sandstone", "cut_sandstone", "smooth_sandstone", "candle", "ochre_froglight", "glowstone", "end_stone", "end_stone_bricks", "bone_block", "scaffolding", "birch_log", "stripped_birch_log", "birch_wood", "stripped_birch_wood", "birch_planks", "birch_pressure_plate", "turtle_egg"] },
  { name: "WOOL", r: 199, g: 199, b: 199, blocks: ["mushroom_stem", "cobweb", "white_candle"] },
  { name: "FIRE", r: 255, g: 0, b: 0, blocks: ["redstone_block", "tnt", "lava", "fire"] },
  { name: "ICE", r: 160, g: 160, b: 255, blocks: ["ice", "packed_ice", "packed_ice_bricks", "blue_ice", "frosted_ice", "brittle_ice", "ice_crystal", "icicle[attached=true]"] },
  { name: "METAL", r: 167, g: 167, b: 167, blocks: ["iron_block", "heavy_weighted_pressure_plate", "lodestone", "pale_oak_leaves", "anvil", "closed_eyeblossom", "lantern", "soul_lantern", "waxed_copper_lantern", "waxed_exposed_copper_lantern", "waxed_weathered_copper_lantern", "waxed_oxidized_copper_lantern", "oxidized_copper_lantern"] },
  { name: "PLANT", r: 0, g: 124, b: 0, blocks: ["bamboo_block[axis=x]", "oak_leaves", "spruce_leaves", "birch_leaves", "jungle_leaves", "acacia_leaves", "dark_oak_leaves", "mangrove_leaves", "azalea_leaves", "flowering_azalea_leaves", "big_dripleaf", "fern", "short_grass", "bush", "firefly_bush", "pink_petals", "wildflowers", "poppy"] },
  { name: "SNOW", r: 255, g: 255, b: 255, blocks: ["white_wool", "white_carpet", "white_concrete", "white_concrete_powder", "white_glazed_terracotta", "white_stained_glass", "powder_snow", "snow_block", "snow", "snow_bricks"] },
  { name: "CLAY", r: 164, g: 168, b: 184, blocks: ["clay"] },
  { name: "DIRT", r: 151, g: 109, b: 77, blocks: ["dirt", "coarse_dirt", "rooted_dirt", "granite", "polished_granite", "packed_mud", "jungle_log", "stripped_jungle_log", "jungle_wood", "stripped_jungle_wood", "jungle_planks", "jungle_pressure_plate", "brown_mushroom_block"] },
  { name: "STONE", r: 112, g: 112, b: 112, blocks: ["cobblestone", "mossy_cobblestone", "stone", "stone_pressure_plate", "smooth_stone", "stone_bricks", "mossy_stone_bricks", "andesite", "polished_andesite", "gravel", "coal_ore", "copper_ore", "iron_ore", "gold_ore", "redstone_ore", "lapis_ore", "emerald_ore", "diamond_ore", "acacia_log[axis=x]", "pale_oak_log[axis=x]", "pale_oak_wood"] },
  { name: "WATER", r: 64, g: 64, b: 255, blocks: ["water", "oak_leaves[waterlogged=true]", "spruce_leaves[waterlogged=true]", "birch_leaves[waterlogged=true]", "jungle_leaves[waterlogged=true]", "acacia_leaves[waterlogged=true]", "dark_oak_leaves[waterlogged=true]", "mangrove_leaves[waterlogged=true]", "azalea_leaves[waterlogged=true]", "flowering_azalea_leaves[waterlogged=true]", "cherry_leaves[waterlogged=true]", "pale_oak_leaves[waterlogged=true]", "red_poplar_leaves[waterlogged=true]", "orange_poplar_leaves[waterlogged=true]", "yellow_poplar_leaves[waterlogged=true]", "ice"] },
  { name: "WOOD", r: 143, g: 119, b: 72, blocks: ["oak_wood", "stripped_oak_wood", "oak_log", "stripped_oak_log", "oak_planks", "oak_pressure_plate", "bookshelf", "beehive", "composter", "daylight_detector", "dead_bush"] },
  { name: "QUARTZ", r: 255, g: 252, b: 245, blocks: ["quartz_block", "quartz_bricks", "smooth_quartz", "quartz_pillar", "diorite", "polished_diorite", "birch_log[axis=x]", "pale_oak_log", "stripped_pale_oak_log", "pale_oak_planks", "pale_oak_pressure_plate", "stripped_pale_oak_wood", "sea_lantern", "target"] },
  { name: "COLOR_ORANGE", r: 216, g: 127, b: 51, blocks: ["orange_wool", "orange_carpet", "orange_concrete", "orange_concrete_powder", "orange_glazed_terracotta", "orange_stained_glass", "orange_candle", "orange_poplar_leaves", "acacia_log", "stripped_acacia_log", "stripped_acacia_wood", "acacia_planks", "acacia_pressure_plate", "terracotta", "pumpkin", "carved_pumpkin", "jack_o_lantern", "red_sand", "red_sandstone", "cut_red_sandstone", "smooth_red_sandstone", "honey_block", "honeycomb_block", "raw_copper_block", "waxed_copper_block", "waxed_cut_copper", "open_eyeblossom"] },
  { name: "COLOR_MAGENTA", r: 178, g: 76, b: 216, blocks: ["magenta_wool", "magenta_carpet", "magenta_concrete", "magenta_concrete_powder", "magenta_glazed_terracotta", "magenta_stained_glass", "magenta_candle", "purpur_block", "purpur_pillar"] },
  { name: "COLOR_LIGHT_BLUE", r: 102, g: 153, b: 216, blocks: ["light_blue_wool", "light_blue_carpet", "light_blue_concrete", "light_blue_concrete_powder", "light_blue_glazed_terracotta", "light_blue_stained_glass", "light_blue_candle", "soul_fire"] },
  { name: "COLOR_YELLOW", r: 229, g: 229, b: 51, blocks: ["yellow_wool", "yellow_carpet", "yellow_concrete", "yellow_concrete_powder", "yellow_glazed_terracotta", "yellow_stained_glass", "yellow_candle", "yellow_poplar_leaves", "bamboo_block", "stripped_bamboo_block", "bamboo_planks", "bamboo_pressure_plate", "sponge", "wet_sponge", "hay_block", "bee_nest", "sulfur", "polished_sulfur", "sulfur_bricks", "sulfur_spike", "tall_dry_grass", "short_dry_grass"] },
  { name: "COLOR_LIGHT_GREEN", r: 127, g: 204, b: 25, blocks: ["lime_wool", "lime_carpet", "lime_concrete", "lime_concrete_powder", "lime_glazed_terracotta", "lime_stained_glass", "lime_candle", "melon"] },
  { name: "COLOR_PINK", r: 242, g: 127, b: 165, blocks: ["pink_wool", "pink_carpet", "pink_concrete", "pink_concrete_powder", "pink_glazed_terracotta", "pink_stained_glass", "pink_candle", "pearlescent_froglight", "cherry_leaves", "cactus_flower"] },
  { name: "COLOR_GRAY", r: 76, g: 76, b: 76, blocks: ["gray_wool", "gray_carpet", "gray_concrete", "gray_concrete_powder", "gray_glazed_terracotta", "gray_stained_glass", "gray_candle", "tinted_glass", "acacia_wood", "dead_tube_coral_block", "dead_brain_coral_block", "dead_bubble_coral_block", "dead_fire_coral_block", "dead_horn_coral_block", "dead_tube_coral[waterlogged=false]", "dead_brain_coral[waterlogged=false]", "dead_bubble_coral[waterlogged=false]", "dead_fire_coral[waterlogged=false]", "dead_horn_coral[waterlogged=false]", "dead_tube_coral_fan[waterlogged=false]", "dead_brain_coral_fan[waterlogged=false]", "dead_bubble_coral_fan[waterlogged=false]", "dead_fire_coral_fan[waterlogged=false]", "dead_horn_coral_fan[waterlogged=false]"] },
  { name: "COLOR_LIGHT_GRAY", r: 153, g: 153, b: 153, blocks: ["light_gray_wool", "light_gray_carpet", "light_gray_concrete", "light_gray_concrete_powder", "light_gray_glazed_terracotta", "light_gray_stained_glass", "light_gray_candle", "pale_moss_block", "pale_moss_carpet", "poplar_log", "stripped_poplar_log", "stripped_poplar_wood", "poplar_planks", "poplar_pressure_plate"] },
  { name: "COLOR_CYAN", r: 76, g: 127, b: 153, blocks: ["cyan_wool", "cyan_carpet", "cyan_concrete", "cyan_concrete_powder", "cyan_glazed_terracotta", "cyan_stained_glass", "cyan_candle", "prismarine", "warped_roots", "nether_sprouts", "twisting_vines[age=25]", "warped_fungus", "sculk_sensor"] },
  { name: "COLOR_PURPLE", r: 127, g: 63, b: 178, blocks: ["purple_wool", "purple_carpet", "purple_concrete", "purple_concrete_powder", "purple_glazed_terracotta", "purple_stained_glass", "purple_candle", "mycelium", "amethyst_block", "amethyst_cluster"] },
  { name: "COLOR_BLUE", r: 51, g: 76, b: 178, blocks: ["blue_wool", "blue_carpet", "blue_concrete", "blue_concrete_powder", "blue_glazed_terracotta", "blue_stained_glass", "blue_candle"] },
  { name: "COLOR_BROWN", r: 102, g: 76, b: 51, blocks: ["brown_wool", "brown_carpet", "brown_concrete", "brown_concrete_powder", "brown_glazed_terracotta", "brown_stained_glass", "brown_candle", "dark_oak_log", "stripped_dark_oak_log", "dark_oak_wood", "stripped_dark_oak_wood", "dark_oak_planks", "dark_oak_pressure_plate", "spruce_log[axis=x]", "soul_sand", "soul_soil", "brown_mushroom", "leaf_litter"] },
  { name: "COLOR_GREEN", r: 102, g: 127, b: 51, blocks: ["green_wool", "green_carpet", "green_concrete", "green_concrete_powder", "green_glazed_terracotta", "green_stained_glass", "green_candle", "moss_block", "moss_carpet", "dried_kelp_block", "sea_pickle[waterlogged=false]"] },
  { name: "COLOR_RED", r: 153, g: 51, b: 51, blocks: ["red_wool", "red_carpet", "red_concrete", "red_concrete_powder", "red_glazed_terracotta", "red_stained_glass", "red_candle", "mangrove_log", "stripped_mangrove_log", "mangrove_wood", "stripped_mangrove_wood", "mangrove_planks", "mangrove_pressure_plate", "nether_wart_block", "nether_wart", "shroomlight", "red_mushroom", "red_mushroom_block", "bricks", "red_poplar_leaves", "cinnabar", "polished_cinnabar", "cinnabar_bricks"] },
  { name: "COLOR_BLACK", r: 25, g: 25, b: 25, blocks: ["black_wool", "black_carpet", "black_concrete", "black_concrete_powder", "black_glazed_terracotta", "black_stained_glass", "black_candle", "obsidian", "crying_obsidian", "coal_block", "blackstone", "polished_blackstone", "polished_blackstone_pressure_plate", "polished_blackstone_bricks", "ancient_debris", "netherite_block", "basalt", "polished_basalt", "smooth_basalt", "sculk", "sculk_catalyst", "sculk_shrieker", "sculk_vein[down=true]"] },
  { name: "GOLD", r: 250, g: 238, b: 77, blocks: ["gold_block", "light_weighted_pressure_plate", "raw_gold_block", "bell", "potent_sulfur"] },
  { name: "DIAMOND", r: 92, g: 219, b: 213, blocks: ["diamond_block", "prismarine_bricks", "dark_prismarine", "beacon", "conduit[waterlogged=false]"] },
  { name: "LAPIS", r: 74, g: 128, b: 255, blocks: ["lapis_block"] },
  { name: "EMERALD", r: 0, g: 217, b: 58, blocks: ["emerald_block"] },
  { name: "PODZOL", r: 129, g: 86, b: 49, blocks: ["podzol", "spruce_log", "stripped_spruce_log", "spruce_wood", "stripped_spruce_wood", "spruce_planks", "spruce_pressure_plate", "oak_log[axis=x]", "jungle_log[axis=x]", "mangrove_log[axis=x]", "poplar_log[axis=x]", "poplar_wood", "mangrove_roots", "muddy_mangrove_roots", "campfire", "soul_campfire"] },
  { name: "NETHER", r: 112, g: 2, b: 0, blocks: ["netherrack", "nether_bricks", "red_nether_bricks", "nether_gold_ore", "nether_quartz_ore", "magma_block", "crimson_roots", "crimson_fungus"] },
  { name: "TERRACOTTA_WHITE", r: 209, g: 177, b: 161, blocks: ["white_terracotta", "calcite", "calcite_pillar", "polished_calcite", "polished_calcite_bricks", "cherry_log", "stripped_cherry_log", "cherry_planks", "cherry_pressure_plate"] },
  { name: "TERRACOTTA_ORANGE", r: 159, g: 82, b: 36, blocks: ["orange_terracotta", "redstone_lamp", "resin_block", "resin_bricks", "resin_clump[down=true]"] },
  { name: "TERRACOTTA_MAGENTA", r: 149, g: 87, b: 108, blocks: ["magenta_terracotta"] },
  { name: "TERRACOTTA_LIGHT_BLUE", r: 112, g: 108, b: 138, blocks: ["light_blue_terracotta"] },
  { name: "TERRACOTTA_YELLOW", r: 186, g: 133, b: 36, blocks: ["yellow_terracotta"] },
  { name: "TERRACOTTA_LIGHT_GREEN", r: 103, g: 117, b: 53, blocks: ["lime_terracotta"] },
  { name: "TERRACOTTA_PINK", r: 160, g: 77, b: 78, blocks: ["pink_terracotta", "stripped_cherry_log[axis=x]", "stripped_cherry_wood"] },
  { name: "TERRACOTTA_GRAY", r: 57, g: 41, b: 35, blocks: ["gray_terracotta", "cherry_log[axis=x]", "cherry_wood", "tuff", "polished_tuff", "tuff_bricks"] },
  { name: "TERRACOTTA_LIGHT_GRAY", r: 135, g: 107, b: 98, blocks: ["light_gray_terracotta", "waxed_exposed_copper", "waxed_exposed_cut_copper", "mud_bricks"] },
  { name: "TERRACOTTA_CYAN", r: 87, g: 92, b: 92, blocks: ["cyan_terracotta", "mud"] },
  { name: "TERRACOTTA_PURPLE", r: 122, g: 73, b: 88, blocks: ["purple_terracotta", "purple_shulker_box"] },
  { name: "TERRACOTTA_BLUE", r: 76, g: 62, b: 92, blocks: ["blue_terracotta"] },
  { name: "TERRACOTTA_BROWN", r: 76, g: 50, b: 35, blocks: ["brown_terracotta", "dripstone_block", "pointed_dripstone"] },
  { name: "TERRACOTTA_GREEN", r: 76, g: 82, b: 42, blocks: ["green_terracotta"] },
  { name: "TERRACOTTA_RED", r: 142, g: 60, b: 46, blocks: ["red_terracotta", "decorated_pot"] },
  { name: "TERRACOTTA_BLACK", r: 37, g: 22, b: 16, blocks: ["black_terracotta"] },
  { name: "CRIMSON_NYLIUM", r: 189, g: 48, b: 49, blocks: ["crimson_nylium", "red_shrub"] },
  { name: "CRIMSON_STEM", r: 148, g: 63, b: 97, blocks: ["crimson_stem", "stripped_crimson_stem", "crimson_planks", "crimson_pressure_plate"] },
  { name: "CRIMSON_HYPHAE", r: 92, g: 25, b: 29, blocks: ["crimson_hyphae", "stripped_crimson_hyphae"] },
  { name: "WARPED_NYLIUM", r: 22, g: 126, b: 134, blocks: ["warped_nylium", "waxed_oxidized_copper", "waxed_oxidized_cut_copper", "oxidized_copper", "oxidized_cut_copper"] },
  { name: "WARPED_STEM", r: 58, g: 142, b: 140, blocks: ["warped_stem", "stripped_warped_stem", "warped_planks", "warped_pressure_plate", "waxed_weathered_copper", "waxed_weathered_cut_copper", "chiseled_soulshale"] },
  { name: "WARPED_HYPHAE", r: 86, g: 44, b: 62, blocks: ["warped_hyphae", "stripped_warped_hyphae"] },
  { name: "WARPED_WART_BLOCK", r: 20, g: 180, b: 133, blocks: ["warped_wart_block"] },
  { name: "DEEPSLATE", r: 100, g: 100, b: 100, blocks: ["deepslate", "cobbled_deepslate", "polished_deepslate", "deepslate_bricks", "deepslate_tiles", "deepslate_coal_ore", "deepslate_copper_ore", "deepslate_iron_ore", "deepslate_gold_ore", "deepslate_redstone_ore", "deepslate_lapis_ore", "deepslate_emerald_ore", "deepslate_diamond_ore"] },
  { name: "RAW_IRON", r: 216, g: 175, b: 147, blocks: ["raw_iron_block"] },
  { name: "GLOW_LICHEN", r: 127, g: 167, b: 150, blocks: ["verdant_froglight", "glow_lichen[down=true]"] },
];
