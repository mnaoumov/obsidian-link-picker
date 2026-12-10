# Settings

Every setting the plugin stores, named by the key it appears under in `data.json` rather than by its label in the settings tab — that key is what you see in a sync conflict, a support thread, or the file itself.

## Folder notes

- `folderNoteLocation`
  - where a folder's folder note lives. `Auto` — the default — reads the installed `Folder Notes` plugin's own configuration, so a vault that already has folder notes needs nothing here. The alternatives are `InsideFolder`, `ParentFolder`, and `None` for a vault that has no folder notes at all.
- `folderNoteName`
  - the folder note's name, without extension, when `folderNoteLocation` is not `Auto`. Empty names it after its folder.

## Scope

- `excludedPathPatterns`
  - paths matching any of these are hidden from the picker. Each entry is a plain path (`Attachments` hides that folder and everything inside it), a glob (`*.pdf`, or `**/attachments` for a folder of that name at any depth) or a regular expression between slashes (`/draft/`). Letter case is ignored. This is the same syntax every path setting of the author's other plugins takes. Entries saved by a version before 1.5.0 were substrings, and are converted once to the regular expression of the same substring, so `/!!files` becomes `/\/!!files/`.
- `pathEntrySyntaxVersion`
  - the syntax `excludedPathPatterns` is saved in. The plugin writes it, and you never edit it: saved data without it predates the current syntax and is converted once when the plugin loads.

## Matching

- `segmentMatchMode`
  - how one term of your query is tested against one part of a path. `Substring` — the default — needs the typed text to appear inside the part as one unbroken run, which is the only rule the picker had before this setting existed. `Fuzzy` needs the typed characters to appear inside it in order, the way Obsidian's own search works: `Brv` then finds `Bravo`. It changes what is *found*, never the order — a scattered hit lands in a tier below every contiguous one. See [03 Ranking](<./03 Ranking.md>).

## Ordering and labels

- `updatedPropertyName`
  - the property holding a note's last-updated timestamp, used by the sort-by-updated ordering. Empty falls back to the file's modification time, which every vault has.
- `titlePropertyName`
  - the property holding a note's display title, used as the alias of a note the picker creates. Empty falls back to the file name.
- `shouldUseSelectionAsDisplayText`
  - whether `Insert link...` keeps the text you selected before running it as the display text of the link it inserts — `[[Ada Lovelace|the countess]]` — rather than replacing it with the bare link. Off by default. Each picker has its own field of the same name.

## Creating notes

- `noteCreatorName`
  - the name of a note creator a vault script registered through the plugin's API (`registerNoteCreator`), which `Insert link...` and every picker naming none of its own then create missing notes through. Empty means the built-in, which creates an empty note. A name nobody has registered refuses the creation with a notice rather than falling back to an empty note. Each picker has its own field of the same name, which wins when it is set. See [06 Calling it from a script](<./06 Calling it from a script.md>).

## Pickers

- `pickers`
  - the configured pickers, each of which becomes its own command. See [04 Named pickers](<./04 Named pickers.md>) for what one holds and how it is edited.

## Where next

- [06 Calling it from a script](<./06 Calling it from a script.md>) — the published API, and the `createNote` hook that is the reason none of the above tries to express a vault's own conventions.
