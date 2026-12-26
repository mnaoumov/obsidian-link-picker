import type { PluginApiDeclaration } from '@mnaoumov/obsidian-lib/plugin/plugin-api';
import type { PluginLifecycleEventPayload } from '@mnaoumov/obsidian-lib/plugin/plugin-lifecycle-events';
import type {
  App,
  PluginManifest
} from 'obsidian';

import { CommandHandlerComponent } from '@mnaoumov/obsidian-lib/command-handlers/command-handler-component';
import { PluginSettingsTabComponent } from '@mnaoumov/obsidian-lib/components/plugin-settings-tab-component';
import { watchPluginApi } from '@mnaoumov/obsidian-lib/plugin/plugin-api';
import { PLUGIN_LOADED_EVENT_NAME } from '@mnaoumov/obsidian-lib/plugin/plugin-lifecycle-events';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { Component as ComponentCls } from 'obsidian';
import { App as AppCls } from 'obsidian-test-mocks/obsidian';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

interface ComponentModuleActual {
  readonly Component: new () => object;
}

// `getGitHubRepo` is protected on the base too, so a test reads it the same way.
interface GitHubRepoHost {
  readonly getGitHubRepo: () => string;
}

// `getPluginApis` is protected on the base — the declaration is for the library, not for callers — so a test
// reads it through a probe rather than widening the plugin's own surface.
interface PluginApisProbe {
  readonly getPluginApis: () => PluginApiDeclaration[];
}

vi.mock('./settings/plugin-settings-tab.ts', () => ({
  PluginSettingsTab: vi.fn()
}));

vi.mock('./picker/link-picker-component.ts', async () => {
  const { Component } = await vi.importActual<ComponentModuleActual>('obsidian');
  class LinkPickerComponent extends Component {}
  return { LinkPickerComponent };
});

vi.mock('./command-handlers/picker-commands-component.ts', async () => {
  const { Component } = await vi.importActual<ComponentModuleActual>('obsidian');
  class PickerCommandsComponent extends Component {}
  return { PickerCommandsComponent };
});

// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import {
  LINK_PICKER_API_CONTRACT,
  LINK_PICKER_API_VERSION,
  LinkPickerApi
} from './api/link-picker-api.ts';
// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import { PickerCommandsComponent } from './command-handlers/picker-commands-component.ts';
// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import { LinkPickerComponent } from './picker/link-picker-component.ts';
// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import { Plugin } from './plugin.ts';
// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import { PluginSettingsComponent } from './settings/plugin-settings-component.ts';
// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import { PickerTriggerEditorSuggest } from './trigger/picker-trigger-editor-suggest.ts';

const PLUGIN_MANIFEST: PluginManifest = {
  author: 'mnaoumov',
  description: 'test',
  id: 'link-picker',
  minAppVersion: '1.0.0',
  name: 'Link Picker',
  version: '1.0.0'
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Plugin', () => {
  it('should add the settings component, the settings tab and the picker', async () => {
    const plugin = new Plugin(createConfiguredApp(), PLUGIN_MANIFEST);
    const addChildSpy = vi.spyOn(plugin, 'addChild');

    await plugin.onload();

    const addedChildren = addChildSpy.mock.calls.map((call) => call[0]);
    expect(addedChildren.some((child) => child instanceof PluginSettingsComponent)).toBe(true);
    expect(addedChildren.some((child) => child instanceof PluginSettingsTabComponent)).toBe(true);
    expect(addedChildren.some((child) => child instanceof LinkPickerComponent)).toBe(true);
    plugin.unload();
  });

  it('should own the per-picker commands through their own component, so they can come and go', async () => {
    const plugin = new Plugin(createConfiguredApp(), PLUGIN_MANIFEST);
    const addChildSpy = vi.spyOn(plugin, 'addChild');

    await plugin.onload();

    expect(addChildSpy.mock.calls.map((call) => call[0]).some((child) => child instanceof PickerCommandsComponent)).toBe(true);
    plugin.unload();
  });

  it('should publish the API, and take it away again when the plugin unloads', async () => {
    // Through the REAL registry rather than a spy on `publishPluginApi`: what matters is that a consumer
    // watching in the ordinary way finds the API, which mocking the publish would assert nothing about.
    const plugin = new Plugin(createConfiguredApp(), PLUGIN_MANIFEST);
    const component = new ComponentCls();
    const ref = watchPluginApi<LinkPickerApi>({
      apiVersionRange: `^${LINK_PICKER_API_VERSION}`,
      app: plugin.app,
      component,
      contract: LINK_PICKER_API_CONTRACT,
      pluginId: PLUGIN_MANIFEST.id
    });

    // The watch is opened BEFORE the provider loads, which is the case that breaks a one-shot lookup:
    // `null` here means "not yet", and the ref becomes non-null on its own.
    expect(ref.value).toBeNull();

    // `load()` rather than a bare `onload()`, so the plugin is really LOADED and `unload()` below is not
    // A no-op. It does not await, hence the wait.
    plugin.load();
    await vi.waitFor(() => {
      expect(typeof ref.value?.select).toBe('function');
    });

    plugin.unload();

    // `publishPluginApi` registered the revocation itself, so nothing here had to tear it down.
    expect(ref.value).toBeNull();
    component.unload();
  });

  it('should declare the API for the base to publish, rather than publishing it by hand', async () => {
    const plugin = new Plugin(createConfiguredApp(), PLUGIN_MANIFEST);

    // Nothing to declare until `onloadImpl` has built the picker the API delegates to.
    // The base only asks after that, but the declaration is what a reader checks the guard against.
    expect(castTo<PluginApisProbe>(plugin).getPluginApis()).toEqual([]);

    await plugin.onload();

    const declarations = castTo<PluginApisProbe>(plugin).getPluginApis();
    expect(declarations).toHaveLength(1);
    expect(declarations[0]?.api).toBeInstanceOf(LinkPickerApi);
    expect(declarations[0]?.apiVersion).toBe(LINK_PICKER_API_VERSION);
    expect(declarations[0]?.contract).toBe(LINK_PICKER_API_CONTRACT);
    plugin.unload();
  });

  it('should name the contract version in the plugin-loaded broadcast, so a library-free consumer sees it', async () => {
    // The broadcast is a wire contract for third parties who will never install `@mnaoumov/obsidian-lib`.
    // Its `apiVersions` is derived from `getPluginApis()` alone, so a hand-published API reads as no API at all on the one route those consumers are told to take.
    // Asserted on the payload rather than on the override, because the override is only the means.
    const callback = vi.fn<(payload: PluginLifecycleEventPayload) => void>();
    const plugin = new Plugin(createConfiguredApp(), PLUGIN_MANIFEST);
    plugin.app.workspace.on(PLUGIN_LOADED_EVENT_NAME, callback);

    await plugin.onload();

    expect(callback.mock.calls[0]?.[0].apiVersions).toEqual([LINK_PICKER_API_VERSION]);
    plugin.unload();
  });

  it('should register the trigger suggest, so typing a picker\'s trigger offers it', async () => {
    const plugin = new Plugin(createConfiguredApp(), PLUGIN_MANIFEST);
    const registerEditorSuggest = vi.spyOn(plugin, 'registerEditorSuggest');

    await plugin.onload();

    expect(registerEditorSuggest).toHaveBeenCalledWith(expect.any(PickerTriggerEditorSuggest));
    plugin.unload();
  });

  it('should name its GitHub repository, so the base registers the community commands', () => {
    expect(castTo<GitHubRepoHost>(Plugin.prototype).getGitHubRepo()).toBe('mnaoumov/obsidian-link-picker');
  });

  it('should register the generic insert command and the demo-vault command itself', async () => {
    const registerCommandHandlers = vi.spyOn(CommandHandlerComponent.prototype, 'registerCommandHandlers');
    const plugin = new Plugin(createConfiguredApp(), PLUGIN_MANIFEST);

    await plugin.onload();

    // The base class registers its own commands first, so the plugin's own batch is the last one.
    const factory = registerCommandHandlers.mock.calls.at(-1)?.[0];
    expect(factory?.().map((handler) => handler.buildCommand().id)).toEqual(['insert-link', 'open-demo-vault']);
    plugin.unload();
  });
});

function createConfiguredApp(): App {
  const appMock = AppCls.createConfigured__();
  appMock.workspace.onLayoutReady = vi.fn((callback: () => void) => {
    callback();
  });
  return appMock.asOriginalType__();
}
