import type { FolderNoteConfig } from '@mnaoumov/obsidian-lib/folder-note';
import type {
  App as AppOriginal,
  KeymapEventHandler,
  TFile,
  TFolder
} from 'obsidian';

import { FolderNoteLocation } from '@mnaoumov/obsidian-lib/folder-note';
import { noopAsync } from '@mnaoumov/typescript-lib/function';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import {
  App,
  Platform,
  Scope
} from 'obsidian-test-mocks/obsidian';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { Item } from './item.ts';
import type { SelectParams } from './select.ts';

const {
  generateMarkdownLink,
  getFrontmatterSafe,
  prompt
} = vi.hoisted(() => ({
  generateMarkdownLink: vi.fn(),
  getFrontmatterSafe: vi.fn(),
  prompt: vi.fn()
}));

// Stubbed to skip the plugin-context initialization, but it still ADDS the classes: the control strip is
// addressed by them, so a no-op mock would make every assertion about it vacuous.
vi.mock('@mnaoumov/obsidian-lib/plugin/plugin-context', () => ({
  addPluginCssClasses: (el: HTMLElement, cssClasses?: string | string[]): void => {
    el.addClass(...(typeof cssClasses === 'string' ? [cssClasses] : cssClasses ?? []));
  }
}));
vi.mock('@mnaoumov/obsidian-lib/link', () => ({ generateMarkdownLink }));
vi.mock('@mnaoumov/obsidian-lib/modals/prompt', () => ({ prompt }));
vi.mock('@mnaoumov/obsidian-lib/metadata-cache', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getFrontmatterSafe
}));

// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import {
  PARENT_RELATIVE_PATH,
  SegmentMatchMode
} from './item.ts';
// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import { LinkPickerModal } from './link-picker-modal.ts';

/**
 * The two actions plus the five toggles.
 */
const CONTROL_COUNT = 7;

/**
 * The layout every folder-note plugin supports, and the one the picker is most often pointed at.
 */
const FOLDER_NOTE_CONFIG: FolderNoteConfig = {
  extensions: ['md'],
  isHidden: false,
  location: FolderNoteLocation.InsideFolder,
  resolveName: (folder: TFolder): string => folder.name
};

interface GenerateMarkdownLinkParams {
  readonly alias: string;
  readonly targetPathOrFile: TFile;
}

interface HotkeyRegistration {
  readonly key: string;
  readonly listener: ($event: KeyboardEvent, context: never) => unknown;
  readonly modifier: string;
  readonly scope: unknown;
}

interface RecentFileTrackerLike {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The tests replace the recent-file history to exercise ranking changes.
  lastOpenFiles: string[];
}

interface RecentFileTrackerMock {
  readonly workspace: WorkspaceWithRecentFiles;
}

interface TestableModal {
  readonly getSuggestions: (query: string) => Item[];
  readonly inputEl: HTMLInputElement;
  readonly modalEl: HTMLElement;
  readonly onChooseSuggestion: (item: Item, $event: KeyboardEvent | MouseEvent) => void;
  readonly onClose: () => void;
  readonly onOpen: () => void;
  readonly renderSuggestion: (item: Item, el: HTMLElement) => void;
  readonly resultContainerEl: HTMLElement;
  readonly scope: unknown;
  readonly selectSuggestion: (item: Item, $event: KeyboardEvent | MouseEvent) => void;
}

interface WorkspaceWithRecentFiles {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The test setup installs the recent-file tracker on the workspace mock.
  recentFileTracker: RecentFileTrackerLike;
}

let app: AppOriginal;
let appMock: App;
let registrations: HotkeyRegistration[];
let reject: ReturnType<typeof vi.fn>;
let resolve: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  registrations = [];
  vi.spyOn(Scope.prototype, 'register').mockImplementation(function captureRegistration(this: unknown, modifiers, key, listener) {
    registrations.push({
      key: key ?? '',
      listener: castTo<HotkeyRegistration['listener']>(listener),
      modifier: modifiers?.join(',') ?? '',
      scope: this
    });
    return castTo<KeymapEventHandler>({});
  });
  appMock = App.createConfigured__();
  app = appMock.asOriginalType__();
  castTo<RecentFileTrackerMock>(app).workspace.recentFileTracker = { lastOpenFiles: [] };
  reject = vi.fn();
  resolve = vi.fn();
  generateMarkdownLink.mockImplementation((params: GenerateMarkdownLinkParams) => params.alias ? `[[${params.targetPathOrFile.path}|${params.alias}]]` : `[[${params.targetPathOrFile.path}]]`);
  getFrontmatterSafe.mockResolvedValue({});
  prompt.mockResolvedValue(null);
  buildVault();
});

describe('LinkPickerModal', () => {
  describe('the placeholder', () => {
    it('should use the placeholder the caller gave', () => {
      expect(createModal({ placeholder: 'Who?' }).inputEl.placeholder).toBe('Who?');
    });

    it('should not fall back to the prefix, which is output formatting rather than a label', () => {
      expect(createModal({ prefix: 'Person: ' }).inputEl.placeholder).toBe('Select note file to link');
    });

    it('should fall back to a generic prompt', () => {
      expect(createModal({}).inputEl.placeholder).toBe('Select note file to link');
    });
  });

  describe('opening', () => {
    it('should seed the input with the query the caller supplied', () => {
      const modal = createModal({ initialQuery: 'Ada' });

      modal.onOpen();

      expect(modal.inputEl.value).toBe('Ada');
    });

    it('should rank a recently opened note above one that was not', () => {
      castTo<RecentFileTrackerMock>(app).workspace.recentFileTracker.lastOpenFiles = ['Notes/Bob.md'];
      const modal = createModal({ folderPath: 'Notes' });

      modal.onOpen();

      expect(relativePaths(modal.getSuggestions('')).indexOf('Bob.md')).toBeLessThan(relativePaths(modal.getSuggestions('')).indexOf('Ada.md'));
    });

    it('should keep the first position of a path Obsidian lists twice', () => {
      castTo<RecentFileTrackerMock>(app).workspace.recentFileTracker.lastOpenFiles = ['Notes/Bob.md', 'Notes/Ada.md', 'Notes/Bob.md'];
      const modal = createModal({ folderPath: 'Notes' });

      modal.onOpen();

      expect(relativePaths(modal.getSuggestions('')).indexOf('Bob.md')).toBeLessThan(relativePaths(modal.getSuggestions('')).indexOf('Ada.md'));
    });
  });

  describe('what the picker shows', () => {
    it('should list the folder\'s own contents, not the whole vault', () => {
      const modal = openModal({ folderPath: 'Notes' });

      expect(relativePaths(modal.getSuggestions(''))).toContain('Ada.md');
      expect(relativePaths(modal.getSuggestions(''))).not.toContain('Root.md');
    });

    it('should offer a way back out of a folder it was opened inside', () => {
      const modal = openModal({ folderPath: 'Notes/Deep' });

      expect(relativePaths(modal.getSuggestions(''))).toContain(PARENT_RELATIVE_PATH);
    });

    it('should offer no way out of the vault root', () => {
      const modal = openModal({});

      expect(relativePaths(modal.getSuggestions(''))).not.toContain(PARENT_RELATIVE_PATH);
    });

    it('should hide non-markdown files, which are not things you link to by name', () => {
      const modal = openModal({ folderPath: 'Notes' });

      expect(relativePaths(modal.getSuggestions(''))).not.toContain('image.png');
    });

    it('should hide a path the settings exclude', () => {
      const modal = openModal({ excludedPathPatterns: ['Notes/Deep'] });

      expect(relativePaths(modal.getSuggestions(''))).not.toContain('Notes/Deep');
    });

    it('should hide a folder a glob names at any depth', () => {
      const modal = openModal({ excludedPathPatterns: ['deep/'] });

      expect(relativePaths(modal.getSuggestions(''))).not.toContain('Notes/Deep');
    });

    it('should hide a path a regular expression matches', () => {
      const modal = openModal({ excludedPathPatterns: ['/eep$/'] });

      expect(relativePaths(modal.getSuggestions(''))).not.toContain('Notes/Deep');
    });

    it('should ignore an empty exclusion pattern rather than hiding everything', () => {
      const modal = openModal({ excludedPathPatterns: [''] });

      expect(relativePaths(modal.getSuggestions('')).length).toBeGreaterThan(0);
    });

    it('should show a nested note once subfolders are included', () => {
      const modal = openModal({
        folderPath: 'Notes',
        includeSubfolders: true
      });

      expect(relativePaths(modal.getSuggestions(''))).toContain('Deep/Carl.md');
    });

    it('should not list the folder it is already inside among that folder\'s own contents', () => {
      // `Vault.recurseChildren` hands the callback the folder it was given BEFORE its descendants.
      // Without skipping it, the folder would appear as an empty-named row inside itself.
      const modal = openModal({
        folderPath: 'Notes',
        includeSubfolders: true
      });

      expect(relativePaths(modal.getSuggestions(''))).not.toContain('');
    });

    it('should offer one row per alias, plus one for the note\'s own name', () => {
      appMock.metadataCache.setCache__('Notes/Ada.md', { frontmatter: { aliases: ['Lovelace'] } });
      const modal = openModal({ folderPath: 'Notes' });

      expect(aliasesOf(modal.getSuggestions(''), 'Ada.md')).toEqual([[], ['Lovelace']]);
    });

    it('should not offer a folder note under its own name, since its folder already reaches it', () => {
      const modal = openModal({ folderPath: 'Notes' });

      expect(aliasesOf(modal.getSuggestions(''), 'Notes.md')).toEqual([]);
    });

    it('should drop a folder alias that merely repeats the folder\'s name', () => {
      appMock.metadataCache.setCache__('Notes/Notes.md', { frontmatter: { aliases: ['Notes', 'Writing'] } });
      const modal = openModal({});

      expect(aliasesOf(modal.getSuggestions(''), 'Notes')).toEqual([['Writing']]);
    });
  });

  describe('toggles', () => {
    it('should show non-markdown files once they are asked for', () => {
      const modal = openModal({ folderPath: 'Notes' });

      pressHotkey(modal, 'Alt', '2');

      expect(relativePaths(modal.getSuggestions(''))).toContain('image.png');
    });

    it('should reach into subfolders once they are asked for', () => {
      const modal = openModal({ folderPath: 'Notes' });

      pressHotkey(modal, 'Alt', '3');

      expect(relativePaths(modal.getSuggestions(''))).toContain('Deep/Carl.md');
    });

    it('should show only folders once asked, so a folder can be reached without reading past its notes', () => {
      const modal = openModal({ folderPath: 'Notes' });

      pressHotkey(modal, 'Alt', '4');

      // The way out survives the filter deliberately: the mode is for navigating, and a mode you cannot
      // leave would be a trap.
      expect(relativePaths(modal.getSuggestions(''))).toEqual([PARENT_RELATIVE_PATH, 'Deep']);
    });

    it('should ignore the other toggles while showing only folders, since they would empty the list', () => {
      const modal = openModal({ folderPath: 'Notes' });

      pressHotkey(modal, 'Alt', '4');
      pressHotkey(modal, 'Alt', '2');
      pressHotkey(modal, 'Alt', '3');

      expect(relativePaths(modal.getSuggestions(''))).toEqual([PARENT_RELATIVE_PATH, 'Deep']);
    });

    it('should disable the toggles it ignores while showing only folders, rather than silently doing nothing', () => {
      const modal = openModal({ folderPath: 'Notes' });

      pressHotkey(modal, 'Alt', '4');

      expect(disabledControlLabels(modal)).toEqual(['No link', 'Create new', 'All files', 'Subfolders']);
    });

    it('should consume the key it acted on, so the digit is not also typed into the search box', () => {
      const modal = openModal({});

      // Obsidian types the character unless the handler says it took the key. Left unsaid, `Alt + 3`
      // also filters the list by `3` — and `Alt + 1`, which closes the picker, types into the note.
      expect(pressHotkey(modal, 'Alt', '1')).toBe(false);
      expect(pressHotkey(openModal({}), 'Alt', '2')).toBe(false);
      expect(pressHotkey(openModal({}), 'Alt', '3')).toBe(false);
      expect(pressHotkey(openModal({}), 'Alt', '4')).toBe(false);
      expect(pressHotkey(openModal({}), 'Alt', '5')).toBe(false);
      expect(pressHotkey(openModal({}), 'Alt', '6')).toBe(false);
      expect(pressHotkey(openModal({}), 'Shift', 'Enter')).toBe(false);
    });

    it('should hand the key back for a toggle it declines while showing only folders', () => {
      const modal = openModal({});

      pressHotkey(modal, 'Alt', '4');

      // `true`, the same way `createNew` declines — Obsidian consumes on `false` and hands the key back on
      // anything else, so all six say so the one way.
      expect(pressHotkey(modal, 'Alt', '1')).toBe(true);
      expect(pressHotkey(modal, 'Alt', '2')).toBe(true);
      expect(pressHotkey(modal, 'Alt', '3')).toBe(true);
    });
  });

  describe('the control strip', () => {
    it('should offer every hotkey as a control, since a phone has no `Alt` key to press', () => {
      expect(controlLabels(openModal({}))).toEqual([
        'No link',
        'Create new',
        'All files',
        'Subfolders',
        'Folders only',
        'By date',
        'Preview'
      ]);
    });

    it('should name the setting rather than what pressing would do next', () => {
      // The instruction bar this replaced had to flip its wording — `Include subfolders` became
      // `Exclude subfolders` once it was on. A control carries its state instead, so the label holds
      // still and only the pressed look changes.
      const modal = openModal({});

      clickControl(modal, 'Subfolders');

      expect(controlLabels(modal)).toContain('Subfolders');
      expect(activeControlLabels(modal)).toContain('Subfolders');
    });

    it('should show which toggles are on', () => {
      const modal = openModal({ includeSubfolders: true });

      expect(activeControlLabels(modal)).toEqual(['Subfolders', 'By date']);
    });

    it('should never mark an action as on, since an action carries no state', () => {
      const modal = openModal({});

      expect(activeControlLabels(modal)).not.toContain('No link');
      expect(activeControlLabels(modal)).not.toContain('Create new');
    });

    it('should do by click exactly what the hotkey does', () => {
      const clicked = openModal({ folderPath: 'Notes' });
      const pressed = openModal({ folderPath: 'Notes' });

      clickControl(clicked, 'Subfolders');
      pressHotkey(pressed, 'Alt', '3');

      expect(relativePaths(clicked.getSuggestions(''))).toEqual(relativePaths(pressed.getSuggestions('')));
    });

    it('should decline the link when the `No link` control is clicked', () => {
      const modal = openModal({ folderPath: 'Notes' });

      clickControl(modal, 'No link');

      expect(resolve).toHaveBeenCalledWith('');
    });

    it('should create a note when the `Create new` control is clicked', async () => {
      const createNote = vi.fn(() => Promise.resolve(createdFile('Notes/New.md')));
      const modal = openModal({
        createNote,
        folderPath: 'Notes'
      });
      modal.inputEl.value = 'New';

      clickControl(modal, 'Create new');
      await vi.waitFor(() => {
        expect(resolve).toHaveBeenCalled();
      });

      expect(createNote).toHaveBeenCalledWith('Notes', 'New');
    });

    it('should show files that are not notes when `All files` is clicked', () => {
      const modal = openModal({ folderPath: 'Notes' });

      clickControl(modal, 'All files');

      expect(relativePaths(modal.getSuggestions(''))).toContain('image.png');
    });

    it('should leave only the folders when `Folders only` is clicked', () => {
      const modal = openModal({ folderPath: 'Notes' });

      clickControl(modal, 'Folders only');

      expect(relativePaths(modal.getSuggestions(''))).toEqual([PARENT_RELATIVE_PATH, 'Deep']);
    });

    it('should stop ordering by date when `By date` is clicked', () => {
      appMock.metadataCache.setCache__('Notes/Ada.md', { frontmatter: { updated: '2020-01-01' } });
      appMock.metadataCache.setCache__('Notes/Bob.md', { frontmatter: { updated: '2030-01-01' } });
      const modal = openModal({
        folderPath: 'Notes',
        updatedPropertyName: 'updated'
      });

      clickControl(modal, 'By date');

      expect(relativePaths(modal.getSuggestions('')).indexOf('Ada.md')).toBeLessThan(relativePaths(modal.getSuggestions('')).indexOf('Bob.md'));
    });

    it('should disable creation the caller turned off, rather than hiding it', () => {
      const modal = openModal({ shouldAllowCreate: false });

      expect(controlLabels(modal)).toContain('Create new');
      expect(disabledControlLabels(modal)).toEqual(['Create new']);
    });

    it('should show each control\'s hotkey where there is a keyboard to press it on', () => {
      // The library's format, not one of ours: `ModalCommandBuilder` renders the hint, and every picker
      // built on it shows it this way.
      expect(controlHotkeys(openModal({}))).toEqual([
        'alt 1',
        'shift ↵',
        'alt 2',
        'alt 3',
        'alt 4',
        'alt 5',
        'alt 6'
      ]);
    });

    it('should not offer a hotkey on a phone, where none can be pressed', () => {
      vi.spyOn(Platform, 'isMobile', 'get').mockReturnValue(true);

      const modal = openModal({});

      expect(controlHotkeys(modal)).toEqual([]);
      expect(controlLabels(modal)).toHaveLength(CONTROL_COUNT);
    });

    it('should keep the input focused, so a click does not end a search mid-word', () => {
      const modal = openModal({});
      const event_ = new MouseEvent('mousedown', { cancelable: true });

      controlButton(modal, 'Subfolders').dispatchEvent(event_);

      expect(event_.defaultPrevented).toBe(true);
    });
  });

  describe('choosing', () => {
    it('should descend into a chosen folder rather than picking it', () => {
      const modal = openModal({});

      modal.selectSuggestion(itemFor(modal, 'Notes'), mouseEvent());

      expect(resolve).not.toHaveBeenCalled();
      expect(relativePaths(modal.getSuggestions(''))).toContain('Ada.md');
    });

    it('should list the vault root properly after climbing out of a top-level folder', () => {
      // The root's path is `/`, not the empty string. Left as it comes, it reads as a folder with a
      // parent and two leading characters to strip, which mangles every row on the way back out.
      const modal = openModal({ folderPath: 'Notes' });

      modal.selectSuggestion(itemFor(modal, PARENT_RELATIVE_PATH), mouseEvent());

      expect(relativePaths(modal.getSuggestions(''))).toContain('Root.md');
      expect(relativePaths(modal.getSuggestions(''))).not.toContain(PARENT_RELATIVE_PATH);
    });

    it('should leave folders-only mode when descending, since the point was to get here', () => {
      const modal = openModal({});

      pressHotkey(modal, 'Alt', '4');
      modal.selectSuggestion(itemFor(modal, 'Notes'), mouseEvent());

      expect(relativePaths(modal.getSuggestions(''))).toContain('Ada.md');
    });

    it('should resolve with a link to the chosen note', () => {
      const modal = openModal({ folderPath: 'Notes' });

      modal.onChooseSuggestion(itemFor(modal, 'Ada.md'), mouseEvent());

      expect(resolve).toHaveBeenCalledWith('[[Notes/Ada.md]]');
    });

    it('should wrap the link in the prefix and the suffix', () => {
      const modal = openModal({
        folderPath: 'Notes',
        prefix: 'Person: ',
        suffix: ' (done)'
      });

      modal.onChooseSuggestion(itemFor(modal, 'Ada.md'), mouseEvent());

      expect(resolve).toHaveBeenCalledWith('Person: [[Notes/Ada.md]] (done)');
    });

    it('should take a prefix that is not a property key, since it is a plain string', () => {
      const modal = openModal({
        folderPath: 'Notes',
        prefix: '- '
      });

      modal.onChooseSuggestion(itemFor(modal, 'Ada.md'), mouseEvent());

      expect(resolve).toHaveBeenCalledWith('- [[Notes/Ada.md]]');
    });

    it('should carry the picked alias into the link', () => {
      appMock.metadataCache.setCache__('Notes/Ada.md', { frontmatter: { aliases: ['Lovelace'] } });
      const modal = openModal({ folderPath: 'Notes' });

      modal.onChooseSuggestion(lovelaceAliasRowOfAda(modal), mouseEvent());

      expect(resolve).toHaveBeenCalledWith('[[Notes/Ada.md|Lovelace]]');
    });

    it('should use the given display text in place of the picked alias', () => {
      appMock.metadataCache.setCache__('Notes/Ada.md', { frontmatter: { aliases: ['Lovelace'] } });
      const modal = openModal({ folderPath: 'Notes', linkDisplayText: 'the countess' });

      modal.onChooseSuggestion(lovelaceAliasRowOfAda(modal), mouseEvent());

      expect(resolve).toHaveBeenCalledWith('[[Notes/Ada.md|the countess]]');
    });

    it('should use the given display text for a row with no alias', () => {
      const modal = openModal({ folderPath: 'Notes', linkDisplayText: 'Ada' });

      modal.onChooseSuggestion(itemFor(modal, 'Ada.md'), mouseEvent());

      expect(resolve).toHaveBeenCalledWith('[[Notes/Ada.md|Ada]]');
    });

    it('should navigate into a folder even while showing only folders, rather than linking to it', () => {
      const modal = openModal({ folderPath: 'Notes' });

      pressHotkey(modal, 'Alt', '4');
      modal.selectSuggestion(itemFor(modal, 'Deep'), mouseEvent());

      expect(resolve).not.toHaveBeenCalled();
      expect(relativePaths(modal.getSuggestions(''))).toContain('Carl.md');
    });

    it('should resolve empty when the empty row is chosen, which is how you decline a link', () => {
      const modal = openModal({ folderPath: 'Notes' });

      pressHotkey(modal, 'Alt', '1');

      expect(resolve).toHaveBeenCalledWith('');
    });

    it('should drop the prefix and suffix when the empty row is chosen, rather than leaving a dangling key', () => {
      const modal = openModal({
        folderPath: 'Notes',
        prefix: 'Person: ',
        suffix: ' (done)'
      });

      pressHotkey(modal, 'Alt', '1');

      expect(resolve).toHaveBeenCalledWith('');
    });

    it('should still emit them when asked to, for a document that needs the key present regardless', () => {
      const modal = openModal({
        folderPath: 'Notes',
        prefix: 'Person: ',
        shouldApplyPrefixSuffixWhenNoLinkSelected: true,
        suffix: ' (done)'
      });

      pressHotkey(modal, 'Alt', '1');

      expect(resolve).toHaveBeenCalledWith('Person:  (done)');
    });

    it('should not offer the empty row while showing only folders', () => {
      const modal = openModal({ folderPath: 'Notes' });

      pressHotkey(modal, 'Alt', '4');
      pressHotkey(modal, 'Alt', '1');

      expect(resolve).not.toHaveBeenCalled();
    });
  });

  describe('dismissing', () => {
    it('should reject, so a caller can tell a dismissal from an empty pick', () => {
      const modal = openModal({});

      modal.onClose();

      expect(reject).toHaveBeenCalledOnce();
    });

    it('should not reject after a pick', () => {
      const modal = openModal({ folderPath: 'Notes' });

      modal.selectSuggestion(itemFor(modal, 'Ada.md'), mouseEvent());
      modal.onClose();

      expect(reject).not.toHaveBeenCalled();
    });

    it('should still reject after navigating, since navigating is not choosing', () => {
      // Navigation used to go through `selectSuggestion`, which marked the picker as having produced a
      // result — so dismissing it after one drill-in left the caller's promise pending forever.
      const modal = openModal({});

      modal.selectSuggestion(itemFor(modal, 'Notes'), mouseEvent());
      modal.onClose();

      expect(reject).toHaveBeenCalledOnce();
    });

    it('should reject once, however many times it is closed', () => {
      const modal = openModal({});

      modal.onClose();
      modal.onClose();

      expect(reject).toHaveBeenCalledOnce();
    });
  });

  describe('creating a note', () => {
    it('should create the note the typed text names', async () => {
      const created = createdFile('Notes/New.md');
      const createNote = vi.fn(() => Promise.resolve(created));
      const modal = openModal({
        createNote,
        folderPath: 'Notes'
      });
      modal.inputEl.value = 'New';

      await pressCreate(modal);

      expect(createNote).toHaveBeenCalledWith('Notes', 'New');
      expect(resolve).toHaveBeenCalledWith('[[Notes/New.md|New]]');
    });

    it('should ask for a title when nothing was typed', async () => {
      prompt.mockResolvedValue('Asked');
      const createNote = vi.fn(() => Promise.resolve(createdFile('Notes/Asked.md')));
      const modal = openModal({
        createNote,
        folderPath: 'Notes'
      });

      await pressCreate(modal);

      expect(createNote).toHaveBeenCalledWith('Notes', 'Asked');
    });

    it('should reject when the title prompt is dismissed', async () => {
      const modal = openModal({ folderPath: 'Notes' });

      await pressCreate(modal);

      expect(reject).toHaveBeenCalledOnce();
    });

    it('should label the new note with its title property when the vault has one', async () => {
      getFrontmatterSafe.mockResolvedValue({ title: 'The Title' });
      const modal = openModal({
        createNote: vi.fn(() => Promise.resolve(createdFile('Notes/New.md'))),
        folderPath: 'Notes',
        titlePropertyName: 'title'
      });
      modal.inputEl.value = 'New';

      await pressCreate(modal);

      expect(resolve).toHaveBeenCalledWith('[[Notes/New.md|The Title]]');
    });

    it('should fall back to the file name when the title property holds something else', async () => {
      getFrontmatterSafe.mockResolvedValue({ title: 42 });
      const modal = openModal({
        createNote: vi.fn(() => Promise.resolve(createdFile('Notes/New.md'))),
        folderPath: 'Notes',
        titlePropertyName: 'title'
      });
      modal.inputEl.value = 'New';

      await pressCreate(modal);

      expect(resolve).toHaveBeenCalledWith('[[Notes/New.md|New]]');
    });

    it('should leave `Shift + Enter` to Obsidian while showing only folders', () => {
      const modal = openModal({ folderPath: 'Notes' });

      pressHotkey(modal, 'Alt', '4');

      expect(pressHotkey(modal, 'Shift', 'Enter')).toBe(true);
    });

    it('should leave `Shift + Enter` to Obsidian when creation is turned off', () => {
      const modal = openModal({ shouldAllowCreate: false });

      expect(pressHotkey(modal, 'Shift', 'Enter')).toBe(true);
    });
  });

  describe('ordering by updated date', () => {
    it('should read the configured property', () => {
      appMock.metadataCache.setCache__('Notes/Ada.md', { frontmatter: { updated: '2020-01-01' } });
      appMock.metadataCache.setCache__('Notes/Bob.md', { frontmatter: { updated: '2030-01-01' } });
      const modal = openModal({
        folderPath: 'Notes',
        updatedPropertyName: 'updated'
      });

      expect(relativePaths(modal.getSuggestions('')).indexOf('Bob.md')).toBeLessThan(relativePaths(modal.getSuggestions('')).indexOf('Ada.md'));
    });

    it('should stop ordering by date once that is switched off', () => {
      appMock.metadataCache.setCache__('Notes/Ada.md', { frontmatter: { updated: '2020-01-01' } });
      appMock.metadataCache.setCache__('Notes/Bob.md', { frontmatter: { updated: '2030-01-01' } });
      const modal = openModal({
        folderPath: 'Notes',
        updatedPropertyName: 'updated'
      });

      pressHotkey(modal, 'Alt', '5');

      expect(relativePaths(modal.getSuggestions('')).indexOf('Ada.md')).toBeLessThan(relativePaths(modal.getSuggestions('')).indexOf('Bob.md'));
    });

    it('should ignore a property holding something that is not a timestamp', () => {
      appMock.metadataCache.setCache__('Notes/Ada.md', { frontmatter: { updated: 42 } });
      const modal = openModal({
        folderPath: 'Notes',
        updatedPropertyName: 'updated'
      });

      expect(relativePaths(modal.getSuggestions(''))).toContain('Ada.md');
    });
  });

  describe('rendering a row', () => {
    it('should mark a folder as one', () => {
      const modal = openModal({});
      const el = createDiv();

      modal.renderSuggestion(itemFor(modal, 'Notes'), el);

      expect(el.textContent).toContain('Notes');
    });

    it('should show each alias on its own line', () => {
      appMock.metadataCache.setCache__('Notes/Ada.md', { frontmatter: { aliases: ['Lovelace'] } });
      const modal = openModal({ folderPath: 'Notes' });
      const el = createDiv();

      modal.renderSuggestion(lovelaceAliasRowOfAda(modal), el);

      expect(el.querySelectorAll('div')).toHaveLength(1);
    });

    it('should render no alias line for the row that is the note\'s own name', () => {
      const modal = openModal({ folderPath: 'Notes' });
      const el = createDiv();

      modal.renderSuggestion(itemFor(modal, 'Ada.md'), el);

      expect(el.querySelectorAll('div')).toHaveLength(0);
    });

    it('should render no line for a blank alias in the folder note\'s frontmatter', () => {
      // A folder row carries its folder note's aliases wholesale.
      // Obsidian's parseFrontMatterAliases drops a blank entry, so none ever reaches the renderer.
      appMock.metadataCache.setCache__('Notes/Notes.md', { frontmatter: { aliases: ['', 'Writing'] } });
      const modal = openModal({});
      const el = createDiv();

      modal.renderSuggestion(itemFor(modal, 'Notes'), el);

      expect(el.querySelectorAll('div')).toHaveLength(1);
    });
  });

  describe('the folder note of the folder it is opened at', () => {
    it('should sort that folder note first, so the folder itself is the easiest thing to link', () => {
      const modal = openModal({
        folderPath: 'Notes/Deep',
        includeSubfolders: true
      });
      appMock.metadataCache.setCache__('Notes/Deep/Deep.md', { frontmatter: { aliases: ['Depths'] } });

      expect(relativePaths(openModal({ folderPath: 'Notes/Deep' }).getSuggestions(''))[0]).toBe(PARENT_RELATIVE_PATH);
      expect(relativePaths(modal.getSuggestions(''))).toContain('Carl.md');
    });

    it('should cope with a folder that has no folder note at all', () => {
      const modal = openModal({ folderPath: 'Notes/Deep/Empty' });

      expect(relativePaths(modal.getSuggestions(''))).toEqual([PARENT_RELATIVE_PATH]);
    });

    it('should ignore a folder note that lives beside its folder rather than inside it', () => {
      appMock.vault.createSync__('Notes/Deep2.md', '');
      appMock.vault.createFolderSync__('Notes/Deep2');
      appMock.vault.createSync__('Notes/Deep2/Inner.md', '');
      const modal = openModal({
        folderNoteConfig: {
          extensions: ['md'],
          isHidden: false,
          location: FolderNoteLocation.ParentFolder,
          resolveName: (folder: TFolder): string => folder.name
        },
        folderPath: 'Notes/Deep2'
      });

      expect(relativePaths(modal.getSuggestions(''))).toEqual([PARENT_RELATIVE_PATH, 'Inner.md']);
    });
  });

  describe('the folder path it is opened at', () => {
    it('should accept a path written with slashes around it', () => {
      const modal = openModal({ folderPath: '/Notes/' });

      expect(relativePaths(modal.getSuggestions(''))).toContain('Ada.md');
    });
  });

  /*
   * Obsidian's chooser owns the highlight and marks the row with `is-selected`; the mock renders no rows, so
   * these cases build the rows the way the chooser does — through `renderSuggestion` — and move the class.
   */
  describe('the preview pane', () => {
    it('should stay hidden until asked for', () => {
      expect(isPreviewShown(openModal({}))).toBe(false);
    });

    it('should show the highlighted row\'s note once `Preview` is clicked', async () => {
      const modal = openModal({ folderPath: 'Notes' });
      highlightRow(modal, 'Ada.md');

      clickControl(modal, 'Preview');

      expect(isPreviewShown(modal)).toBe(true);
      expect(activeControlLabels(modal)).toContain('Preview');
      await vi.waitFor(() => {
        expect(previewedPath(modal)).toBe('Notes/Ada.md');
      });
    });

    it('should follow the highlight as it moves', async () => {
      const modal = openModal({ folderPath: 'Notes' });
      highlightRow(modal, 'Ada.md');
      pressHotkey(modal, 'Alt', '6');

      highlightRow(modal, 'Bob.md');

      await vi.waitFor(() => {
        expect(previewedPath(modal)).toBe('Notes/Bob.md');
      });
    });

    it('should preview a folder row through its folder note', async () => {
      const modal = openModal({ folderPath: 'Notes' });
      highlightRow(modal, 'Deep');

      pressHotkey(modal, 'Alt', '6');

      await vi.waitFor(() => {
        expect(previewedPath(modal)).toBe('Notes/Deep/Deep.md');
      });
    });

    it('should say there is nothing to preview while no row is highlighted', async () => {
      const modal = openModal({ folderPath: 'Notes' });

      pressHotkey(modal, 'Alt', '6');

      await vi.waitFor(() => {
        expect(previewElement(modal).textContent).toBe('Nothing to preview.');
      });
    });

    it('should ignore the highlight while it is off', async () => {
      const modal = openModal({ folderPath: 'Notes' });

      highlightRow(modal, 'Ada.md');
      // Lets the observer deliver the change it just queued, which must find the pane off.
      await noopAsync();

      expect(previewElement(modal).childElementCount).toBe(0);
    });

    it('should empty and hide the pane when switched back off', async () => {
      const modal = openModal({ folderPath: 'Notes' });
      highlightRow(modal, 'Ada.md');
      pressHotkey(modal, 'Alt', '6');
      await vi.waitFor(() => {
        expect(previewedPath(modal)).toBe('Notes/Ada.md');
      });

      pressHotkey(modal, 'Alt', '6');

      expect(isPreviewShown(modal)).toBe(false);
      expect(previewElement(modal).childElementCount).toBe(0);
    });

    it('should stop following the highlight once the picker closes', async () => {
      const modal = openModal({ folderPath: 'Notes' });
      highlightRow(modal, 'Ada.md');
      pressHotkey(modal, 'Alt', '6');
      await vi.waitFor(() => {
        expect(previewedPath(modal)).toBe('Notes/Ada.md');
      });

      modal.onClose();
      highlightRow(modal, 'Bob.md');
      await noopAsync();

      expect(previewElement(modal).childElementCount).toBe(0);
    });

    it('should stay available while showing only folders, where a folder note is worth a look', () => {
      const modal = openModal({});

      pressHotkey(modal, 'Alt', '4');

      expect(disabledControlLabels(modal)).not.toContain('Preview');
    });
  });

  /*
   * Obsidian builds every `SuggestModal` input with a hardcoded `spellcheck="false"` and never consults
   * `Editor > Spellcheck`. Right for a box that only FINDS a note; wrong while this one can NAME the note
   * it is about to create, which is what `createNewAsync` does with `inputEl.value`.
   *
   * Every case reads the ATTRIBUTE rather than the `spellcheck` IDL property, because the hardcoded value
   * being corrected is itself an attribute, and the IDL property reports a default for a missing one.
   */
  describe('spell checking the box', () => {
    it('should follow the vault setting while a note can be named', () => {
      appMock.vault.setConfig('spellcheck', true);

      expect(openModal({}).inputEl.getAttribute('spellcheck')).toBe('true');
    });

    it('should leave the box unchecked when the vault has spell check off', () => {
      appMock.vault.setConfig('spellcheck', false);

      // Read in both directions on purpose: a single reading with the setting ON is indistinguishable
      // from a box that is simply always checked, so only the pair proves it FOLLOWS the setting.
      expect(openModal({}).inputEl.getAttribute('spellcheck')).toBe('false');
    });

    it('should leave the box unchecked when the caller turned creation off', () => {
      appMock.vault.setConfig('spellcheck', true);

      expect(openModal({ shouldAllowCreate: false }).inputEl.getAttribute('spellcheck')).toBe('false');
    });

    it('should track the `Folders only` toggle, which withdraws the offer to create', () => {
      appMock.vault.setConfig('spellcheck', true);
      const modal = openModal({});

      clickControl(modal, 'Folders only');

      expect(modal.inputEl.getAttribute('spellcheck')).toBe('false');

      clickControl(modal, 'Folders only');

      expect(modal.inputEl.getAttribute('spellcheck')).toBe('true');
    });
  });
});

function activeControlLabels(modal: TestableModal): string[] {
  return controlElements(modal).filter((buttonEl) => buttonEl.hasClass('is-active')).map((buttonEl) => readControlLabel(buttonEl));
}

function aliasesOf(items: Item[], relativePath: string): string[][] {
  return items.filter((item) => item.relativePath === relativePath).map((item) => item.aliases);
}

/**
 * Builds the vault every test reads.
 *
 * `Notes` and `Notes/Deep` carry folder notes named after themselves; `Notes/Deep/Empty` deliberately
 * does not, which is the only way to exercise a folder that cannot be linked.
 */
function buildVault(): void {
  appMock.vault.createFolderSync__('Notes');
  appMock.vault.createSync__('Notes/Notes.md', '');
  appMock.vault.createSync__('Notes/Ada.md', '');
  appMock.vault.createSync__('Notes/Bob.md', '');
  appMock.vault.createSync__('Notes/image.png', '');
  appMock.vault.createFolderSync__('Notes/Deep');
  appMock.vault.createSync__('Notes/Deep/Deep.md', '');
  appMock.vault.createSync__('Notes/Deep/Carl.md', '');
  appMock.vault.createFolderSync__('Notes/Deep/Empty');
  appMock.vault.createSync__('Root.md', '');
}

function clickControl(modal: TestableModal, label: string): void {
  controlButton(modal, label).click();
}

/**
 * Finds one control by the label a reader would click on.
 *
 * @param modal - The picker.
 * @param label - The control's label.
 * @returns The button.
 */
function controlButton(modal: TestableModal, label: string): HTMLButtonElement {
  const buttonEl = controlElements(modal).find((candidate) => readControlLabel(candidate) === label);

  if (!buttonEl) {
    throw new Error(`No control labelled ${label}.`);
  }

  return buttonEl;
}

function controlElements(modal: TestableModal): HTMLButtonElement[] {
  return [...modal.modalEl.querySelectorAll('.modal-command')].filter((el) => el.instanceOf(HTMLButtonElement));
}

function controlHotkeys(modal: TestableModal): string[] {
  return controlElements(modal).flatMap((buttonEl) => [...buttonEl.querySelectorAll('.modal-command-hotkey')].map((el) => el.textContent));
}

function controlLabels(modal: TestableModal): string[] {
  return controlElements(modal).map((buttonEl) => readControlLabel(buttonEl));
}

function createdFile(path: string): TFile {
  return castTo<TFile>(appMock.vault.createSync__(path, '').asOriginalType__());
}

function createModal(options: Partial<SelectParams>): TestableModal {
  return castTo<TestableModal>(
    new LinkPickerModal({
      options: {
        app,
        createNote: vi.fn(() => Promise.resolve(createdFile('New.md'))),
        excludedPathPatterns: [],
        folderNoteConfig: FOLDER_NOTE_CONFIG,
        folderPath: '',
        includeSubfolders: false,
        initialQuery: '',
        linkDisplayText: '',
        placeholder: '',
        prefix: '',
        segmentMatchMode: SegmentMatchMode.Substring,
        shouldAllowCreate: true,
        shouldApplyPrefixSuffixWhenNoLinkSelected: false,
        sourcePathOrFile: '',
        suffix: '',
        titlePropertyName: '',
        updatedPropertyName: '',
        ...options
      },
      reject: castTo<(this: void, reason: unknown) => void>(reject),
      resolve: castTo<(this: void, value: string) => void>(resolve)
    })
  );
}

function disabledControlLabels(modal: TestableModal): string[] {
  return controlElements(modal).filter((buttonEl) => buttonEl.disabled).map((buttonEl) => readControlLabel(buttonEl));
}

/**
 * Highlights a row the way Obsidian's chooser does: the row rendered through `renderSuggestion`, then the
 * `is-selected` class moved onto it.
 *
 * @param modal - The picker.
 * @param relativePath - The row to highlight.
 */
function highlightRow(modal: TestableModal, relativePath: string): void {
  for (const el of modal.resultContainerEl.querySelectorAll('.is-selected')) {
    el.removeClass('is-selected');
  }

  const rowEl = modal.resultContainerEl.createDiv('suggestion-item');
  modal.renderSuggestion(itemFor(modal, relativePath), rowEl);
  rowEl.addClass('is-selected');
}

function isPreviewShown(modal: TestableModal): boolean {
  return previewElement(modal).style.display !== 'none';
}

function itemFor(modal: TestableModal, relativePath: string): Item {
  const item = modal.getSuggestions('').find((candidate) => candidate.relativePath === relativePath);

  if (!item) {
    throw new Error(`No row for ${relativePath}.`);
  }

  return item;
}

function lovelaceAliasRowOfAda(modal: TestableModal): Item {
  const item = modal.getSuggestions('').find((candidate) => candidate.relativePath === 'Ada.md' && candidate.aliases[0] === 'Lovelace');

  if (!item) {
    throw new Error('No row for Ada.md aliased Lovelace.');
  }

  return item;
}

function mouseEvent(): MouseEvent {
  return new MouseEvent('click');
}

function openModal(options: Partial<SelectParams>): TestableModal {
  const modal = createModal(options);
  modal.onOpen();
  return modal;
}

async function pressCreate(modal: TestableModal): Promise<void> {
  pressHotkey(modal, 'Shift', 'Enter');
  await vi.waitFor(() => {
    expect(resolve.mock.calls.length + reject.mock.calls.length).toBeGreaterThan(0);
  });
}

/**
 * Fires a registered hotkey the way Obsidian's scope does.
 *
 * The scope mock records which key was registered but not what it was registered to run, so the
 * listeners are captured off `register` itself.
 *
 * @param modal - The modal the hotkey belongs to.
 * @param modifier - The modifier it was registered with.
 * @param key - The key.
 * @returns Whatever the listener returned, which is how one declines to consume the key.
 */
function pressHotkey(modal: TestableModal, modifier: string, key: string): unknown {
  const registration = registrations.find((candidate) => candidate.scope === modal.scope && candidate.modifier === modifier && candidate.key === key);

  if (!registration) {
    throw new Error(`No hotkey registered for ${modifier} + ${key}.`);
  }

  return registration.listener(new KeyboardEvent('keydown'), castTo<never>({}));
}

function previewedPath(modal: TestableModal): string {
  return previewElement(modal).querySelector('.link-picker-preview-path')?.textContent ?? '';
}

function previewElement(modal: TestableModal): HTMLElement {
  const el = modal.modalEl.querySelector('.link-picker-preview');

  if (!el?.instanceOf(HTMLElement)) {
    throw new Error('No preview pane.');
  }

  return el;
}

/**
 * Reads a control's label, which is its first span — the second, where there is one, is the hotkey.
 *
 * @param buttonEl - The control.
 * @returns The label.
 */
function readControlLabel(buttonEl: HTMLButtonElement): string {
  return buttonEl.querySelector('span')?.textContent ?? '';
}

function relativePaths(items: Item[]): string[] {
  return items.map((item) => item.relativePath);
}
