/**
 * Readers for preset URL formats that are no longer written.
 *
 * Public API:
 * - readLegacyPresetTail()
 * - decodeTextPreset()
 * - getLegacyCatalog()
 *
 * Callers:
 * - src/lib/codecPreset.ts
 */
import { BASE_COLORS } from "@/data/mapColors";
import type { ColorRgb } from "@/types/color";
import { BuildMode, SuppressStepDirection } from "@/types/conversion";
import { SupportMode } from "@/types/ui";
import { decodeUrlParamBytes } from "@/lib/codecUrlParam";
import { isBlockAvailable } from "@/lib/minecraftVersion";
import {
  block, readBlockFallbacks, readSetting, TEXT_DECODER,
  type ImportedPreset, type PresetHead, type PresetReader, type SharedSettings,
} from "@/lib/codecPreset";

// Format 1 counted blocks in its own catalog: the BASE_COLORS then EXCLUDED_BLOCKS rows of f868de7c
// for its newest version, names joined by spaces and rows by commas, packed by encodeUrlParamBytes.
const FORMAT_1_ROWS = "zjVtRjuQsDr4KB8jTSqt9mpOMRhFJXAl_kZAF0tU1p1-BDRhCtXYeevAHAWOMMTa1aumcWMPf8ZQHCDiW0ZpFeKvOl7IgHtq8wI6n8WKWTxDKmmOcpHXiJb9hGWdznmA5At-ncd2aF0i_ge3WmW-1qL9NVReMHMybVEfNAocaHnjVjQle2Q6IdV10WG2Q2qTN_BROqx2wPDh5LCL8cd4cIObLj4VyuzF-Y8Asj0WDMPNmYXxYs2q1bl6s2rywQViRpjROVs1PJ6ZYRgZm-XgYvahjFZOy8zZqswoXlvGEZSwQll7GLG1txLB4anmE_pGw4NxlIaAehL-s1zDCug775TZrzD46D7uYzfSCSbw25WHEaQ0WcJrEpT-80PJLioeyMKgZxCnnJyxjKE76glh4WOM8ggOqW_x4A_n1Hl8Q5ANLy5Y2C6CYTqlhNPI5apBf4IQ8vpQWs44KAW-YtHHO7ELLw4M9hDOXHhNRaVQNNjpVV960qq5uNSjVfsAHxr477TVDomghkfjnOladq-QsZyUTtUj7rKTwV2rItbir1bGONT7JfTIGBf5bfiv36_uPmNQ6LladGuRDPKLINmP9GDeAmC63xfV86PcYiVMdz_EEL7UTL6UXHMyJ05zne0D9eBmjs6rYE3wizDFb8NCQ42leC1hCVy2DzDxYK2fjvSTceakOWEK9C8OFT0Z3mJcIf9JOOcxrmLV8D4uyXsxGWgdjLK9WHsqDOI1WbgsdJQC1dL-WLHO-uxhGxXp_cZDKtMMSVevyZM3rGPPuQr6tMUHtA6PDbKZJk7rvxrn3yBH2t-05mR_WgmwJdlNB8ljAVfLIyGrlF-ggPD0aC4LUNxTjjg2F1eglFrIRCISWp3KxBDtYSU0WJXdzYLnsX7NmHcxgEOLwkh6sKNr9OwLarCssv7y94E-9bTr1fCN1qqut1amvNlunvtl-nRa7PFZrvn4YY97A2vfn-sbQ9bjkm7tT_8EMdFoGW5zEXxQ7I7RcdU0Awv-k67HYKLoxT7eBfogJYFNfQZH2M1h_Kxb5jkfhuICH2RsrFpBLtDDDfy9p_V_aGIlApSUNRzDVnUpracWijK30OQNM5cocKjQTNJtCNzvs9jWKLAiXjL6XdgU_GCuPlSwhlckUJirZwoZOxpDguzWkitoc5iGiv5H0l8_3ByzOgcokgEQ13kHh4rz286kOMUv7FeRB5D9yfo4mCyMcmdFjSoXiNdUILWwNbuaAd_IPQnk2-5QMpnxlvzECtcPKocsTLMwJB3MShl2ucPgoAC0SQcuUybROLZAWKuH3lUo19VKVceJanZc9r8QxEajRA-6Q6DlFDhlNTHIk8dnBEqus6s4tq6wZroaNPEenKnp5b9DavJA9KhNriUpsNXRiieA7O1RRs5KHiGxwf4b5uxwlIrm8RDWb-jTHCuIFfqTiJpPaTQDjAc4Ld-nHZYtxIRr_y-YJKXeqJwgvtR4X-yZPCr2qTA_xTkHLurMF3aul3HuLuPeXb78vXOw4ymoHbY4hOm9x0FiiQbGcBq2oNGgE74NGuHHMsGPUbZBWg5vh8Oz2U518Ypazv9yIh1W4dr2RwVgiBrGcGKyoxGAE7wxGuGaQOo4MenX4XMGtYTyN_DUF8VupSRvwjLJSHR34Cj7aHQ_b5I5uxnb6KANWh_RDahe8jmb0z20YKx8bFb4-NilMfmzCRPSQx__D9c_tuBB_asik-lMzJuZ-M7KxRe0YXdnYWgU7WG1jP6gjq-zZWK6a0cMIfns6GjKNfA3zWx7IcywRt1hOfFZU4jCCd94iXHNFHSM_VrldWnWAeIWhQiTJeCcOCFfj0Z3WXN4J_1LOB5_zSx3gfssVfv3r33_SJ4_rWC8n3Hzp5-jgcMYO4czD-5OO519Yf7JLRGXLVNPZNiHcsU5Y0dinNASaxfcMWl27kDv47e08STuTs76CwzqUU5ifv_XJ2z1zP5y2nXOWnbADXhJxvFhMAyKRR6zIPGREO2NGvBmUeo_SKPca7iVWaCbqu0INZ4rO3UK3Jy9e49hVMLoWGGSLJaN0c2MWIVIxauXDsqwWgOSExXxiRKIcGZwsZ0ZAe4dGwNtTA3tHrSnbku1IsVgFy_gEfSafBOR4qvmJsTJkM0aRsD0GlIhFTiQGA3ZnLzrJFXPYJ_pE6InQrnxJmzSaIbF9G4BgkMD_8LQuN1muExWaiVonajhTpBOFbnTiUI8H2BCCFLM6DjlJ5nZlJBXI9RomHW4etEFDMe_QSJQtysmyRwPa26QBb3cp9o6B3cmpRclDzPYdjF6hQ-yEXMjwAQUv0zR-xlqR9JrkKM6sgne1wGRVWvYQLUvur5Pasw6QpttWooI1Jps8Sy_1O_i7aKI3q-AJlsgvUMfvxbwOjBsMMQiEI-EB9il-G25rrPEEWovT-MA5-sxDihHRYZcPmzTRaELYGTSBnE2Q87Fcyg8YeMIQfQo9IXWa5a_RzNQUBeUYFmsFrkAsk_Imqp5lG9YqkcMMZa3Hw3O_luU9NuAs9zP4N2gBEzXg2lpZ9jKJJmzdGiEqx-iIpnhJQHa57pKEPVu1O3Ok0YnCo5oCutxNkHoOUZXkxXOBMoyKJK9EVfJKMZLatKF6a7mfwoJTKT9A5TTjQMz62k-ujulmXTrkV2iG0jWyardXLeIthjHWTjEGKqO7xkVT6oS_Ho-y7yIV_iRzxfw9HujupCJasEQz9mtJ3UVHjUceriX5VR1_aLv0MyiL-Ua3hs0bj1r2TUgN8CTPafDKlHE6glkfQR95DxAc8GgUjCc7zVonfTvewQ_LZEw6FalzNBFJtxJZK1eCt_e5SRa5q_GBHFMcvZ_PuaEsoNS07LRJI9QT4iCVaTqJqk1LPw91h2_DttOv4NSouAnDAnC6OCQmHZaxICWymqFcynY6A15p4HROJ3AoJxYKmFMMBcqGrEBV2qHAJQFRsCoVkVGWlBjC8VRykcMX2EVWIYuQsB21mjeozj8rVTjHXlH2kUjhbKTk7NWXzKSGL7C_H3KGXw9tjP0jvLHzhnYeiyQRJPIcGzKm7i2cEBMlIagubRil569g4v9-2yD8fiPAivtlEPH71TXhN5cZKz5FFXntp07vIS3Eu3FVrOoFx7HmHqoivHNJxJqbn41wJxuJFb2IJdZQZGm6vDdHpQApWNmpiSmsTgWdMr0aMm2dqnwD69SRm9KpyY5Jp-5DZzkx0qkjr6lTQ3ao9w2ePZ2Bek5xTyYAYUdtIBexWLkG0x_Kp1q1SmUt36mNe4IGH86a56W1eCkMb9ToX7NPCvCDSVqrUuAnuVqnsV7qYHav2Qcz_mXUIjw4P6rDeXkEOURjM7jLnWpW5nJ478WFf8ARXk2U8rjGnFoEnFqPVNRySkUvlU2PCLyV52KMbd-V4Ac3ED9t4ZfUWsybcqDrbE0qYW_VIxiEGIldFyB22r6Uoa9uaPx4GIZhsvAKN6wgu0WsVlGTarHxEcmcE9VJCMMScttamSPmreEYCxBNU7CvahFSYyzob1ixUIFXZX9pdSbTggS5xbGMviK2-YY3jItU7i1mYw-Magut9Hs0j9FvMH5JreGd9MoaB3gK8KanXMjx5r6aOh4Qn86UFeFXwVLNXgsUMFwcPn7SeR-Q65qOeKP4yGI8pd_EQ9pd49LEVxW4oJlAJUhkVIH2HQZ-cUfx03-uJ0zmOxkr3B6cwP1BSNwgqRy6TeXUWaSyeqSXD9i2UNg60zXb9UcdmLYjLDbesuSlFxuvrHl5aPtwAD_iUBz19g4EP-3A2MG9AveylY-YflfuhMOFkkVPEo7wnGbeQq7rcdlDxjdb0vkxUW43IRKwYftThW7D7lPH-us6g6VW8_M93ivM5MB-hSBCYGS-QuBOMKuXnpv0NLSv6jd71rFlNzt203Euwk4H9wq0XHdzxZDK5J3ydYANry2lHhP1JS_thyGuRDBoXk46PBS03qxWntubkIcGP2-lhduVZ6TGSOgc0-xZSuXJBa5k0HC6tTofTyrQ4jA5PhQOatxKuYT7KJBxE8VCVHDwVj1CgDNDsYBzDcVibfHhBTbKBDZMZL2Xqi_uKH6aXQvkuCaR7YxF3gsVu81U010-KrMYey9QYh-pTAvMX6NUKlG1S3EOZsuTR4gz4QTOg5A4i1SOponKZJiQuvNfP6OoqHJid-AGwlFqkJ_enR76NWTULMhn0OANQhCaXmcknqsbbbnHYrd3FLusHn2sIcpQQ1k09euQS6cuo9N2BKbCu-jmxXHYM_UIRkN4Dyv9BTnaxJeV3m-gvlEZdYDfg9iZnl4MRNlRmZQLqXqf8OY3kNS6gXHB2DOFarDaZHKs8f3wuUO64rAp0w2G_FVGkMOKCHqsVI4uK5XpkERqN06quaaq5gmqviqLvIH0MeX4n5DY3WtR4wWQAZiuWTfp6IUBr-Q3Uzbbf9Tq5Iv59fT0OTj26M_PUqsJ4108zUk3aq4rJcaN68loWsqChNUYdHhaNpZM5bWIHRZ17TXm9vDypIKmawmPxzMo5s3Yy8WYUybQA43y-_cfwVnFWEPoYDb7LlOYHqOHVTgR4wns0-qDcg1FdalJVJiMRZUpVDxLMkWHSaLz0UNxCMZAuNPgbWx8WLmHwDW-ReATydkktI6ZIsOV6Hoz1h914GZD1t3UCaxm4GpbNmi9MXNCLJpcvi9Lt1VvrBM45k0ezAvJ931cnprE5clYXJ5CRVcqU-RBJbosj9JLnf5it3fkldHEcEFq-befdiuaNWg7y3LspeaSR_pD_u1j1WeWqtX43CCyRwE9tqwUwgjZ0aLZsRiW5yXfITkSXM1RHmFfD0ObS7tZm4qhJs_G9t3NPg3DQBEdVBdOoLIQElUllePhQ-XkJ0cqK0kSe53TyivVTXXhHJCPCorj1QiOWmFR2G0erfhEve9veDTRFJxDRjiBAiEkCiSV48anMm14pIpAil93S4JVnDIgMVmgyF_8V6WlGkVFqFHOCNb7hSWzWGILO-M09sSQezdYW77k30Smc6KLzEwhyc5kIHbeJMy6DuY9ncYdzV4tdzibHwtxx7OpahzQ9tdzxRFNNT2H9PZ7t-KYtpxwBzX9yxldVEpOkVam7FpUy0REvcx5N_LgkcyaObSpsa6wO1kxLu1uNRd3-zsqLu-2rhH47TeGReK5qify-48Ci8xv7DChi4-i-CiEH6bfn_jHKXcn-2Ga_Qn-NLWULEQ14gRqUUppBiVKZVxkSnXSikaqWSaWwexqUC_DyVWoX8916PYTPq5Et8rP7N3UqNT19Kjze9SiSHee6u2bZfFDUpaHECuYBxJ5RRN4qfvp4b4-C5qe0mH9QyKYme4bSE5HA3_ouc0oB7rtF7G224jGXnMcu8jUgjoexs4cHIb_AQ";

// Callers:
// - src/lib/codecPreset.ts
export async function getLegacyCatalog(format: number) {
  if (format !== 1) return undefined;
  const rows = TEXT_DECODER.decode((await decodeUrlParamBytes(FORMAT_1_ROWS))!).split(",");
  return (dataVersion: number) => {
    const filtered = rows.map(row => row.split(" ").filter(block => block && isBlockAvailable(block, dataVersion)));
    return { blocks: filtered.slice(0, rows.length / 2), excluded: filtered.slice(rows.length / 2) };
  };
}

// Formats 1 to 4 wrote every setting they knew: a flag per boolean, then each value, in these orders.
// Formats 1 to 3 held seven flags in a byte whose top bit marked a growth cover appended last.
// Format 4 took the flags as an integer, added Party height (128) and Combine tiles (256, since retired), and made growth cover an ordinary value.
// Format 3 added the fallback section; format 2 and 3 links from before 2026-10-23 may select different blocks.
const FLAG_KEYS = [
  "proPaletteSeed", "mixSteps", "buildAtWorldMinY", "crubTech", "westEastSlopeEnabled", "suppressCenterOut", "keepSuppressExtras", "partyMinHeight",
] as const;
const VALUE_KEYS = [
  "supportFiller", "growthCover", "shadeFiller", "crubTechShadeBreakableFillerBlock", "crubTechShadePushableFillerBlock",
  "suppress2LayerLateFillerBlock", "dominateVoidFillerBlock", "recessiveVoidFillerBlock", "supportMode", "buildMode",
  "suppressStepDirection", "vsFillerLoadSpotDirection", "suppress2LayerLatePairsGap", "layerGap",
  "lightWaterDrop", "flatWaterDrop", "darkWaterDrop", "westEastSlopeRun", "westEastSlopeRise",
] as const;

// Callers:
// - src/lib/codecPreset.ts
export function readLegacyPresetTail(reader: PresetReader, head: PresetHead, format: number) {
  if (format < 1 || format > 4) return null;
  const flags = format === 4 ? reader.uint() : reader.byte();
  if (flags >= 512) return null;
  const settings: Partial<SharedSettings> = {};
  FLAG_KEYS.forEach((key, bit) => settings[key] = (format === 4 || bit < 7) && !!(flags >> bit & 1));
  for (const key of VALUE_KEYS) if (format === 4 || key !== "growthCover") readSetting(reader, settings, key, head.catalog);
  const blockFallbacks = format >= 3 ? readBlockFallbacks(reader, head) : {};
  if (format < 4) settings.growthCover = flags & 0x80 ? block.read(reader, head.catalog) : "tripwire";
  return blockFallbacks && { settings, blockFallbacks };
}

// TEMP: read the published pipe-delimited format during the binary URL rollout.
// Remove this fallback after migration; unpushed binary revisions are unsupported.
// Restore positions from the published catalog before slabs, mosaic and grates moved to hidden lists.
// These entries are legacy-only, never binary URL indices.
const LEGACY_HIDDEN_POSITIONS: Partial<Record<number, [number, string][]>> = {
  2: [[2, "sandstone_slab"], [4, "cut_sandstone_slab"], [6, "smooth_sandstone_slab"], [12, "end_stone_brick_slab"], [20, "birch_slab"]],
  10: [[3, "granite_slab"], [5, "polished_granite_slab"], [12, "jungle_slab"]],
  11: [[1, "cobblestone_slab"], [3, "mossy_cobblestone_slab"], [5, "stone_slab"], [8, "smooth_stone_slab"], [10, "stone_brick_slab"], [12, "mossy_stone_brick_slab"], [14, "andesite_slab"], [16, "polished_andesite_slab"]],
  13: [[5, "oak_slab"]],
  14: [[3, "smooth_quartz_slab"], [5, "quartz_slab"], [7, "diorite_slab"], [9, "polished_diorite_slab"], [13, "pale_oak_slab"]],
  15: [[11, "acacia_slab"], [19, "red_sandstone_slab"], [21, "cut_red_sandstone_slab"], [23, "smooth_red_sandstone_slab"], [29, "waxed_cut_copper_slab"], [30, "waxed_copper_grate"]],
  16: [[9, "purpur_slab"]],
  18: [[10, "bamboo_slab"], [11, "bamboo_mosaic"], [12, "bamboo_mosaic_slab"], [19, "sulfur_slab"], [21, "polished_sulfur_slab"], [23, "sulfur_brick_slab"]],
  23: [[8, "prismarine_slab"]],
  26: [[12, "dark_oak_slab"]],
  28: [[8, "brick_slab"], [19, "mangrove_slab"], [23, "cinnabar_slab"], [25, "polished_cinnabar_slab"], [27, "cinnabar_brick_slab"]],
  29: [[11, "blackstone_slab"], [13, "polished_blackstone_slab"], [16, "polished_blackstone_brick_slab"]],
  31: [[2, "prismarine_brick_slab"], [4, "dark_prismarine_slab"]],
  34: [[6, "spruce_slab"]],
  35: [[2, "nether_brick_slab"], [4, "red_nether_brick_slab"]],
  36: [[5, "cherry_slab"]],
  37: [[4, "resin_brick_slab"]],
  43: [[3, "tuff_slab"], [5, "polished_tuff_slab"], [7, "tuff_brick_slab"]],
  44: [[3, "waxed_exposed_cut_copper_slab"], [5, "mud_brick_slab"], [6, "waxed_exposed_copper_grate"]],
  53: [[3, "crimson_slab"]],
  55: [[3, "waxed_oxidized_cut_copper_slab"], [4, "waxed_oxidized_copper_grate"], [7, "oxidized_cut_copper_slab"], [8, "oxidized_copper_grate"]],
  56: [[3, "warped_slab"], [7, "waxed_weathered_cut_copper_slab"], [8, "waxed_weathered_copper_grate"]],
  59: [[2, "cobbled_deepslate_slab"], [4, "polished_deepslate_slab"], [6, "deepslate_brick_slab"], [8, "deepslate_tile_slab"]],
};

// Callers:
// - src/lib/codecPreset.ts
export async function decodeTextPreset(encoded: string): Promise<ImportedPreset | null> {
  try {
    const bytes = await decodeUrlParamBytes(encoded);
    if (!bytes) return null;
    const sections = TEXT_DECODER.decode(bytes).split("|");
    if (sections.length < 2 || sections.length > 19) return null;
    const selections = sections[1].split(",");
    if (selections.length !== BASE_COLORS.length) return null;
    const selectedBlocks = Object.fromEntries(selections.map((part, id) => {
      if (part === "-" || part === "") return [id, ""];
      if (part.startsWith("=")) return [id, part.slice(1)];
      const row = BASE_COLORS[id].blocks.slice();
      for (const [index, block] of LEGACY_HIDDEN_POSITIONS[id] ?? []) row.splice(index, 0, block);
      if (!/^\d+$/.test(part) || !row[Number(part)]) throw new Error("Invalid legacy block");
      return [id, row[Number(part)]];
    }));
    const customColors: ColorRgb[] = [];
    const selectedBlocksCustom: Record<number, string> = {};
    for (const entry of sections[6] ? sections[6].split(";") : []) {
      const parts = entry.split(":");
      if (parts.length !== 3) return null;
      const rgb = parts[0].split(",").map(Number);
      if (rgb.length !== 3 || rgb.some(value => !Number.isInteger(value) || value < 0 || value > 255)) return null;
      const blocks = parts[2].split(",").filter(Boolean).map(decodeURIComponent);
      const selected = decodeURIComponent(parts[1]);
      if (selected !== "" && !blocks.includes(selected)) return null;
      selectedBlocksCustom[customColors.length] = selected;
      customColors.push({ r: rgb[0], g: rgb[1], b: rgb[2], blocks });
    }
    const settings: Partial<SharedSettings> = {};
    for (const [key, index] of [
      ["supportFiller", 2], ["shadeFiller", 3], ["suppress2LayerLateFillerBlock", 8],
      ["dominateVoidFillerBlock", 10], ["recessiveVoidFillerBlock", 11],
      ["crubTechShadeBreakableFillerBlock", 16], ["crubTechShadePushableFillerBlock", 17],
    ] as const) {
      if (sections[index] !== undefined) settings[key] = sections[index];
    }
    for (const [key, index] of [["proPaletteSeed", 9], ["mixSteps", 12], ["buildAtWorldMinY", 13], ["crubTech", 14]] as const) {
      if (sections[index] === "0" || sections[index] === "1") settings[key] = sections[index] === "1";
      else if (sections[index]) return null;
    }
    if (sections[4]) {
      if (!Object.values(SupportMode).includes(sections[4] as SupportMode)) return null;
      settings.supportMode = sections[4] as SupportMode;
    }
    if (sections[5]) {
      if (!Object.values(BuildMode).includes(sections[5] as BuildMode)) return null;
      settings.buildMode = sections[5] as BuildMode;
    }
    if (sections[15]) {
      if (!Object.values(SuppressStepDirection).includes(sections[15] as SuppressStepDirection)) return null;
      settings.suppressStepDirection = sections[15] as SuppressStepDirection;
    }
    if (sections[18]) {
      if (!/^g\d+$/.test(sections[18])) return null;
      settings.suppress2LayerLatePairsGap = Number(sections[18].slice(1));
      if (!Number.isSafeInteger(settings.suppress2LayerLatePairsGap)) return null;
    }
    // Do not restore the retired import-policy field (section 7) or invent values
    // for settings absent from the old format, including Minecraft version.
    return { blockPreset: { name: sections[0], selectedBlocks }, customColors, selectedBlocksCustom, ...settings };
  } catch {
    return null;
  }
}
