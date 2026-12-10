import type { ModalCommands } from '@mnaoumov/obsidian-lib/modals/modal-command-builder';
import type {
  FrontMatterCache,
  TAbstractFile,
  TFile
} from 'obsidian';

import {
  asFile,
  getFolder,
  isFile,
  isFolder
} from '@mnaoumov/obsidian-lib/file-system';
import { resolveFolderNote } from '@mnaoumov/obsidian-lib/folder-note';
import { applySpellcheckMode } from '@mnaoumov/obsidian-lib/html-element';
import { generateMarkdownLink } from '@mnaoumov/obsidian-lib/link';
import { getFrontmatterSafe } from '@mnaoumov/obsidian-lib/metadata-cache';
import {
  ModalCommandBuilder,
  ModalCommandsRenderMode
} from '@mnaoumov/obsidian-lib/modals/modal-command-builder';
import { prompt } from '@mnaoumov/obsidian-lib/modals/prompt';
import { SpellcheckMode } from '@mnaoumov/obsidian-lib/obsidian-settings';
import { PathSettings } from '@mnaoumov/obsidian-lib/path-settings';
import { addPluginCssClasses } from '@mnaoumov/obsidian-lib/plugin/plugin-context';
import { invokeAsyncSafely } from '@mnaoumov/typescript-lib/async';
import { ensureNonNullable } from '@mnaoumov/typescript-lib/type-guards';
import {
  getIcon,
  parseFrontMatterAliases,
  SuggestModal,
  Vault
} from 'obsidian';

import type { Item } from './item.ts';
import type { SelectParams } from './select.ts';

import {
  fillLowerCaseFields,
  PARENT_RELATIVE_PATH,
  sortItems
} from './item.ts';
import { NotePreviewComponent } from './note-preview-component.ts';

/**
 * The class Obsidian puts on the highlighted row, whichever way it came to be highlighted.
 */
const SELECTED_ROW_SELECTOR = '.suggestion-item.is-selected';

/**
 * How many recently-opened files to rank above the rest. Obsidian's own list is longer than the ten it
 * shows, and a picker scoped to one folder can easily have more than ten recent hits in it.
 */
const RECENT_FILE_PATHS_MAX_COUNT = 50;

interface LinkPickerModalConstructorParams {
  readonly options: SelectParams;
  readonly reject: (this: void, reason: unknown) => void;
  readonly resolve: (this: void, value: string) => void;
}

export class LinkPickerModal extends SuggestModal<Item> {
  private readonly emptyItem: Item;
  private folderPath: string;
  private includeSubfolders: boolean;
  private isClosed = false;
  private isSelected = false;
  private items: Item[] = [];
  private readonly lastOpenFileIndexMap = new Map<string, number>();
  private readonly modalCommands: ModalCommands;
  private readonly notePreviewComponent: NotePreviewComponent;
  private readonly options: SelectParams;
  private readonly pathSettings = new PathSettings();
  private readonly reject: (this: void, reason: unknown) => void;
  private readonly resolve: (this: void, value: string) => void;
  private readonly rowItems = new WeakMap<Element, Item>();
  private selectionObserver: MutationObserver | null = null;
  private shouldIncludeAllFiles = false;
  private shouldShowOnlyFolders = false;
  private shouldShowPreview = false;
  private shouldSortByUpdatedDate = true;

  public constructor(params: LinkPickerModalConstructorParams) {
    super(params.options.app);
    this.options = params.options;
    this.pathSettings.excludePaths = [...this.options.excludedPathPatterns];
    this.resolve = params.resolve;
    this.reject = params.reject;

    this.folderPath = normalizeFolderPath(this.options.folderPath);
    this.includeSubfolders = this.options.includeSubfolders;
    this.emptyItem = createEmptyItem(this.app.vault.getRoot());

    addPluginCssClasses(this.containerEl, 'link-picker-modal');
    this.setPlaceholder(this.options.placeholder || 'Select note file to link');

    this.notePreviewComponent = new NotePreviewComponent({
      app: this.app,
      resolveFolderNote: (folder): null | TFile => resolveFolderNote({ app: this.app, config: this.options.folderNoteConfig, folder })
    });
    this.resultContainerEl.insertAdjacentElement('afterend', this.notePreviewComponent.el);
    this.notePreviewComponent.el.hide();

    // Last, because `build` states every control immediately and the state it reads is the fields above.
    this.modalCommands = this.buildModalCommands();
  }

  public getSuggestions(query: string): Item[] {
    return sortItems(this.items, query, {
      folderNoteRelativePath: this.getCurrentFolderNoteRelativePath(),
      lastOpenFileIndexMap: this.lastOpenFileIndexMap,
      segmentMatchMode: this.options.segmentMatchMode,
      shouldSortByUpdatedDate: this.shouldSortByUpdatedDate
    });
  }

  public onChooseSuggestion(item: Item): void {
    this.resolve(this.formatResult(item));
  }

  public override onClose(): void {
    if (this.isClosed) {
      return;
    }

    this.isClosed = true;
    this.selectionObserver?.disconnect();
    this.selectionObserver = null;
    this.notePreviewComponent.unload();

    if (!this.isSelected) {
      this.reject(new Error('No link selected'));
    }
  }

  public override onOpen(): void {
    this.inputEl.value = this.options.initialQuery;

    const lastOpenFiles = this.app.workspace.recentFileTracker.lastOpenFiles.slice(0, RECENT_FILE_PATHS_MAX_COUNT);
    for (const [index, lastOpenFile] of lastOpenFiles.entries()) {
      if (!this.lastOpenFileIndexMap.has(lastOpenFile)) {
        this.lastOpenFileIndexMap.set(lastOpenFile, index);
      }
    }

    this.notePreviewComponent.load();

    // The highlight moves by arrow key, by pointer and by every re-render of the list, all inside
    // Obsidian's own chooser. The one thing all three have in common is the class they leave on the row,
    // so the preview follows THAT rather than each route into it.
    this.selectionObserver = new MutationObserver(() => {
      this.refreshPreview();
    });
    this.selectionObserver.observe(this.resultContainerEl, {
      attributeFilter: ['class'],
      attributes: true,
      childList: true,
      subtree: true
    });

    this.update();
  }

  public renderSuggestion(item: Item, el: HTMLElement): void {
    this.rowItems.set(el, item);
    el.empty();
    const fragment = createFragment();
    if (item.isFolder) {
      fragment.append(getIcon('lucide-folder') ?? '', el.doc.createTextNode(' '));
    }
    fragment.append(el.doc.createTextNode(item.relativePath));

    for (const alias of item.aliases) {
      const aliasEl = createDiv();
      aliasEl.append(getIcon('lucide-forward') ?? '', el.doc.createTextNode(` ${alias}`));
      fragment.append(aliasEl);
    }

    el.append(fragment);
  }

  public override selectSuggestion(value: Item, event_: KeyboardEvent | MouseEvent): void {
    // Choosing a folder navigates into it rather than picking it — the only way to reach a nested note
    // without typing its whole path. Handled HERE rather than in `onChooseSuggestion`, because the base
    // class closes the modal around that callback: on mobile the close lands after anything the callback
    // does, so reopening from there — inline or on the next tick — simply dismissed the picker. Never
    // closing it in the first place is both simpler and free of the ordering question.
    //
    // The empty row is excluded by identity, not by type. It is backed by the vault ROOT, which IS a
    // folder, so a plain `isFolder` test would send `Alt + 1` navigating to the root instead of
    // declining the link.
    if (value !== this.emptyItem && isFolder(value.file)) {
      this.navigateTo(value.file.path);
      return;
    }

    this.isSelected = true;
    super.selectSuggestion(value, event_);
  }

  private buildItems(): Item[] {
    const files = this.filterFiles();

    const items = files.flatMap((file) => this.buildItemsForFile(file));

    if (this.folderPath) {
      // Only the vault root has no parent, and the root's path is empty — so inside this branch the
      // parent always exists, and asserting it says so without leaving a branch that can never be taken.
      const parent = ensureNonNullable(getFolder({ app: this.app, pathOrFolder: this.folderPath }).parent, 'A non-root folder always has a parent');
      items.unshift({
        ...createEmptyItem(parent),
        relativePath: PARENT_RELATIVE_PATH
      });
    }

    for (const item of items) {
      fillLowerCaseFields(item, this.isFolderNote(item.file));
    }

    return items;
  }

  private buildItemsForFile(file: TAbstractFile): Item[] {
    const folderNote = isFolder(file) ? resolveFolderNote({ app: this.app, config: this.options.folderNoteConfig, folder: file }) : null;
    const cache = folderNote
      ? this.app.metadataCache.getFileCache(folderNote)
      : (isFile(file)
        ? this.app.metadataCache.getFileCache(asFile(file))
        : null);
    const frontmatter: FrontMatterCache | undefined = cache?.frontmatter ?? undefined;
    const updated = this.readUpdated(file, frontmatter);
    const relativePath = this.folderPath ? file.path.slice(this.folderPath.length + 1) : file.path;

    let aliases = parseFrontMatterAliases(frontmatter) ?? [];

    if (isFolder(file)) {
      // A folder aliased with its own name would render as `Foo → Foo`.
      aliases = aliases.filter((alias) => alias !== file.name);
      return [{
        ...createEmptyItem(file),
        aliases,
        relativePath,
        updated
      }];
    }

    // The empty alias is the row for the note's own name. A folder note has no name worth offering — it is reached by its folder — so it gets alias rows only.
    if (!this.isFolderNote(file)) {
      aliases.push('');
    }

    return aliases.map((alias) => ({
      ...createEmptyItem(file),
      aliases: alias ? [alias] : [],
      isFolder: false,
      relativePath,
      updated
    }));
  }

  /**
   * Declares the six controls, in the order they appear: the two actions, then the four toggles.
   *
   * The purposes name the SETTING rather than what pressing would do next — `Subfolders` reads correctly
   * on a control whose pressed state says whether it is on, where the instruction bar this replaced had to
   * say `Exclude subfolders` once it was.
   *
   * Every control declares both routes into its handler: `onKey` for the hotkey and `onActivate` for the
   * pointer, which on a phone is the only one there is. Two ways into one handler rather than two
   * behaviors.
   *
   * @returns The handle whose `refresh` re-states the strip.
   */
  private buildModalCommands(): ModalCommands {
    return new ModalCommandBuilder()
      .addKeyboardCommand({
        checkIsAvailable: (): boolean => !this.shouldShowOnlyFolders,
        key: '1',
        modifiers: ['Alt'],
        onActivate: (event_: MouseEvent): void => {
          this.chooseEmpty(event_);
        },
        onKey: (event_: KeyboardEvent): boolean => this.chooseEmpty(event_),
        purpose: 'No link'
      })
      .addKeyboardCommand({
        checkIsAvailable: (): boolean => !this.shouldShowOnlyFolders && this.options.shouldAllowCreate,
        key: 'Enter',
        modifiers: ['Shift'],
        onActivate: (event_: MouseEvent): void => {
          this.createNew(event_);
        },
        onKey: (event_: KeyboardEvent): boolean => this.createNew(event_),
        purpose: 'Create new'
      })
      .addKeyboardCommand({
        checkIsAvailable: (): boolean => !this.shouldShowOnlyFolders,
        checkIsOn: (): boolean => this.shouldIncludeAllFiles,
        key: '2',
        modifiers: ['Alt'],
        onActivate: (): void => {
          this.toggleIncludeAllFiles();
        },
        onKey: (): boolean => this.toggleIncludeAllFiles(),
        purpose: 'All files'
      })
      .addKeyboardCommand({
        checkIsAvailable: (): boolean => !this.shouldShowOnlyFolders,
        checkIsOn: (): boolean => this.includeSubfolders,
        key: '3',
        modifiers: ['Alt'],
        onActivate: (): void => {
          this.toggleIncludeSubfolders();
        },
        onKey: (): boolean => this.toggleIncludeSubfolders(),
        purpose: 'Subfolders'
      })
      .addKeyboardCommand({
        checkIsAvailable: (): boolean => true,
        checkIsOn: (): boolean => this.shouldShowOnlyFolders,
        key: '4',
        modifiers: ['Alt'],
        onActivate: (): void => {
          this.toggleShowOnlyFolders();
        },
        onKey: (): boolean => this.toggleShowOnlyFolders(),
        purpose: 'Folders only'
      })
      .addKeyboardCommand({
        checkIsAvailable: (): boolean => true,
        checkIsOn: (): boolean => this.shouldSortByUpdatedDate,
        key: '5',
        modifiers: ['Alt'],
        onActivate: (): void => {
          this.toggleSortByUpdatedDate();
        },
        onKey: (): boolean => this.toggleSortByUpdatedDate(),
        purpose: 'By date'
      })
      .addKeyboardCommand({
        checkIsAvailable: (): boolean => true,
        checkIsOn: (): boolean => this.shouldShowPreview,
        key: '6',
        modifiers: ['Alt'],
        onActivate: (): void => {
          this.togglePreview();
        },
        onKey: (): boolean => this.togglePreview(),
        purpose: 'Preview'
      })
      .build(this, { renderMode: ModalCommandsRenderMode.Buttons });
  }

  private chooseEmpty(event_: KeyboardEvent | MouseEvent): boolean {
    // `true` hands the key back to Obsidian, which is what an offer the picker is not making should do.
    if (this.shouldShowOnlyFolders) {
      return true;
    }

    this.selectSuggestion(this.emptyItem, event_);

    // Explicitly consumed, unlike the other hotkeys: this one CLOSES the picker, so without saying so the
    // keypress carries on to whatever gains focus next and types the digit into the note being edited.
    return false;
  }

  private createNew(event_: KeyboardEvent | MouseEvent): boolean {
    // `true` hands the key back to Obsidian, which is what an offer the picker is not making should do.
    if (this.shouldShowOnlyFolders || !this.options.shouldAllowCreate) {
      return true;
    }

    invokeAsyncSafely(() => this.createNewAsync(event_));
    return false;
  }

  private async createNewAsync(event_: KeyboardEvent | MouseEvent): Promise<void> {
    const newNoteTitle = this.inputEl.value || (await prompt({
      app: this.app,
      placeholder: this.options.placeholder,
      title: 'Create new note'
    }));

    if (newNoteTitle === null) {
      this.reject(new Error('Note title is not provided'));
      return;
    }

    const newFile = await this.options.createNote(this.folderPath, newNoteTitle);
    const alias = await this.readTitle(newFile);

    this.selectSuggestion({
      ...createEmptyItem(newFile),
      aliases: [alias],
      isFolder: false
    }, event_);
  }

  private filterFiles(): TAbstractFile[] {
    const folder = getFolder({ app: this.app, pathOrFolder: this.folderPath === '' ? '/' : this.folderPath });

    let files: TAbstractFile[];

    if (this.includeSubfolders) {
      files = [];
      Vault.recurseChildren(folder, (child) => {
        if (child !== folder) {
          files.push(child);
        }
      });
    } else {
      files = folder.children;
    }

    if (this.shouldShowOnlyFolders) {
      return files.filter(isFolder);
    }

    if (!this.shouldIncludeAllFiles) {
      files = files.filter((file) => !this.isExcluded(file));
      files = files.filter((file) => isFolder(file) || (isFile(file) && file.extension === 'md'));
    }

    return files;
  }

  /**
   * Wraps the picked link in the caller's prefix and suffix.
   *
   * Declining a link returns the EMPTY string rather than a prefix with nothing after it, because a
   * dangling `Person: ` in a property list is worse than an absent key. A caller whose document needs the
   * key present regardless asks for it with
   * {@link SelectOptions.shouldApplyPrefixSuffixWhenNoLinkSelected}.
   */
  private formatResult(item: Item): string {
    if (item === this.emptyItem) {
      return this.options.shouldApplyPrefixSuffixWhenNoLinkSelected ? `${this.options.prefix}${this.options.suffix}` : '';
    }

    return `${this.options.prefix}${this.generateLink(item)}${this.options.suffix}`;
  }

  /**
   * Builds the link for a picked row.
   *
   * Only ever reached with a FILE row. Choosing a folder navigates into it instead of picking it — see
   * {@link onChooseSuggestion} — so the folder-to-folder-note path the original script carried here could
   * never run, and neither could the folder-name fallback for a row with no alias: a folder note is only
   * ever listed under an alias it actually has, so a row without one is never a folder note.
   *
   * A non-empty {@link SelectParams.linkDisplayText} wins over the row's alias: it is the text the user
   * selected before opening the picker, and keeping it is what they asked for.
   */
  private generateLink(item: Item): string {
    return generateMarkdownLink({
      alias: this.options.linkDisplayText || (item.aliases[0] ?? ''),
      app: this.app,
      sourcePathOrFile: this.options.sourcePathOrFile,
      targetPathOrFile: asFile(item.file)
    });
  }

  private getCurrentFolderNoteRelativePath(): string {
    if (!this.folderPath) {
      return '';
    }

    const folderNote = resolveFolderNote({
      app: this.app,
      config: this.options.folderNoteConfig,
      folder: getFolder({ app: this.app, pathOrFolder: this.folderPath })
    });

    if (!folderNote) {
      return '';
    }

    return folderNote.path.startsWith(`${this.folderPath}/`) ? folderNote.path.slice(this.folderPath.length + 1) : '';
  }

  private isExcluded(file: TAbstractFile): boolean {
    return this.pathSettings.isPathIgnored(file.path, isFolder(file));
  }

  private isFolderNote(file: TAbstractFile): boolean {
    return isFile(file) && file.parent !== null
      && resolveFolderNote({ app: this.app, config: this.options.folderNoteConfig, folder: file.parent })?.path === file.path;
  }

  /**
   * Re-roots the picker at a folder, in place.
   *
   * The query is cleared: it was typed to FIND this folder, and inside it it means nothing.
   *
   * @param folderPath - The folder to root at.
   */
  private navigateTo(folderPath: string): void {
    // Normalized because the vault ROOT's path is `/`, and `..` out of a top-level folder lands on it.
    // Left as `/` it is truthy, so the picker would look for a parent the root does not have and would
    // slice two characters off every row's relative path.
    this.folderPath = normalizeFolderPath(folderPath);
    this.shouldShowOnlyFolders = false;
    this.inputEl.value = '';
    this.update();
  }

  private async readTitle(file: TFile): Promise<string> {
    if (!this.options.titlePropertyName) {
      return file.basename;
    }

    const frontmatter = await getFrontmatterSafe(this.app, file);
    const title: unknown = frontmatter[this.options.titlePropertyName];
    return typeof title === 'string' ? title : file.basename;
  }

  private readUpdated(file: TAbstractFile, frontmatter: FrontMatterCache | undefined): string {
    if (this.options.updatedPropertyName) {
      const updated: unknown = frontmatter?.[this.options.updatedPropertyName];
      if (typeof updated === 'string') {
        return updated;
      }
    }

    // Zero-padded so it still sorts lexicographically alongside the ISO strings a frontmatter property
    // holds — the comparator does one `localeCompare` and must not care which source a value came from.
    return isFile(file) ? String(file.stat.mtime).padStart(EPOCH_DIGITS, '0') : '';
  }

  /**
   * Shows the highlighted row's file in the preview pane, while the pane is on.
   *
   * Reads the highlight off the DOM: Obsidian's chooser owns it, and the row element is the one thing every
   * way of moving it touches.
   */
  private refreshPreview(): void {
    if (!this.shouldShowPreview) {
      return;
    }

    const selectedRowEl = this.resultContainerEl.querySelector(SELECTED_ROW_SELECTOR);
    const item = selectedRowEl ? this.rowItems.get(selectedRowEl) : undefined;
    invokeAsyncSafely(() => this.notePreviewComponent.show(item?.file ?? null));
  }

  /**
   * Spell-checks the box while — and only while — it can NAME a note.
   *
   * The box doubles as the new note's title: `createNewAsync` takes `inputEl.value` verbatim when it is
   * non-empty, and only falls back to a prompt when it is not. So while `Create new` is on offer this is a
   * name field, and every other name-entry surface — Obsidian's inline title and file-explorer rename, and
   * this picker's own fallback prompt — follows `Editor > Spellcheck`.
   *
   * Keyed on the same condition `createNew` guards on, so the attribute cannot drift from whether the
   * offer is actually being made. `update()` is the single funnel every toggle runs through, which is why
   * this tracks a mid-open switch into folders-only without a second call site.
   */
  private refreshSpellcheck(): void {
    const canNameANote = !this.shouldShowOnlyFolders && this.options.shouldAllowCreate;
    applySpellcheckMode({
      app: this.app,
      element: this.inputEl,
      spellcheckMode: canNameANote ? SpellcheckMode.FollowObsidianSetting : SpellcheckMode.Off
    });
  }

  private toggleIncludeAllFiles(): boolean {
    if (this.shouldShowOnlyFolders) {
      return true;
    }

    this.shouldIncludeAllFiles = !this.shouldIncludeAllFiles;
    this.update();
    return false;
  }

  private toggleIncludeSubfolders(): boolean {
    if (this.shouldShowOnlyFolders) {
      return true;
    }

    this.includeSubfolders = !this.includeSubfolders;
    this.update();
    return false;
  }

  private togglePreview(): boolean {
    this.shouldShowPreview = !this.shouldShowPreview;
    this.notePreviewComponent.el.toggle(this.shouldShowPreview);

    if (this.shouldShowPreview) {
      this.refreshPreview();
    } else {
      // Dropped rather than kept, so a note edited meanwhile is not shown stale when the pane comes back.
      this.notePreviewComponent.clear();
    }

    this.modalCommands.refresh();
    return false;
  }

  private toggleShowOnlyFolders(): boolean {
    this.shouldShowOnlyFolders = !this.shouldShowOnlyFolders;
    this.update();
    return false;
  }

  private toggleSortByUpdatedDate(): boolean {
    this.shouldSortByUpdatedDate = !this.shouldSortByUpdatedDate;
    this.update();
    return false;
  }

  private update(): void {
    // Re-STATED, never rebuilt: replacing the strip on every keystroke would replace an element the
    // pointer may be about to click.
    this.modalCommands.refresh();
    this.refreshSpellcheck();
    this.items = this.buildItems();

    // Re-runs `getSuggestions` against the unchanged query, which is how a toggle repaints the list.
    this.inputEl.dispatchEvent(new InputEvent('input'));
  }
}

/**
 * Wide enough for any millisecond epoch this side of the year 5138, so padded values keep sorting
 * correctly for as long as the format itself does.
 */
const EPOCH_DIGITS = 13;

function createEmptyItem(file: TAbstractFile): Item {
  return {
    aliases: [],
    file,
    isFolder: true,
    lowerCaseExtension: '',
    lowerCasePathParts: [],
    lowerCaseRelativePath: '',
    lowerCaseTitles: [],
    relativePath: '',
    updated: ''
  };
}

function normalizeFolderPath(folderPath: string): string {
  return folderPath.replace(/^\/+/, '').replace(/\/+$/, '');
}
