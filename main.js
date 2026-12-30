'use strict';

/*
 * Click Unsupported Twice - an Obsidian plugin.
 * Copyright (C) 2026  Ozgur Serdar
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version. See the LICENSE file for details.
 */

const { Notice, Plugin, PluginSettingTab, Setting } = require('obsidian');

// Supported extensions keep their normal behavior. Everything else counts as
// "unsupported" and follows the rule: single click = select, double click =
// open in the default app.

// What Obsidian 1.16 opens by itself. Always supported.
const NATIVE_EXTENSIONS = [
  'md', 'canvas', 'base', 'pdf',
  'bmp', 'png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'avif',
  'mp3', 'wav', 'm4a', '3gp', 'flac', 'ogg', 'oga', 'opus',
  'mp4', 'webm', 'ogv', 'mov', 'mkv'
];

// `extensions` holds only what the user adds to the native ones.
const DEFAULT_SETTINGS = {
  extensions: [],
  includeVSCodeEditor: false
};

const VSCODE_EDITOR_ID = 'vscode-editor';

function extOf(path) {
  if (!path || !path.includes('.')) return '';
  return path.split('.').pop().toLowerCase();
}

function normalizeExtension(ext) {
  return ext.trim().replace(/^\./, '').toLowerCase();
}

// Accepts "ts, .JS py ts" and returns ['ts', 'js', 'py'].
function parseExtensions(text) {
  return [...new Set(text.split(/[\s,]+/).map(normalizeExtension).filter(Boolean))];
}

// Removes later repeats and native types, leaving the order and spacing of the rest as typed.
function removeRepeats(text) {
  const seen = new Set(NATIVE_EXTENSIONS);
  return text.replace(/[\s,]*([^\s,]+)/g, (match, word) => {
    const ext = normalizeExtension(word);
    if (seen.has(ext)) return '';
    seen.add(ext);
    return match;
  }).replace(/^[\s,]+/, '');
}

module.exports = class ClickUnsupportedTwice extends Plugin {
  async onload() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    // Earlier versions saved the native types in the list too.
    this.settings.extensions = this.settings.extensions.filter((ext) => !NATIVE_EXTENSIONS.includes(ext));
    this.addSettingTab(new ClickUnsupportedTwiceSettingTab(this.app, this));

    // Finger taps keep Obsidian's normal behavior: one tap opens. The input type
    // is read here because iOS reports "mouse" on the click event of a tap
    // (WebKit bug 282988).
    this.registerDomEvent(document, 'pointerdown', (evt) => {
      this.pointerType = evt.pointerType;
    }, true);

    // --- SINGLE CLICK: don't open the unsupported file, just select it ---
    // We listen in the capture phase so we intercept before Obsidian's own
    // "open" handler runs.
    this.registerDomEvent(document, 'click', (evt) => {
      const titleEl = evt.target.closest('.nav-file-title');
      if (!titleEl) return;

      const path = titleEl.getAttribute('data-path');
      if (this.pointerType === 'touch' || !this.isUnsupported(path)) return;

      evt.preventDefault();
      evt.stopPropagation();
      this.selectOnly(titleEl);
    }, true);

    // --- DOUBLE CLICK: open the unsupported file in the default app ---
    this.registerDomEvent(document, 'dblclick', (evt) => {
      const titleEl = evt.target.closest('.nav-file-title');
      if (!titleEl) return;

      const path = titleEl.getAttribute('data-path');
      if (this.pointerType === 'touch' || !this.isUnsupported(path)) return;

      evt.preventDefault();
      evt.stopPropagation();
      this.openExternally(path);
    }, true);
  }

  isUnsupported(path) {
    const ext = extOf(path);
    if (!ext || NATIVE_EXTENSIONS.includes(ext) || this.settings.extensions.includes(ext)) return false;
    return !(this.settings.includeVSCodeEditor && this.vsCodeExtensions().includes(ext));
  }

  // The VSCode Editor plugin, or undefined if it is not installed and enabled.
  vsCodeEditor() {
    return this.app.plugins.plugins[VSCODE_EDITOR_ID];
  }

  // Read on each use, so edits to that plugin's list apply at once.
  vsCodeExtensions() {
    return (this.vsCodeEditor()?.settings?.extensions ?? []).map(normalizeExtension);
  }

  selectOnly(titleEl) {
    const container = this.app.workspace.containerEl;
    container
      .querySelectorAll('.nav-file-title.is-active, .nav-file-title.has-focus')
      .forEach((el) => el.classList.remove('is-active', 'has-focus'));
    titleEl.classList.add('is-active', 'has-focus');
  }

  // Works on desktop and mobile, but is not part of Obsidian's published API.
  openExternally(path) {
    if (typeof this.app.openWithDefaultApp !== 'function') {
      new Notice('Click Unsupported Twice: this Obsidian version cannot open files in another app.');
      return;
    }
    this.app.openWithDefaultApp(path);
  }
};

class ClickUnsupportedTwiceSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    this.containerEl.empty();
    const always = new Setting(this.containerEl).setName('Always enabled').descEl;
    always.createDiv({ text: 'Obsidian opens these itself, so they open on a single click.' });
    addList(always, '', NATIVE_EXTENSIONS);

    new Setting(this.containerEl)
      .setName('Also supported')
      .setDesc('More extensions to open on a single click. Separate with spaces or commas.')
      .addTextArea((text) => {
        text.inputEl.rows = 8;
        text.setValue(this.plugin.settings.extensions.join(' '));
        text.onChange(async (value) => {
          this.plugin.settings.extensions = parseExtensions(value);
          await this.plugin.saveData(this.plugin.settings);
          describeVSCode();
        });
        // On leaving the box, not while typing: "c" is a repeat on the way to "cpp".
        text.inputEl.addEventListener('blur', () => {
          text.setValue(removeRepeats(text.getValue()));
        });
      });

    const detected = Boolean(this.plugin.vsCodeEditor());
    const vsCode = new Setting(this.containerEl)
      .setName('Include VSCode Editor extensions')
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.includeVSCodeEditor);
        toggle.setDisabled(!detected);
        toggle.onChange(async (value) => {
          this.plugin.settings.includeVSCodeEditor = value;
          await this.plugin.saveData(this.plugin.settings);
        });
      });

    // A function declaration, so the text box above can call it on each edit.
    const plugin = this.plugin;
    function describeVSCode() {
      const desc = vsCode.descEl;
      desc.empty();
      desc.createDiv({ text: 'Also treat the extensions listed in the VSCode Editor plugin as supported.' });
      if (!detected) {
        desc.createDiv({ text: 'VSCode Editor is not detected: install and enable it to use this.' });
        return;
      }
      const theirs = [...new Set(plugin.vsCodeExtensions())];
      const both = theirs.filter((ext) => plugin.settings.extensions.includes(ext));
      addList(desc, 'Detected in VSCode Editor', theirs);
      addList(desc, 'Also in your list above', both);
    }

    function addList(parent, title, extensions) {
      if (!extensions.length) return;
      if (title) parent.createDiv({ cls: 'cut-list-title', text: `${title} (${extensions.length})` });
      const list = parent.createDiv({ cls: 'cut-list' });
      for (const ext of extensions) list.createSpan({ cls: 'cut-chip', text: ext });
    }
    describeVSCode();
  }
}
