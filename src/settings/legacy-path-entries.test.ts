import { PathSettings } from '@mnaoumov/obsidian-lib/path-settings';
import {
  describe,
  expect,
  it
} from 'vitest';

import { convertLegacyPathEntry } from './legacy-path-entries.ts';

describe('convertLegacyPathEntry', () => {
  it('should drop an empty entry, which matched nothing', () => {
    expect(convertLegacyPathEntry('')).toBeNull();
  });

  it('should turn a substring into the regular expression literal of the same substring', () => {
    expect(convertLegacyPathEntry('/!!files')).toBe(String.raw`/\/!!files/`);
  });

  it('should escape every regular expression character the substring held literally', () => {
    expect(convertLegacyPathEntry('a.b*c?[d]\\e(f)')).toBe(String.raw`/a\.b\*c\?\[d\]\\e\(f\)/`);
  });

  it.each([
    ['/!!files', 'Notes/!!files/image.png', true],
    ['/!!files', 'Notes/!!files-old/image.png', true],
    ['/!!files', '!!files/image.png', false],
    ['.canvas', 'Drawings/Plan.canvas.md', true],
    ['a*b', 'x/a*b.md', true],
    ['a*b', 'x/aXb.md', false],
    ['Draft', 'Notes/draft.md', true]
  ])('should keep the meaning of %j for %j', (entry, path, isExcluded) => {
    const pathSettings = new PathSettings();
    pathSettings.excludePaths = [convertLegacyPathEntry(entry) ?? ''];

    expect(pathSettings.isPathIgnored(path)).toBe(isExcluded);
  });
});
