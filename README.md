# Click Unsupported Twice

This is a fork of
[ozthealem/click-unsupported-twice](https://github.com/ozthealem/click-unsupported-twice)
by Ozgur Alem.

An Obsidian plugin. Files that Obsidian can't open natively (for example
`.psd`, `.ai`, `.zip`) are **selected on a single click** and **opened in
the default app on a double click** — the same way a desktop file manager
behaves. Files Obsidian handles itself (Markdown, PDF, images, audio, video)
are left untouched.

## Why

By default, clicking an unsupported file in the file explorer can immediately
launch the external application. This plugin prevents accidental launches: a
single click only highlights the file, and you open it deliberately with a
double click.

## Install

The community plugins browser has the original plugin, not this fork.

1. Download `main.js`, `manifest.json` and `styles.css` from this repository.
2. Put them in `<your-vault>/.obsidian/plugins/sb-click-unsupported-twice/`.
3. Reload Obsidian, then enable the plugin in Settings → Community plugins.

Make sure **Settings → Files and links → Detect all file extensions** is on,
so unsupported files show up in the explorer.

## Usage

- Single click on an unsupported file: selects it, does not open.
- Double click: opens it in your operating system's default app.
- Mouse, touchpad and pen work as above. A finger tap keeps Obsidian's normal
  behavior, and a long press shows its menu.
- An extension counts as supported when Obsidian or an enabled plugin has
  registered it, so there is no list to keep up to date.
- The plugin's settings show which extensions each plugin registered. Switch a
  plugin's row off to treat its extensions as unsupported. This doesn't
  disable that plugin in Obsidian.

## Notes

- Reading the registered types (`app.viewRegistry`) and opening files
  (`app.openWithDefaultApp`) are not part of Obsidian's published API.

## License

GNU General Public License v3.0. See the LICENSE file.
