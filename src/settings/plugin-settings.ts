import { FolderNoteLocation } from '@mnaoumov/obsidian-lib/folder-note';

import { SegmentMatchMode } from '../picker/item.ts';
import { PATH_ENTRY_SYNTAX_VERSION } from './legacy-path-entries.ts';

/**
 * A named, preconfigured picker.
 *
 * Each one becomes its own command, so a vault that picks people out of `People` and courts out of
 * `Legal/Суд` gets two commands rather than one command that asks which folder first.
 *
 * Anything richer than these fields — validating a name, routing a new note to a folder derived from it,
 * seeding frontmatter — is not expressible here and is not meant to be. A picker reaches it through
 * {@link noteCreatorName}, which names a function a vault script registered through the plugin's API.
 */
export class Picker {
  /**
   * The folder the picker opens rooted at. Empty means the vault root.
   *
   * This is a starting point, not a fence — the picker can still be navigated out of it, which is why
   * there is no separate "allow escaping" setting.
   */
  public folderPath = '';

  /**
   * The picker's stable identity, minted by {@link createPicker} when it is added.
   *
   * The command id is derived from this rather than from {@link name}, so renaming a picker keeps
   * whatever hotkey the user bound to it.
   */
  public id = '';

  /**
   * Whether the picker starts with subfolder contents included. Can be toggled while it is open.
   */
  public includeSubfolders = false;

  /**
   * The command name, and the picker's identity in settings.
   */
  public name = '';

  /**
   * The note creator this picker's `Create new` goes through, by the name a script registered it
   * under. Empty falls back to {@link PluginSettings.noteCreatorName}.
   */
  public noteCreatorName = '';

  /**
   * The modal's placeholder text. Empty falls back to a generic prompt.
   */
  public placeholder = '';

  /**
   * Emitted immediately before the picked link. Empty means the link alone.
   *
   * A plain string rather than a field name, so `Person: ` covers `Dataview`'s inline-field shape without
   * the plugin having to know what one is, and `- ` or `"` work just as well.
   */
  public prefix = '';

  /**
   * Whether the picker offers to create a note that does not exist yet.
   */
  public shouldAllowCreate = true;

  /**
   * Whether {@link prefix} and {@link suffix} are still emitted when the user declines a link.
   *
   * Off by default: declining then returns the empty string rather than a `Person: ` with nothing after
   * it, and a dangling property key is worse than an absent one.
   */
  public shouldApplyPrefixSuffixWhenNoLinkSelected = false;

  /**
   * Whether the selection becomes the inserted link's display text, `[[Ada Lovelace|Ada]]`, rather than
   * being replaced by the bare link. Off by default, which keeps the selection as the query alone.
   */
  public shouldUseSelectionAsDisplayText = false;

  /**
   * Emitted immediately after the picked link. Empty means the link alone.
   */
  public suffix = '';

  /**
   * Typing this in a note offers the picker, such as `@` for a `People` picker. Empty means only the command
   * opens it.
   *
   * It counts only at the start of a line or after whitespace, and never inside code or frontmatter. What is typed
   * after it seeds the query, and the picked link replaces both.
   */
  public trigger = '';
}

export class PluginSettings {
  /**
   * Paths matching any of these are hidden from the picker.
   *
   * Each entry takes the `PathSettings` syntax of `@mnaoumov/obsidian-lib/path-settings`: a plain path (that path and
   * everything inside it), a glob (`*.pdf`, `**` + `/attachments`) or a regular expression literal, all matched
   * case-insensitively, as every other path setting of the author's plugins is.
   */
  public excludedPathPatterns: readonly string[] = [];

  /**
   * How a folder's folder note is located.
   *
   * {@link FolderNoteLocation.Auto} — the default — reads the installed `folder-notes` plugin's live
   * configuration, so a vault that already has folder notes needs no setting here at all.
   */
  public folderNoteLocation: FolderNoteLocation = FolderNoteLocation.Auto;

  /**
   * The folder note's name, without extension, when {@link folderNoteLocation} is not
   * {@link FolderNoteLocation.Auto}. Empty means the folder's own name.
   */
  public folderNoteName = '';

  /**
   * The note creator `Insert link...` — and every picker naming none — goes through, by the name a
   * script registered it under. Empty means the built-in, which creates an empty note.
   */
  public noteCreatorName = '';

  /**
   * The syntax {@link excludedPathPatterns} is written in. Saved data without it predates `PathSettings` there, and is
   * converted once at load.
   */
  public pathEntrySyntaxVersion = PATH_ENTRY_SYNTAX_VERSION;

  /**
   * The configured pickers. Each becomes a command.
   */
  public pickers: readonly Picker[] = [];

  /**
   * How one term of the query is tested against one part of a path.
   *
   * {@link SegmentMatchMode.Substring} — the default — is the rule the picker has always used, and the
   * one that makes the same query put the same note first today and next month.
   */
  public segmentMatchMode: SegmentMatchMode = SegmentMatchMode.Substring;

  /**
   * {@link Picker.shouldUseSelectionAsDisplayText} for the generic `Insert link...`. Each picker carries
   * its own, since a boolean has no "unset" to fall back from.
   */
  public shouldUseSelectionAsDisplayText = false;

  /**
   * Frontmatter property holding a note's display title, used as the alias of a note the picker creates.
   * Empty falls back to the file's basename.
   */
  public titlePropertyName = '';

  /**
   * Frontmatter property holding a note's last-updated timestamp, used by the sort-by-updated ordering.
   * Empty falls back to the file's modification time, which every vault has.
   */
  public updatedPropertyName = '';
}

/**
 * Builds a picker with a fresh {@link Picker.id}.
 *
 * The only supported way to add one: a picker whose id is blank, or which shares an id with another,
 * fails validation and the whole list falls back to empty rather than registering commands that
 * collide.
 *
 * @returns The new picker.
 */
export function createPicker(): Picker {
  const picker = new Picker();
  // eslint-disable-next-line n/no-unsupported-features/node-builtins -- crypto.randomUUID is a stable Web API in the Obsidian (Electron) runtime.
  picker.id = crypto.randomUUID();
  return picker;
}
