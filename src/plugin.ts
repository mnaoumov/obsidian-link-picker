import type { PluginApiDeclaration } from '@mnaoumov/obsidian-lib/plugin/plugin-api';

import { OpenBugReportCommandHandler } from '@mnaoumov/obsidian-lib/command-handlers/open-bug-report-command-handler';
import { OpenDemoVaultCommandHandler } from '@mnaoumov/obsidian-lib/command-handlers/open-demo-vault-command-handler';
import { PluginSettingsTabComponent } from '@mnaoumov/obsidian-lib/components/plugin-settings-tab-component';
import { PluginDataHandler } from '@mnaoumov/obsidian-lib/data-handler';
import { PluginBase } from '@mnaoumov/obsidian-lib/plugin/plugin';
import { PluginEventSourceImpl } from '@mnaoumov/obsidian-lib/plugin/plugin-event-source';

import {
  LINK_PICKER_API_CONTRACT,
  LINK_PICKER_API_VERSION,
  LinkPickerApi
} from './api/link-picker-api.ts';
import { InsertLinkEditorCommandHandler } from './command-handlers/insert-link-editor-command-handler.ts';
import { PickerCommandsComponent } from './command-handlers/picker-commands-component.ts';
import { LinkPickerComponent } from './picker/link-picker-component.ts';
import { PluginSettingsComponent } from './settings/plugin-settings-component.ts';
import { PluginSettingsTab } from './settings/plugin-settings-tab.ts';
import { PickerTriggerEditorSuggest } from './trigger/picker-trigger-editor-suggest.ts';

export class Plugin extends PluginBase {
  private linkPickerApi: LinkPickerApi | null = null;

  /**
   * Declares the API for the base to publish, once {@link onloadImpl} has built it.
   *
   * Declared rather than published by hand, so that the `obsidian-lib:plugin-loaded` broadcast carries
   * the contract version — the base derives that payload's `apiVersions` from this method alone, so a
   * hand-published API is invisible to the neutral, library-free route a third party is told to take. It also
   * moves revocation from the plugin onto the feature surface, which is where the picker this API delegates
   * to lives.
   *
   * @returns The declaration, or none before the picker exists.
   */
  protected override getPluginApis(): PluginApiDeclaration[] {
    if (!this.linkPickerApi) {
      return [];
    }

    return [
      {
        api: this.linkPickerApi,
        apiVersion: LINK_PICKER_API_VERSION,
        contract: LINK_PICKER_API_CONTRACT
      }
    ];
  }

  protected override async onloadImpl(): Promise<void> {
    const pluginSettingsComponent = this.addChild(
      new PluginSettingsComponent({
        dataHandler: new PluginDataHandler(this),
        pluginEventSource: new PluginEventSourceImpl(this)
      })
    );
    this.pluginSettingsComponent = pluginSettingsComponent;

    this.addChild(
      new PluginSettingsTabComponent({
        gitHubRepo: 'mnaoumov/obsidian-link-picker',
        plugin: this,
        pluginSettingsTab: new PluginSettingsTab({
          plugin: this,
          pluginSettingsComponent
        })
      })
    );

    const linkPickerComponent = this.addChild(
      new LinkPickerComponent({
        app: this.app,
        pluginSettingsComponent
      })
    );

    // The half of the plugin the extraction was actually for.
    // The 17 `Templater` templates it came from all want the STRING, not an edit at a cursor, so a
    // command-only plugin would serve none of them.
    // Built here and published by the base through `getPluginApis`, which registers the revocation itself.
    this.linkPickerApi = new LinkPickerApi(linkPickerComponent);

    await this.commandHandlerComponent.registerCommandHandlers(() => [
      new InsertLinkEditorCommandHandler({
        linkPickerComponent,
        picker: null,
        pluginSettingsComponent
      }),
      new OpenBugReportCommandHandler({
        app: this.app,
        gitHubRepo: 'mnaoumov/obsidian-link-picker',
        pluginId: this.manifest.id
      }),
      new OpenDemoVaultCommandHandler({
        app: this.app,
        pluginId: this.manifest.id,
        pluginNoticeComponent: this.pluginNoticeComponent,
        pluginVersion: this.manifest.version
      })
    ]);

    // Registered after the generic command, and separately, because these come and go with the settings
    // while the generic one is always there.
    this.addChild(
      new PickerCommandsComponent({
        commandHandlerComponent: this.commandHandlerComponent,
        linkPickerComponent,
        pluginSettingsComponent
      })
    );

    // Registered once: it reads the picker list each time a key is typed, so it follows the settings without re-registering.
    this.registerEditorSuggest(
      new PickerTriggerEditorSuggest({
        app: this.app,
        linkPickerComponent,
        pluginSettingsComponent
      })
    );
  }
}
