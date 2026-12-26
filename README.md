# Link Picker

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/mnaoumov) [![GitHub release](https://img.shields.io/github/v/release/mnaoumov/obsidian-link-picker)](https://github.com/mnaoumov/obsidian-link-picker/releases) [![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%27link-picker%27%5D.downloads&label=Obsidian%20downloads)](https://community.obsidian.md/plugins/link-picker) [![Minimum Obsidian version](https://img.shields.io/github/manifest-json/minAppVersion/mnaoumov/obsidian-link-picker?label=Obsidian)](https://github.com/mnaoumov/obsidian-link-picker/blob/main/manifest.json) [![Coverage: 100%](https://img.shields.io/badge/coverage-100%25-brightgreen)](https://github.com/mnaoumov/obsidian-link-picker)

Pick a note by navigating folders and insert a link to it, from a command or from your own scripts.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-link-picker/blob/HEAD/images/films/insert-link.mp4"><picture><source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/mnaoumov/obsidian-link-picker/HEAD/images/films/insert-link.png"><img src="images/films/insert-link.gif" alt="Run Insert link, type to step into a folder and then a subfolder, pick a note, and the link lands at the caret" width="600"></picture></a>

<!-- markdownlint-enable MD033 -->

- Navigate like a file dialog: pick a folder to step into it and `..` to come back out, so the list is one folder, not the whole vault.
- A ranking you can predict: an exact name beats a prefix, which beats a path match, so the same query puts the same note first every time.
- Named pickers: a folder you link into often becomes its own command, with its own prefix, suffix and a trigger such as `@`.
- A control strip of buttons that works on a phone, and a preview of the highlighted note before you link it.
- Callable from a template or a script: the picker returns the link as a string, ready for a property value.

## Quick start

1. Install the plugin from [the official Community Plugins repository](https://community.obsidian.md/plugins/link-picker) and enable it.
2. Open a note in edit mode and run `Link Picker: Insert link...` from the Command Palette.
3. Type a folder name and press `Enter` to step into it, then pick a note: the link lands at the cursor.

The documentation is an interactive demo vault, with buttons that set up each walkthrough for you. You can open it by:

1. [Browsing it online](https://mnaoumov.dev/obsidian-link-picker/), with nothing installed.
2. Running the `Link Picker: Open demo vault` command, on desktop.
3. Downloading `link-picker-demo-vault.zip` from the [Releases](https://github.com/mnaoumov/obsidian-link-picker/releases).

## Feature tour

### Navigating folders

Typing `[[` searches the whole vault, which is the wrong question when you know the note lives under `Legal/Courts`. This picker lists one folder at a time: `Enter` on a folder steps into it, and `Enter` on `..` goes back up, and view toggles add the notes of subfolders, show folders only, or preview the highlighted note. A folder's name and aliases come from its folder note, read from your existing [`folder-notes`](https://github.com/LostPaul/obsidian-folder-notes) setup.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-link-picker/blob/HEAD/images/screenshots/screenshot-desktop-1.png"><img src="images/screenshots/screenshot-desktop-1.png" alt="Navigate folders instead of guessing names" width="600"></a>

<!-- markdownlint-enable MD033 -->

More: [Navigating folders](https://mnaoumov.dev/obsidian-link-picker/guides/navigating-folders/)

### Ranking

Obsidian's suggester is fuzzy, so the note that came first last time need not come first this time. This picker sorts into fixed tiers instead: an exact name, then a prefix, then a path match, then a scattered word match. Aliases are names too, so a note aliased three ways offers three rows.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-link-picker/blob/HEAD/images/screenshots/screenshot-desktop-2.png"><img src="images/screenshots/screenshot-desktop-2.png" alt="One query, one order: exact match first" width="600"></a>

<!-- markdownlint-enable MD033 -->

More: [Ranking](https://mnaoumov.dev/obsidian-link-picker/guides/ranking/)

### Named pickers

A folder you link into constantly becomes its own command, already rooted there, with its own prefix, suffix and placeholder. Give it a trigger such as `@`, and typing `@ada` in a note offers it, opening it with `ada` already typed.

More: [Named pickers](https://mnaoumov.dev/obsidian-link-picker/guides/named-pickers/)

### On a phone

**No link**, **Create new** and five view toggles sit in a strip under the search box. Each is a button you tap and a hotkey you press, since a phone has no `Alt` key.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-link-picker/blob/HEAD/images/screenshots/screenshot-mobile-1.png"><img src="images/screenshots/screenshot-mobile-1.png" alt="Navigate folders with a tap, no hotkeys needed" width="270"></a>

<!-- markdownlint-enable MD033 -->

More: [Picking a link](https://mnaoumov.dev/obsidian-link-picker/guides/picking-a-link/)

### From a script

The picker is published as an API: `select(options)` resolves with the link as a string, so a template or a script can drop it straight into a property value. `registerNoteCreator(name, createNote)` lets a vault script decide how the plugin's own commands create a missing note.

More: [Calling it from a script](https://mnaoumov.dev/obsidian-link-picker/guides/calling-it-from-a-script/)

## Documentation

- [Documentation](https://mnaoumov.dev/obsidian-link-picker/): the demo vault as a website, one guide per feature.
- [Picking a link](https://mnaoumov.dev/obsidian-link-picker/guides/picking-a-link/): the command, the picker, and what comes back.
- [Settings](https://mnaoumov.dev/obsidian-link-picker/guides/settings/): every setting, by the key it is stored under.
- [For plugin developers](https://github.com/mnaoumov/obsidian-link-picker/blob/HEAD/docs/api.md): the files to copy (`api.d.ts` and `api-contract.ts`), the contract version, and consuming the API with or without `@mnaoumov/obsidian-lib`.
- [Debugging](https://mnaoumov.dev/obsidian-lib/guides/debugging/): debug messages for this plugin (id: `link-picker`) are hidden by default.
- [Changelog](https://github.com/mnaoumov/obsidian-link-picker/blob/HEAD/CHANGELOG.md)
- [Contributing](https://github.com/mnaoumov/obsidian-link-picker/blob/HEAD/CONTRIBUTING.md)
- [Beta versions](https://github.com/mnaoumov/obsidian-link-picker/releases): install the latest beta with [BRAT](https://community.obsidian.md/plugins/obsidian42-brat), by clicking [Install via BRAT](https://intradeus.github.io/http-protocol-redirector?r=obsidian://brat?plugin=https://github.com/mnaoumov/obsidian-link-picker).

## See also

[My other Obsidian resources](https://mnaoumov.dev/obsidian/)

| Plugin | Features | How `Link Picker` differs |
| --- | --- | --- |
| [`Alias Quick Switcher`](https://community.obsidian.md/plugins/alias-quick-switcher) (my plugin) | Opens notes; path-segment alias matching; folder-note aliases | Different action: inserts links; navigates by folder |
| [`Another Quick Switcher`](https://community.obsidian.md/plugins/obsidian-another-quick-switcher) | Configurable switchers; fuzzy search; preview; multi-select; directory filter; insert hotkey | Overlaps on picking; folder navigation with `..`; fixed ranking; script returns a link string |
| [`Auto Link Suggester`](https://community.obsidian.md/plugins/auto-link-suggester) | Inline name completion from selected folders; no opening brackets needed | Alternative interaction: command/script picker rather than inline completion |
| [`Easy Links`](https://community.obsidian.md/plugins/easy-links) | Shows only the file name of folder links; optional `[[` suggester that floats priority folders to the top | Alternative interaction: a command or script picker scoped to one folder rather than a reordered inline popup |
| [`Journal Utils`](https://community.obsidian.md/plugins/journal-utils) | Mobile people/group/location pickers; updates related list properties | Broader targets: any folder; desktop/mobile; leaves properties to the caller |
| [`Linkr`](https://community.obsidian.md/plugins/linkr) | File/heading/block link builder; display text; embed toggle | Narrower targets: whole notes; adds folder navigation, named rooted pickers and an API |
| [`Note Compass`](https://community.obsidian.md/plugins/note-compass) | Navigation pickers over related notes and filtered lists; trigger characters insert a link while typing; property, form and task pickers | Lists by folder rather than by filters; folder navigation with `..`; fixed ranking; script returns a link string |
| [`Note Types`](https://community.obsidian.md/plugins/filtered-file-commands) | Typed notes; per-type `Find` picker filtered by properties; create a typed note and insert its link; styled links, relations | Scopes by folder rather than by note type; folder navigation; named pickers with prefix and suffix; script API |
| [`Path Picker`](https://community.obsidian.md/plugins/path-picker) | Rooted filesystem path picker; preview; files/directories outside the vault too | Narrower targets: vault notes; inserts Obsidian links rather than filesystem paths |
| [`Suggest Notes`](https://community.obsidian.md/plugins/suggest-notes) | Inline completion of the word being typed, scoped by folders and tags; ranks by recent use and frequency | Alternative interaction: command or script picker; ranking by match strength rather than by use |

Last searched for similar plugins on 2026-11-22.

## Support

<!-- markdownlint-disable MD033 -->

<a href="https://www.buymeacoffee.com/mnaoumov" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="60" width="217"></a>

<!-- markdownlint-enable MD033 -->

### Filing an issue (for AI agents and humans)

Open issues through the [issue forms](https://github.com/mnaoumov/obsidian-link-picker/issues/new/choose), not as blank issues.

To report a bug from inside Obsidian, run the `Link Picker: Report a bug` command. It opens the bug form with the plugin version, the Obsidian version and your operating system already filled in. `Link Picker: Request a feature` opens the feature request form with the plugin version filled in, and `Link Picker: Start a discussion` opens a new question in the repository's Discussions.

Filing from the CLI or the API (`gh issue create --body`, or an AI agent filing for you) skips the form, and `gh issue create --template` cannot load an issue form. In that case, open the matching form in [`.github/ISSUE_TEMPLATE/`](https://github.com/mnaoumov/obsidian-link-picker/tree/HEAD/.github/ISSUE_TEMPLATE), copy every field as a `### <label>` heading in the form's order, and fill in each one. Always state the plugin version, the Obsidian version and your operating system.

## License

© [Michael Naumov](https://github.com/mnaoumov/)
