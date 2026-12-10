/**
 * @file
 *
 * Converts `excludedPathPatterns` entries saved before the setting moved onto `PathSettings`, so a saved entry keeps
 * its meaning.
 *
 * The old syntax was a plain substring test: a path was hidden when it contained the entry anywhere, letter case
 * included, and an empty entry hid nothing.
 */

/**
 * The version of the path entry syntax the saved settings are written in. Version 2 is `PathSettings`.
 */
export const PATH_ENTRY_SYNTAX_VERSION = 2;

const REG_EXP_SPECIAL_CHARACTERS_REG_EXP = /[.*+?^${}()|[\]\\/]/g;

/**
 * Converts one substring entry to the `PathSettings` entry of the same meaning, letter case aside, since
 * `PathSettings` always matches case-insensitively.
 *
 * A regular expression literal holding the escaped substring is the only `PathSettings` form that says "contains"
 * exactly: a plain path or a glob is anchored to whole path segments, and `/!!files` also matched `a/!!files-old`.
 *
 * @param entry - The entry as saved.
 * @returns The converted entry, or `null` for an empty entry, which matched nothing.
 */
export function convertLegacyPathEntry(entry: string): null | string {
  return entry === '' ? null : `/${entry.replaceAll(REG_EXP_SPECIAL_CHARACTERS_REG_EXP, String.raw`\$&`)}/`;
}
