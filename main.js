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

// An extension is supported when Obsidian, or a plugin, has registered a view
// for it. Everything else counts as "unsupported" and follows the rule: single
// click = select, double click = open in the default app.

// Stored by view type, so a click needs no lookup of which plugin owns it.
const DEFAULT_SETTINGS = {
  ignoredViewTypes: []
};

function extOf(path) {
  if (!path || !path.includes('.')) return '';
  return path.split('.').pop().toLowerCase();
}

module.exports = class ClickUnsupportedTwice extends Plugin {
  async onload() {
    // The view registry is not part of Obsidian's published API.
    if (!this.app.viewRegistry?.typeByExtension) {
      new Notice('Click Unsupported Twice: this Obsidian version does not list its file types. The plugin is doing nothing.');
      return;
    }
    const saved = await this.loadData();
    this.settings = { ignoredViewTypes: saved?.ignoredViewTypes ?? DEFAULT_SETTINGS.ignoredViewTypes };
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

  // Read on each use, so plugins turned on or off apply at once.
  isUnsupported(path) {
    const ext = extOf(path);
    if (!ext) return false;
    const type = this.app.viewRegistry.typeByExtension[ext];
    return !type || this.settings.ignoredViewTypes.includes(type);
  }

  // The registered extensions, grouped by the community plugin that registered
  // them. Obsidian's own, core plugins included, are under the id ''. Obsidian
  // records no owner, so look for the view's factory code in each main.js.
  async registeredTypes() {
    const { typeByExtension, viewByType } = this.app.viewRegistry;
    const sources = await Promise.all(Object.values(this.app.plugins.plugins).map(async ({ manifest }) => ({
      manifest,
      code: await this.app.vault.adapter.read(`${manifest.dir}/main.js`)
    })));

    const groups = new Map();
    for (const [ext, type] of Object.entries(typeByExtension)) {
      const factory = String(viewByType[type]);
      const owner = sources.find(({ code }) => code.includes(type) && code.includes(factory))?.manifest;
      const id = owner?.id ?? '';
      if (!groups.has(id)) groups.set(id, { name: owner?.name ?? 'Obsidian', types: new Set(), extensions: [] });
      const group = groups.get(id);
      group.types.add(type);
      group.extensions.push(ext);
    }
    return groups;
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

  async display() {
    const groups = await this.plugin.registeredTypes();
    this.containerEl.empty();

    const own = groups.get('');
    groups.delete('');
    addExtensions(new Setting(this.containerEl).setName('Obsidian'),
      'Always open on a single click.', own?.extensions ?? []);

    new Setting(this.containerEl).setName('Extensions from other plugins').setHeading()
      .setDesc('Switched on, these open on a single click. Switched off, this plugin treats them as unsupported: ' +
        'click to select, double click to open in the default app. The other plugin stays enabled in Obsidian.');

    const ignored = this.plugin.settings.ignoredViewTypes;
    for (const { name, types, extensions } of [...groups.values()].sort((a, b) => a.name.localeCompare(b.name))) {
      const setting = new Setting(this.containerEl).setName(name).addToggle((toggle) => {
        toggle.setValue(![...types].some((type) => ignored.includes(type)));
        toggle.onChange(async (on) => {
          const rest = this.plugin.settings.ignoredViewTypes.filter((type) => !types.has(type));
          this.plugin.settings.ignoredViewTypes = on ? rest : [...rest, ...types];
          await this.plugin.saveData(this.plugin.settings);
        });
      });
      addExtensions(setting, '', extensions);
    }
  }
}

function addExtensions(setting, text, extensions) {
  const desc = setting.descEl;
  if (text) desc.createDiv({ text });
  const list = desc.createDiv({ cls: 'cut-list' });
  for (const ext of extensions) list.createSpan({ cls: 'cut-chip', text: ext });
}
