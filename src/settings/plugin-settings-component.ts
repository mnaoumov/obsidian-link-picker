import type { DataHandler } from '@mnaoumov/obsidian-lib/data-handler';
import type { PluginEventSource } from '@mnaoumov/obsidian-lib/plugin/plugin-event-source';
import type { MaybeReturn } from '@mnaoumov/typescript-lib/type';
import type { GenericObject } from '@mnaoumov/typescript-lib/type-guards';

import { PluginSettingsComponentBase } from '@mnaoumov/obsidian-lib/components/plugin-settings-component';
import { pathsValidator } from '@mnaoumov/obsidian-lib/path-settings';

import type { Picker } from './plugin-settings.ts';

import {
  convertLegacyPathEntry,
  PATH_ENTRY_SYNTAX_VERSION
} from './legacy-path-entries.ts';
import { PluginSettings } from './plugin-settings.ts';

interface PluginSettingsComponentConstructorParams {
  readonly dataHandler: DataHandler;
  readonly pluginEventSource: PluginEventSource;
}

export class PluginSettingsComponent extends PluginSettingsComponentBase<PluginSettings> {
  public constructor(params: PluginSettingsComponentConstructorParams) {
    super({
      ...params,
      pluginSettingsClass: PluginSettings
    });
  }

  /**
   * Converts `excludedPathPatterns` saved as substrings, before the setting took the `PathSettings` syntax, so each
   * entry keeps its meaning.
   *
   * @param record - The saved data, converted in place.
   */
  protected override async onLoadRecord(record: GenericObject): Promise<void> {
    await super.onLoadRecord(record);
    if (record['pathEntrySyntaxVersion'] !== undefined) {
      return;
    }
    const excludedPathPatterns = record['excludedPathPatterns'];
    if (isStringArray(excludedPathPatterns)) {
      record['excludedPathPatterns'] = excludedPathPatterns.map((entry) => convertLegacyPathEntry(entry)).filter((entry) => entry !== null);
    }
    record['pathEntrySyntaxVersion'] = PATH_ENTRY_SYNTAX_VERSION;
  }

  protected override registerValidators(): void {
    this.registerValidator('excludedPathPatterns', (paths): MaybeReturn<string> => pathsValidator([...paths]));
    this.registerValidator('pathEntrySyntaxVersion', (value): MaybeReturn<string> => value === PATH_ENTRY_SYNTAX_VERSION ? undefined : 'Saved path entries are in an unknown syntax.');
    this.registerValidator('pickers', (pickers): MaybeReturn<string> => validatePickers(pickers));
  }
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

/**
 * Rejects a picker list that could not be turned into commands.
 *
 * The whole list is validated as one value because that is the granularity Obsidian's settings state
 * has, and because the failures are relational — a duplicate needs two pickers to be a duplicate. An
 * invalid list falls back to the default empty one, so a malformed `data.json` registers no picker
 * commands at all rather than registering colliding ones.
 *
 * @param pickers - The pickers to validate.
 * @returns The validation message, or nothing when the list is usable.
 */
function validatePickers(pickers: readonly Picker[]): MaybeReturn<string> {
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const seenTriggers = new Set<string>();

  for (const picker of pickers) {
    if (!picker.name) {
      return 'Every picker needs a name — it is what its command is called.';
    }

    if (seenNames.has(picker.name)) {
      return `Two pickers are both named "${picker.name}". Names become command names, so they have to differ.`;
    }

    if (!picker.id) {
      return `Picker "${picker.name}" has no id. Add pickers here rather than by hand-editing data.json.`;
    }

    if (seenIds.has(picker.id)) {
      return `Picker "${picker.name}" reuses another picker's id. Ids are what hotkeys are bound to, so they have to differ.`;
    }

    if (/\s/.test(picker.trigger)) {
      return `Picker "${picker.name}" has a trigger with a space in it. A space is what ends a trigger, so it could never be typed.`;
    }

    if (picker.trigger && seenTriggers.has(picker.trigger)) {
      return `Two pickers share the trigger "${picker.trigger}". Each trigger has to open one picker.`;
    }

    seenIds.add(picker.id);
    seenNames.add(picker.name);
    seenTriggers.add(picker.trigger);
  }
}
