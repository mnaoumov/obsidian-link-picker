/**
 * @file
 *
 * Records the README's hero film: the `Insert link...` command run in a note, a folder stepped into by
 * typing, a note picked inside it, and the link landing at the caret.
 *
 * It writes PNG frames and a manifest into `demo-films/insert-link/` through `startFilm()`, and
 * `npm run capture:films` then encodes them into `images/films/` with `encode-demo-films`. The frames are
 * ignored by git; the GIF, the MP4 and the poster are committed.
 *
 * **The film ends on the frame it began with**, so the GIF does not jump when it repeats: the last step
 * puts the note's text and caret back and shoots again. `encode-demo-films --loop=fail` refuses the film
 * otherwise.
 *
 * **Every key is a trusted `pressKey`**, which is what makes this suite desktop-only: the film shows the
 * picker reacting to typing, and assigning `input.value` would film a state the input pipeline never
 * produced.
 *
 * Excluded from `npm run test:integration` by its file name, and routed by file to the
 * `capture-films:desktop` project in `scripts/vitest-config.ts`.
 */

import { startFilm } from '@mnaoumov/obsidian-dev-toolkit/demo-films/film-recorder';
import { join } from 'node:path';
import process from 'node:process';
import {
  applyObsidianTheme,
  captureObsidianScreenshot,
  evalInObsidian,
  pollInObsidian,
  readPngDimensions
} from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  beforeAll,
  describe,
  expect,
  it
} from 'vitest';

const PLUGIN_ID = 'link-picker';

/**
 * The README film shape: 1200x720 CSS pixels, shown at width 600.
 */
const WIDTH_IN_PIXELS = 1200;
const HEIGHT_IN_PIXELS = 720;

const FILMS_DIRECTORY = join(process.cwd(), 'demo-films');
const FILM_NAME = 'insert-link';

const NOTE_PATH = 'Case notes.md';
/**
 * Enough lines above the `Court: ` line that it sits below the open picker, so the place the link will
 * land stays in view the whole time the picker is up. The inline title is the note's heading, so the text
 * carries none of its own.
 */
const NOTE_CONTENT = 'Hearing on Monday at 10:00.\n\nBring the signed retainer and the statement of claim.\n\n'
  + 'Ask about the deadline for an appeal.\n\nParking at the north entrance.\n\nWitness: Anna Brown\n\nCourt: ';

const PROMPT_SELECTOR = '.prompt';
const ROW_SELECTOR = '.suggestion-item';
const SELECTED_ROW_SELECTOR = '.suggestion-item.is-selected';

/**
 * A render settle: a poll can say the state behind a frame has arrived, never that its pixels have.
 */
const SETTLE_DELAY_IN_MILLISECONDS = 900;

const WAIT_TIMEOUT_IN_MILLISECONDS = 60_000;

beforeAll(async () => {
  const vault = getTemporaryVault();

  vault.populate({
    'Legal/Courts/Court of Appeal.md': '# Court of Appeal\n',
    'Legal/Courts/District Court.md': '# District Court\n',
    'Legal/Courts/Supreme Court.md': '# Supreme Court\n',
    'Legal/Filings/Statement of claim.md': '# Statement of claim\n',
    'Legal/Retainer.md': '# Retainer\n',
    [NOTE_PATH]: NOTE_CONTENT,
    'People/Anna Brown.md': '# Anna Brown\n',
    'Projects/Garden.md': '# Garden\n'
  });
  await vault.syncToDevice();

  await applyObsidianTheme({ theme: 'dark', vaultPath: vaultPath() });

  await pollInObsidian({
    poll({ app }): boolean {
      return app.vault.getFileByPath('Legal/Courts/Supreme Court.md') !== null;
    },
    start({ app }): void {
      // The note and the picker are the subject, so both sidebars give the frame to them.
      app.workspace.leftSplit.collapse();
      app.workspace.rightSplit.collapse();
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the staged vault never became readable',
    until: (isPresent: boolean): boolean => isPresent,
    vaultPath: vaultPath()
  });
});

describe('desktop demo film', () => {
  it('insert-link - pick a note by navigating folders', async () => {
    await resetNote();

    const film = await startFilm({ filmsFolder: FILMS_DIRECTORY, name: FILM_NAME, theme: 'dark' });

    await film.shot(await shoot(), { caption: 'Put the caret where the link goes', hold: 1.5 });

    await openPicker();
    await film.shot(await shoot(), { caption: 'Run Insert link...', hold: 1.2 });

    await typeQuery('leg', 'Legal');
    await film.shot(await shoot(), { caption: 'Type to find a folder', hold: 1 });

    await pressEnterAndWaitForRow('Courts');
    await film.shot(await shoot(), { caption: 'Enter steps into it', hold: 1 });

    await typeQuery('cou', 'Courts');
    await pressEnterAndWaitForRow('Supreme Court');
    await film.shot(await shoot(), { caption: 'Enter steps into it', hold: 1 });

    await typeQuery('sup', 'Supreme Court');
    await film.shot(await shoot(), { caption: 'Type to pick a note', hold: 1 });

    await pickAndWaitForLink();
    await film.shot(await shoot(), { caption: 'The link lands at the caret', hold: 2 });

    await resetNote();
    await film.shot(await shoot(), { caption: 'Put the caret where the link goes', hold: 0.5 });

    const manifest = await film.finish();
    expect(manifest.frames).toHaveLength(8);
  });
});

async function closeAnyOpenPicker(): Promise<void> {
  const wasOpen = await evalInObsidian({
    async callback({ lib: { pressKey }, promptSelector }): Promise<boolean> {
      if (!document.querySelector(promptSelector)) {
        return false;
      }

      await pressKey({ key: 'Escape' });
      return true;
    },
    input: { promptSelector: PROMPT_SELECTOR },
    vaultPath: vaultPath()
  });

  if (!wasOpen) {
    return;
  }

  await pollInObsidian({
    input: { promptSelector: PROMPT_SELECTOR },
    poll({ promptSelector }): boolean {
      return document.querySelector(promptSelector) === null;
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the previous picker never closed',
    until: (isClosed: boolean): boolean => isClosed,
    vaultPath: vaultPath()
  });
}

async function openPicker(): Promise<void> {
  await pollInObsidian({
    input: { pluginId: PLUGIN_ID, promptSelector: PROMPT_SELECTOR },
    poll({ promptSelector }): boolean {
      return document.querySelector(promptSelector) !== null;
    },
    start({ app, pluginId }): void {
      app.commands.executeCommandById(`${pluginId}:insert-link`);
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the picker never opened',
    until: (isOpen: boolean): boolean => isOpen,
    vaultPath: vaultPath()
  });
  await settle();
}

/**
 * Picks the highlighted note, and waits until its link is in the note.
 */
async function pickAndWaitForLink(): Promise<void> {
  await pressEnter();
  await pollInObsidian({
    input: { promptSelector: PROMPT_SELECTOR },
    poll({ app, promptSelector }): string {
      return document.querySelector(promptSelector) ? '' : app.workspace.activeEditor?.editor?.getValue() ?? '';
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the link never landed in the note',
    until: (value: string): boolean => value.includes('Court: [[Supreme Court]]'),
    vaultPath: vaultPath()
  });
  await settle();
}

/**
 * Polls the picker's rows until the Node-side predicate accepts them.
 *
 * @param message - What to say if the rows never satisfy the predicate.
 * @param checkRows - Whether a given reading of the rows is the one being waited for.
 * @returns The accepted rows.
 */
async function pollRows(message: string, checkRows: (rows: string[]) => boolean): Promise<string[]> {
  return await pollInObsidian({
    input: { rowSelector: ROW_SELECTOR },
    poll({ rowSelector }): string[] {
      return [...document.querySelectorAll(rowSelector)].map((el) => el.textContent);
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: message,
    until: checkRows,
    vaultPath: vaultPath()
  });
}

async function pressEnter(): Promise<void> {
  await evalInObsidian({
    async callback({ lib: { pressKey } }): Promise<void> {
      await pressKey({ key: 'Enter' });
    },
    vaultPath: vaultPath()
  });
}

/**
 * Presses `Enter` on the highlighted row, and waits until the picker shows a row with the given text.
 *
 * @param expectedRow - The text of a row the next folder holds.
 */
async function pressEnterAndWaitForRow(expectedRow: string): Promise<void> {
  await pressEnter();
  await pollRows(`the picker never showed ${expectedRow}`, (rows: string[]): boolean => rows.some((row) => row.includes(expectedRow)));
  await settle();
}

/**
 * Opens the staged note, puts its text back, and parks the caret at the end of the `Court: ` line.
 */
async function resetNote(): Promise<void> {
  await closeAnyOpenPicker();

  await pollInObsidian({
    input: { noteContent: NOTE_CONTENT, notePath: NOTE_PATH },
    poll({ app }): string {
      return app.workspace.activeEditor?.editor?.getValue() ?? '';
    },
    async start({ app, noteContent, notePath }): Promise<void> {
      const note = app.vault.getFileByPath(notePath);
      if (!note) {
        throw new Error('The staged note is missing.');
      }

      const leaf = app.workspace.getLeaf(false);
      await leaf.openFile(note, { active: true, state: { mode: 'source' } });
      const editor = app.workspace.activeEditor?.editor;
      if (!editor) {
        throw new Error('The staged note has no editor.');
      }

      editor.setValue(noteContent);
      const lastLine = editor.lastLine();
      editor.setCursor({ ch: editor.getLine(lastLine).length, line: lastLine });
      editor.focus();
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the staged note never showed its text',
    until: (value: string): boolean => value === NOTE_CONTENT,
    vaultPath: vaultPath()
  });

  await settle();
}

async function settle(): Promise<void> {
  await evalInObsidian({
    async callback({ settleDelayInMilliseconds }): Promise<void> {
      await sleep(settleDelayInMilliseconds);
    },
    input: { settleDelayInMilliseconds: SETTLE_DELAY_IN_MILLISECONDS },
    vaultPath: vaultPath()
  });
}

async function shoot(): Promise<Uint8Array> {
  const bytes = await captureObsidianScreenshot({
    heightInPixels: HEIGHT_IN_PIXELS,
    vaultPath: vaultPath(),
    widthInPixels: WIDTH_IN_PIXELS
  });

  expect(readPngDimensions(bytes)).toStrictEqual({
    heightInPixels: HEIGHT_IN_PIXELS,
    widthInPixels: WIDTH_IN_PIXELS
  });

  return bytes;
}

/**
 * Presses the query into the picker's field, one trusted key at a time, and waits until the highlighted
 * row is the expected one.
 *
 * @param text - What to type.
 * @param expectedSelectedRow - The text the highlighted row must then carry.
 */
async function typeQuery(text: string, expectedSelectedRow: string): Promise<void> {
  await evalInObsidian({
    async callback({ lib: { pressKey }, text: query }): Promise<void> {
      // Sequential on purpose: keystrokes are ordered, and pressing them in parallel would race the field.
      for (const character of query) {
        await pressKey({ key: character });
      }
    },
    input: { text },
    vaultPath: vaultPath()
  });

  await pollInObsidian({
    input: { selectedRowSelector: SELECTED_ROW_SELECTOR },
    poll({ selectedRowSelector }): string {
      return document.querySelector(selectedRowSelector)?.textContent ?? '';
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: `the picker never highlighted ${expectedSelectedRow}`,
    until: (row: string): boolean => row.includes(expectedSelectedRow),
    vaultPath: vaultPath()
  });
  await settle();
}

function vaultPath(): string {
  return getTemporaryVault().path;
}
