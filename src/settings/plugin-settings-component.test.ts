import type { DataHandler } from '@mnaoumov/obsidian-lib/data-handler';
import type { PluginEventSource } from '@mnaoumov/obsidian-lib/plugin/plugin-event-source';
import type { AsyncEventRef } from '@mnaoumov/typescript-lib/async-events';

import {
  noop,
  noopAsync
} from '@mnaoumov/typescript-lib/function';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import {
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { Picker } from './plugin-settings.ts';

import { PATH_ENTRY_SYNTAX_VERSION } from './legacy-path-entries.ts';
import { PluginSettingsComponent } from './plugin-settings-component.ts';
import { createPicker } from './plugin-settings.ts';

describe('PluginSettingsComponent', () => {
  it('should default to no pickers', async () => {
    const component = await createLoadedComponent();

    expect(component.settings.pickers).toEqual([]);
  });

  it('should accept a list of distinct, named pickers', async () => {
    const component = await createLoadedComponent();

    expect(await component.setProperty('pickers', [namedPicker('People'), namedPicker('Courts')])).toBe('');
    expect(component.settings.pickers).toHaveLength(2);
  });

  it('should reject a picker with no name, because the name is what its command is called', async () => {
    const component = await createLoadedComponent();

    expect(await component.setProperty('pickers', [namedPicker('')])).toBe('Every picker needs a name — it is what its command is called.');
  });

  it('should reject two pickers sharing a name', async () => {
    const component = await createLoadedComponent();

    expect(await component.setProperty('pickers', [namedPicker('People'), namedPicker('People')]))
      .toBe('Two pickers are both named "People". Names become command names, so they have to differ.');
  });

  it('should reject a hand-written picker that never got an id', async () => {
    const component = await createLoadedComponent();
    const picker = namedPicker('People');
    picker.id = '';

    expect(await component.setProperty('pickers', [picker]))
      .toBe('Picker "People" has no id. Add pickers here rather than by hand-editing data.json.');
  });

  it('should reject two pickers sharing an id, since ids are what hotkeys bind to', async () => {
    const component = await createLoadedComponent();
    const first = namedPicker('People');
    const second = namedPicker('Courts');
    second.id = first.id;

    expect(await component.setProperty('pickers', [first, second]))
      .toBe('Picker "Courts" reuses another picker\'s id. Ids are what hotkeys are bound to, so they have to differ.');
  });

  it('should accept several pickers with no trigger, and distinct triggers', async () => {
    const component = await createLoadedComponent();
    const people = namedPicker('People');
    people.trigger = '@';
    const courts = namedPicker('Courts');
    courts.trigger = '@@';

    expect(await component.setProperty('pickers', [people, courts, namedPicker('Places'), namedPicker('Books')])).toBe('');
  });

  it('should reject a trigger with a space in it, since a space ends a trigger', async () => {
    const component = await createLoadedComponent();
    const picker = namedPicker('People');
    picker.trigger = '@ p';

    expect(await component.setProperty('pickers', [picker]))
      .toBe('Picker "People" has a trigger with a space in it. A space is what ends a trigger, so it could never be typed.');
  });

  it('should reject two pickers sharing a trigger', async () => {
    const component = await createLoadedComponent();
    const people = namedPicker('People');
    people.trigger = '@';
    const courts = namedPicker('Courts');
    courts.trigger = '@';

    expect(await component.setProperty('pickers', [people, courts]))
      .toBe('Two pickers share the trigger "@". Each trigger has to open one picker.');
  });

  it('should fall back to no pickers at all when the list is rejected, rather than registering half of it', async () => {
    const component = await createLoadedComponent();

    await component.setProperty('pickers', [namedPicker('People'), namedPicker('')]);

    expect(component.settings.pickers).toEqual([]);
    expect(component.settingsState.inputValues.pickers).toHaveLength(2);
  });

  describe('excludedPathPatterns', () => {
    it('should convert substring entries saved before the PathSettings syntax, dropping empty ones', async () => {
      const component = await createLoadedComponent({ excludedPathPatterns: ['/!!files', ''] });

      expect(component.settings.excludedPathPatterns).toEqual([String.raw`/\/!!files/`]);
      expect(component.settings.pathEntrySyntaxVersion).toBe(PATH_ENTRY_SYNTAX_VERSION);
    });

    it('should leave entries saved in the PathSettings syntax as they are', async () => {
      const component = await createLoadedComponent({ excludedPathPatterns: ['Attachments'], pathEntrySyntaxVersion: PATH_ENTRY_SYNTAX_VERSION });

      expect(component.settings.excludedPathPatterns).toEqual(['Attachments']);
    });

    it('should stamp the syntax version on saved data that holds no exclusions', async () => {
      const component = await createLoadedComponent({});

      expect(component.settings.pathEntrySyntaxVersion).toBe(PATH_ENTRY_SYNTAX_VERSION);
    });

    it('should reject an entry that is not a valid glob or regular expression', async () => {
      const component = await createLoadedComponent();

      expect(await component.setProperty('excludedPathPatterns', ['/(/'])).not.toBe('');
    });

    it('should accept a valid entry', async () => {
      const component = await createLoadedComponent();

      expect(await component.setProperty('excludedPathPatterns', ['*.pdf'])).toBe('');
    });

    it('should reject an unknown syntax version', async () => {
      const component = await createLoadedComponent();

      expect(await component.setProperty('pathEntrySyntaxVersion', 1)).toBe('Saved path entries are in an unknown syntax.');
    });
  });
});

async function createLoadedComponent(data: null | object = null): Promise<PluginSettingsComponent> {
  const component = new PluginSettingsComponent({
    dataHandler: strictProxy<DataHandler>({
      loadData: vi.fn(() => Promise.resolve(data)),
      recoveryStore: null,
      saveData: vi.fn(() => noopAsync())
    }),
    pluginEventSource: createMockPluginEventSource()
  });
  await component.loadWithPromises();
  return component;
}

function createMockPluginEventSource(): PluginEventSource {
  const source: PluginEventSource = strictProxy<PluginEventSource>({
    offref: noop,
    on(name: string, callback: () => void, thisArgument?: unknown): AsyncEventRef {
      return {
        asyncEventSource: source,
        callback,
        name,
        thisArgument
      };
    }
  });
  return source;
}

function namedPicker(name: string): Picker {
  const picker = createPicker();
  picker.name = name;
  return picker;
}
