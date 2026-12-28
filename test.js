// Loads the plugin with a stubbed obsidian module and checks it. Run: node test.js
const Module = require('module');
const assert = require('assert');
const fs = require('fs');

const toggles = [], areas = [];
const control = (extra) => Object.assign({
  value: null, disabled: false,
  setValue(v) { this.value = v; return this; }, getValue() { return this.value; },
  setDisabled(d) { this.disabled = d; return this; }, onChange(f) { this.change = f; return this; },
}, extra);
class Setting {
  constructor() { this.descEl = { style: {} }; }
  setName() { return this; }
  setDesc(d) { this.desc = d; return this; }
  addTextArea(f) { const t = control({ inputEl: { addEventListener(_, fn) { t.blur = fn; } }, row: this }); areas.push(t); f(t); return this; }
  addToggle(f) { const t = control({ row: this }); toggles.push(t); f(t); return this; }
}
class Plugin { registerDomEvent() {} addSettingTab(t) { this.tab = t; } async loadData() { return null; } async saveData() {} }
class PluginSettingTab { constructor() { this.containerEl = { empty() {} }; } }
const mainPath = require('path').join(__dirname, 'main.js');
const load = Module._load;
Module._load = (name, ...rest) => name === 'obsidian' ? { Plugin, PluginSettingTab, Setting } : load(name, ...rest);

global.document = {};
(async () => {
  const src = fs.readFileSync(mainPath, 'utf8') + '\nmodule.exports.removeRepeats = removeRepeats;';
  const m = new Module('main'); m._compile(src, mainPath);
  const P = m.exports;
  assert.strictEqual(P.removeRepeats('md, ts\n.MD c cpp ts, c'), 'md, ts c cpp');

  const p = new P(); p.app = { plugins: { plugins: {} } }; await p.onload();
  p.tab.display();
  assert.ok(toggles[0].disabled && toggles[0].row.desc.includes('not detected'));
  p.settings.includeVSCodeEditor = true;
  assert.ok(p.isUnsupported('a.ts'));
  p.app.plugins.plugins['vscode-editor'] = { settings: { extensions: [' .TS', 'log'] } };
  assert.ok(!p.isUnsupported('a.ts') && p.isUnsupported('a.zip'));
  p.settings.includeVSCodeEditor = false;
  assert.ok(p.isUnsupported('a.ts'));
  p.tab.display();
  assert.ok(!toggles[1].disabled);
  assert.ok(toggles[1].row.desc.includes('Detected in VSCode Editor: ts, log'));
  assert.ok(toggles[1].row.desc.includes('above: none'));

  const box = areas[1];
  box.value = 'md c md'; await box.change(box.value); box.blur();
  assert.deepStrictEqual(p.settings.extensions, ['md', 'c']);
  assert.strictEqual(box.value, 'md c');
  await box.change('md log');
  assert.ok(toggles[1].row.desc.includes('above: log'));
  console.log('all passed');
})();

