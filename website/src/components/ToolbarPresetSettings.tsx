/**
 * Public API:
 * - ToolbarPresetSettings()
 *
 * Callers:
 * - src/Index.tsx
 */
import type { RefObject } from "react";
import { Plus, Save, Share2, Trash2 } from "lucide-react";
import { messages } from "@/lib/messages";
import { CRUBTECH_PRESET_NAME, UNSAVED_PRESET_NAME, type BlockPreset } from "@/data/presets";
import { SupportMode } from "@/types/ui";
import { ToolbarBuildSettings, type ToolbarBuildSettingsProps } from "@/components/ToolbarBuildSettings";
import { WrapSeparator } from "@/components/WrapSeparator";
import {
  DESTRUCTIVE_SQUARE_ICON_BUTTON_CLASS,
  MUTED_SQUARE_ICON_BUTTON_CLASS,
  PRIMARY_SQUARE_ICON_BUTTON_CLASS,
  ACCENT_SMALL_LABEL_TEXT_CLASS,
} from "@/data/uiClasses";

type ToolbarPresetSettingsProps = {
  toolbarRef: RefObject<HTMLElement | null>;
  isStackedLayout: boolean;
  presets: BlockPreset[];
  builtInPresetCount: number;
  showCrubTechPreset: boolean;
  activeIdx: number;
  selectPreset: (idx: number) => void;
  activePresetBuiltinTooltip?: string;
  presetDirty: boolean;
  sharePreset: () => Promise<void>;
  presetPrimaryActionTitle: string;
  deletePreset: () => void;
  createPreset: () => void;
  showSupportModeSelector: boolean;
  supportMode: SupportMode;
  setSupportMode: (mode: SupportMode) => void;
  supportModeTooltip: string;
  enableAllSupportOption: boolean;
  enableStepsSupportOption: boolean;
  enableWaterSupportOption: boolean;
  enableFragileSupportOption: boolean;
  buildSettingsProps: ToolbarBuildSettingsProps | null;
};

// Callers:
// - src/Index.tsx
export function ToolbarPresetSettings({
  toolbarRef,
  isStackedLayout,
  presets,
  builtInPresetCount,
  showCrubTechPreset,
  activeIdx,
  selectPreset,
  activePresetBuiltinTooltip,
  presetDirty,
  sharePreset,
  presetPrimaryActionTitle,
  deletePreset,
  createPreset,
  showSupportModeSelector,
  supportMode,
  setSupportMode,
  supportModeTooltip,
  enableAllSupportOption,
  enableStepsSupportOption,
  enableWaterSupportOption,
  enableFragileSupportOption,
  buildSettingsProps,
}: ToolbarPresetSettingsProps) {
  const canDeletePreset = activeIdx >= builtInPresetCount && presets.length > builtInPresetCount;
  // The unsaved preset names the closed list, in muted text. It is no entry to pick, since nothing is kept under it.
  const unsavedIdx = presets.findIndex(preset => preset.name === UNSAVED_PRESET_NAME);
  // Saved presets are listed by name; they are stored in the order they were made.
  const savedPresets = presets.map((preset, idx) => ({ idx, name: messages.presets.displayName(preset.name) }))
    .slice(builtInPresetCount).filter(({ idx }) => idx !== unsavedIdx)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));

  return (
    <section ref={toolbarRef} className="bg-card border border-border rounded-md py-1.5 pr-1.5 pl-2">
      <div
        className={`flex gap-1.5 items-center ${isStackedLayout ? "flex-wrap" : "flex-nowrap"}`}
      >
        <div className="inline-flex items-center gap-1 shrink-0">
          <span className={ACCENT_SMALL_LABEL_TEXT_CLASS}>{messages.presets.label}</span>
          <div className="inline-flex items-center gap-1">
            {/* An edited preset's name is set in italics; the list itself stays upright. */}
            <select
              aria-label={messages.presets.label}
              className={`bg-input border border-border rounded px-2 h-6 text-xs ${activeIdx === unsavedIdx ? "text-muted-foreground" : "text-foreground"} ${presetDirty ? "italic" : ""}`}
              value={activeIdx}
              onChange={e => selectPreset(Number(e.target.value))}
              title={[activePresetBuiltinTooltip, presetDirty && messages.common.unsavedChanges].filter(Boolean).join("\n") || undefined}
            >
              {unsavedIdx >= 0 && (
                // Disabled as well, for browsers that list hidden options.
                <option value={unsavedIdx} hidden disabled>{messages.presets.displayName(UNSAVED_PRESET_NAME)}</option>
              )}
              <optgroup className="text-foreground not-italic" label={messages.presets.builtInGroupLabel}>
                {presets.slice(0, builtInPresetCount).map((preset, idx) => (
                  <option
                    key={idx}
                    value={idx}
                    hidden={!showCrubTechPreset && preset.name === CRUBTECH_PRESET_NAME}
                    title={messages.presets.builtinTooltip(preset.name)}
                  >
                    {messages.presets.displayName(preset.name)}
                  </option>
                ))}
              </optgroup>
              {savedPresets.length > 0 && (
                <optgroup className="text-foreground not-italic" label={messages.presets.customGroupLabel}>
                  {savedPresets.map(({ idx, name }) => <option key={idx} value={idx}>{name}</option>)}
                </optgroup>
              )}
            </select>
          </div>
          <button
            className={MUTED_SQUARE_ICON_BUTTON_CLASS}
            onClick={() => { void sharePreset(); }}
            title={presetPrimaryActionTitle}
            aria-label={presetPrimaryActionTitle}
          >
            {presetDirty ? <Save size={14} className="text-warning-text" /> : <Share2 size={14} />}
          </button>
          {/* Disabled rather than hidden, so the buttons after it keep their place. */}
          <button
            className={DESTRUCTIVE_SQUARE_ICON_BUTTON_CLASS}
            onClick={deletePreset}
            disabled={!canDeletePreset}
            title={messages.presets.deleteTitle}
            aria-label={messages.presets.deleteTitle}
          >
            <Trash2 size={14} />
          </button>
          <button
            className={PRIMARY_SQUARE_ICON_BUTTON_CLASS}
            onClick={createPreset}
            title={messages.common.newPresetTitle}
            aria-label={messages.common.newPresetTitle}
          >
            <Plus size={14} />
          </button>
        </div>
        {showSupportModeSelector && (
          <>
            <WrapSeparator />
            <div className="inline-flex items-center gap-1 shrink-0">
              <span className={ACCENT_SMALL_LABEL_TEXT_CLASS}>{messages.supportMode.label}</span>
              <select
                aria-label={messages.supportMode.label}
                className="bg-input border border-border rounded px-1 h-6 text-foreground text-xs cursor-help"
                value={supportMode}
                onChange={e => setSupportMode(e.target.value as SupportMode)}
                title={supportModeTooltip}
              >
                <option value={SupportMode.All} disabled={!enableAllSupportOption} title={messages.supportMode.tooltip(SupportMode.All)}>
                  {messages.supportMode.optionLabel(SupportMode.All)}
                </option>
                <option value={SupportMode.None} title={messages.supportMode.tooltip(SupportMode.None)}>
                  {messages.supportMode.optionLabel(SupportMode.None)}
                </option>
                <option value={SupportMode.Steps} disabled={!enableStepsSupportOption} title={messages.supportMode.tooltip(SupportMode.Steps)}>
                  {messages.supportMode.optionLabel(SupportMode.Steps)}
                </option>
                <option value={SupportMode.Water} disabled={!enableWaterSupportOption} title={messages.supportMode.tooltip(SupportMode.Water)}>
                  {messages.supportMode.optionLabel(SupportMode.Water)}
                </option>
                <option
                  value={SupportMode.Fragile}
                  disabled={!enableFragileSupportOption}
                  title={messages.supportMode.tooltip(SupportMode.Fragile)}
                >
                  {messages.supportMode.optionLabel(SupportMode.Fragile)}
                </option>
              </select>
            </div>
          </>
        )}
        {buildSettingsProps && <ToolbarBuildSettings {...buildSettingsProps} />}
      </div>
    </section>
  );
}
