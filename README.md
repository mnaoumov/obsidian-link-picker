# Link Picker

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/mnaoumov) [![GitHub release](https://img.shields.io/github/v/release/mnaoumov/obsidian-link-picker)](https://github.com/mnaoumov/obsidian-link-picker/releases) [![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%27link-picker%27%5D.downloads&label=Obsidian%20downloads)](https://community.obsidian.md/plugins/link-picker) [![Minimum Obsidian version](https://img.shields.io/github/manifest-json/minAppVersion/mnaoumov/obsidian-link-picker?label=Obsidian)](https://github.com/mnaoumov/obsidian-link-picker/blob/main/manifest.json) [![Coverage: 100%](https://img.shields.io/badge/coverage-100%25-brightgreen)](https://github.com/mnaoumov/obsidian-link-picker)

Obsidian's own link autocomplete searches the whole vault and ranks it fuzzily, which is exactly wrong when you know the link belongs in one folder and you want the same note to come first every time. This plugin is a link picker you can point at a folder and then **navigate** — pick a folder to descend into it, pick `..` to come back out — with a ranking that is deterministic rather than fuzzy: an exact name beats a prefix, which beats a path match, which beats a scattered word match.

It is also callable. The picker returns a **string**, so a template or a script can ask for a link and drop the answer straight into a property value.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-link-picker/blob/HEAD/images/films/insert-link.mp4"><picture><source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/mnaoumov/obsidian-link-picker/HEAD/images/films/insert-link.png"><img src="images/films/insert-link.gif" alt="Run Insert link, type to step into a folder and then a subfolder, pick a note, and the link lands at the caret" width="600"></picture></a>

<details>
<summary>More screenshots</summary>

<div>
<a href="https://github.com/mnaoumov/obsidian-link-picker/blob/HEAD/images/screenshots/screenshot-desktop-1.png"><img src="images/screenshots/screenshot-desktop-1.png" alt="Navigate folders instead of guessing names" width="600"></a>
<a href="https://github.com/mnaoumov/obsidian-link-picker/blob/HEAD/images/screenshots/screenshot-desktop-2.png"><img src="images/screenshots/screenshot-desktop-2.png" alt="One query, one order — exact match first" width="600"></a>
<a href="https://github.com/mnaoumov/obsidian-link-picker/blob/HEAD/images/screenshots/screenshot-mobile-1.png"><img src="images/screenshots/screenshot-mobile-1.png" alt="Navigate folders with a tap — no hotkeys needed" width="270"></a>
<a href="https://github.com/mnaoumov/obsidian-link-picker/blob/HEAD/images/screenshots/screenshot-mobile-2.png"><img src="images/screenshots/screenshot-mobile-2.png" alt="Exact match first, then prefix, then the rest" width="270"></a>
</div>

</details>

<!-- markdownlint-enable MD033 -->

## Demo vault

**The documentation is a demo vault.** Every feature has a note that explains what it does and how to try it.

**[Start reading here](<./demo-vault/00 Start.md>)** — it is plain markdown, so it works on `GitHub` with nothing installed.

A copy of the vault ships with every release. You can access it via any of the following:

1. Running the `Link Picker: Open demo vault` command, on desktop. The command is not available on mobile, so use the next option there.
2. Downloading `link-picker-demo-vault.zip` from the [Releases](https://github.com/mnaoumov/obsidian-link-picker/releases). It unzips into a single `link-picker-demo-vault-<version>` folder.
3. Browsing its source in [`demo-vault/`](./demo-vault/README.md) in this repository.

## What it does

- **Navigate instead of guessing** — pick a folder to descend into it and `..` to come back out, so the list is one folder's contents rather than the whole vault. [02 Navigating folders](<./demo-vault/02 Navigating folders.md>)
- **A ranking you can predict** — an exact name beats a prefix, which beats a path match, which beats a scattered one, so the same query puts the same note first every time. [03 Ranking](<./demo-vault/03 Ranking.md>)
- **Aliases and folder notes are names too** — a note aliased three ways offers three rows, and a folder's alias lives on its folder note, read from your existing [`folder-notes`](https://github.com/LostPaul/obsidian-folder-notes) setup rather than configured again here. [03 Ranking](<./demo-vault/03 Ranking.md>)
- **Named pickers** — a folder you link into constantly becomes its own command, already rooted there, with its own prefix, suffix and placeholder. Give it a trigger such as `@` and typing `@ada` in a note offers it, opening it with `ada` already typed. [04 Named pickers](<./demo-vault/04 Named pickers.md>)
- **A control strip that works on a phone** — **No link**, **Create new** and five view toggles, each a button you tap and a hotkey you press, since a phone has no `Alt` key. [01 Picking a link](<./demo-vault/01 Picking a link.md>)
- **Preview before you link** — the **Preview** toggle shows the highlighted row's note under the list without closing the picker, so two notes with similar names can be told apart. [02 Navigating folders](<./demo-vault/02 Navigating folders.md>)
- **Callable from a template or a script** — the picker resolves with the link as a **string**, so the answer can drop straight into a property value instead of being typed at a cursor. [06 Calling it from a script](<./demo-vault/06 Calling it from a script.md>)
- **Settings** — folder-note location, excluded paths, `Fuzzy` segment matching and the frontmatter properties it reads. [05 Settings](<./demo-vault/05 Settings.md>)

## Picking a link

Run `Link Picker: Insert link...` in an editor. Any selected text seeds the query and is replaced by the link you choose. `Enter` on a folder descends into it, and `Enter` on `..` goes back up.

## See also

[My other Obsidian resources](https://mnaoumov.dev/obsidian/)

| Plugin | Features | How `Link Picker` differs |
| --- | --- | --- |
| [`Alias Quick Switcher`](https://community.obsidian.md/plugins/alias-quick-switcher) (my plugin) | Opens notes; path-segment alias matching; folder-note aliases | Different action: inserts links; navigates by folder |
| [`Another Quick Switcher`](https://community.obsidian.md/plugins/obsidian-another-quick-switcher) | Configurable switchers; fuzzy search; preview; multi-select; directory filter; insert hotkey | Overlaps on picking; folder navigation with `..`; fixed ranking; script returns a link string |
| [`Auto Link Suggester`](https://community.obsidian.md/plugins/auto-link-suggester) | Inline name completion from selected folders; no opening brackets needed | Alternative interaction: command/script picker rather than inline completion |
| [`Easy Links`](https://community.obsidian.md/plugins/easy-links) | Shows only the file name of folder links; optional `[[` suggester that floats priority folders to the top | Alternative interaction: a command or script picker scoped to one folder rather than a reordered inline popup |
| [`Journal Utils`](https://community.obsidian.md/plugins/journal-utils) | Mobile people/group/location pickers; updates related frontmatter lists | Broader targets: any folder; desktop/mobile; leaves properties to the caller |
| [`Linkr`](https://community.obsidian.md/plugins/linkr) | File/heading/block link builder; display text; embed toggle | Narrower targets: whole notes; adds folder navigation, named rooted pickers and an API |
| [`Note Compass`](https://community.obsidian.md/plugins/note-compass) | Navigation pickers over related notes and filtered lists; trigger characters insert a link while typing; property, form and task pickers | Lists by folder rather than by filters; folder navigation with `..`; fixed ranking; script returns a link string |
| [`Note Types`](https://community.obsidian.md/plugins/filtered-file-commands) | Typed notes; per-type `Find` picker filtered by frontmatter; create a typed note and insert its link; styled links, relations | Scopes by folder rather than by note type; folder navigation; named pickers with prefix and suffix; script API |
| [`Path Picker`](https://community.obsidian.md/plugins/path-picker) | Rooted filesystem path picker; preview; files/directories outside the vault too | Narrower targets: vault notes; inserts Obsidian links rather than filesystem paths |
| [`Suggest Notes`](https://community.obsidian.md/plugins/suggest-notes) | Inline completion of the word being typed, scoped by folders and tags; ranks by recent use and frequency | Alternative interaction: command or script picker; ranking by match strength rather than by use |

Last searched for similar plugins on 2026-11-22.

## For plugin developers

The picker is published as a cross-plugin API: `select(options)` resolves with the link as a string and rejects when the user dismisses the picker, and `registerNoteCreator(name, createNote)` lets a vault script decide how the plugin's own commands create a missing note. Copy [`api.d.ts`](./api.d.ts), which depends on `obsidian` alone, and, to check payloads, [`api-contract.ts`](./api-contract.ts) beside it. The contract version is **`1.2.0`**, and it moves independently of the plugin's.

[Calling `Link Picker` from a plugin or a script](<./docs/api.md>) covers the files to copy, consuming it with or without `@mnaoumov/obsidian-lib`, and the options worth knowing before you design around it.

## Installation

The plugin is available in [the official Community Plugins repository](https://community.obsidian.md/plugins/link-picker).

### Beta versions

To install the latest beta release of this plugin (regardless if it is available in [the official Community Plugins repository](https://community.obsidian.md) or not), follow these steps:

1. Ensure you have the [BRAT plugin](https://community.obsidian.md/plugins/obsidian42-brat) installed and enabled.
2. Click [Install via BRAT](https://intradeus.github.io/http-protocol-redirector?r=obsidian://brat?plugin=https://github.com/mnaoumov/obsidian-link-picker).
3. An Obsidian pop-up window should appear. In the window, click the `Add plugin` button once and wait a few seconds for the plugin to install.

## Debugging

By default, debug messages for this plugin (id: `link-picker`) are hidden.

If you need to enable them, refer to the [documentation](https://mnaoumov.dev/obsidian-lib/guides/debugging/).

## Changelog

All notable changes to this project will be documented in the [CHANGELOG](./CHANGELOG.md).

## Contributing

Contributions are welcome — see [CONTRIBUTING](./CONTRIBUTING.md) to get set up.

## Support

<!-- markdownlint-disable MD033 -->

<a href="https://www.buymeacoffee.com/mnaoumov" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="60" width="217"></a>

<!-- markdownlint-enable MD033 -->

### Filing an issue (for AI agents and humans)

Open issues through the [issue forms](https://github.com/mnaoumov/obsidian-link-picker/issues/new/choose), not as blank issues.

To report a bug from inside Obsidian, run the `Link Picker: Report a bug` command. It opens the bug form with the plugin version, the Obsidian version and your operating system already filled in.

Filing from the CLI or the API (`gh issue create --body`, or an AI agent filing for you) skips the form, and `gh issue create --template` cannot load an issue form. In that case, open the matching form in [`.github/ISSUE_TEMPLATE/`](https://github.com/mnaoumov/obsidian-link-picker/tree/HEAD/.github/ISSUE_TEMPLATE), copy every field as a `### <label>` heading in the form's order, and fill in each one. Always state the plugin version, the Obsidian version and your operating system.

## License

© [Michael Naumov](https://github.com/mnaoumov/)
