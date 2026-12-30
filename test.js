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
const node = (o = {}) => ({ text: o.text ?? '', kids: [], empty() { this.kids = []; }, createDiv(a) { const n = node(a); this.kids.push(n); return n; }, createSpan(a) { return this.createDiv(a); } });
const textOf = (n) => [n.text, ...n.kids.map(textOf)].join(' ');
class Setting {
  constructor() { this.descEl = node(); }
  setName() { return this; }
  setDesc(d) { this.desc = d; return this; }
  addTextArea(f) { const t = control({ inputEl: { addEventListener(_, fn) { t.blur = fn; } }, row: this }); areas.push(t); f(t); return this; }
  addToggle(f) { const t = control({ row: this }); toggles.push(t); f(t); return this; }
}
const handlers = {}, opened = [];
class Plugin { registerDomEvent(_, type, fn) { handlers[type] = fn; } addSettingTab(t) { this.tab = t; } async loadData() { return null; } async saveData() {} }
class PluginSettingTab { constructor() { this.containerEl = { empty() {} }; } }
const mainPath = require('path').join(__dirname, 'main.js');
const load = Module._load;
Module._load = (name, ...rest) => name === 'obsidian' ? { Notice: class {}, Plugin, PluginSettingTab, Setting } : load(name, ...rest);

global.document = {};
(async () => {
  const src = fs.readFileSync(mainPath, 'utf8') + '\nmodule.exports.removeRepeats = removeRepeats;';
  const m = new Module('main'); m._compile(src, mainPath);
  const P = m.exports;
  assert.strictEqual(P.removeRepeats('md, ts\n.TS c cpp ts, c'), 'ts c cpp');

  const p = new P(); p.app = { plugins: { plugins: {} } }; await p.onload();
  assert.ok(['a.md', 'a.canvas', 'a.base', 'a.png'].every((f) => !p.isUnsupported(f)) && p.isUnsupported('a.txt'));
  p.tab.display();
  assert.ok(toggles[0].disabled && textOf(toggles[0].row.descEl).includes('not detected'));
  p.settings.includeVSCodeEditor = true;
  assert.ok(p.isUnsupported('a.ts'));
  p.app.plugins.plugins['vscode-editor'] = { settings: { extensions: [' .TS', 'log'] } };
  assert.ok(!p.isUnsupported('a.ts') && p.isUnsupported('a.zip'));
  p.settings.includeVSCodeEditor = false;
  assert.ok(p.isUnsupported('a.ts'));
  p.tab.display();
  assert.ok(!toggles[1].disabled);
  assert.ok(textOf(toggles[1].row.descEl).includes('(2)  ts log'));
  assert.ok(!textOf(toggles[1].row.descEl).includes('Also in your'));

  const box = areas[1];
  box.value = 'md c zip c'; await box.change(box.value); box.blur();
  assert.deepStrictEqual(p.settings.extensions, ['md', 'c', 'zip']);
  assert.strictEqual(box.value, 'c zip');
  await box.change('c log');
  assert.ok(textOf(toggles[1].row.descEl).includes('above (1)  log'));
  // Mouse and pen are intercepted, a finger tap is left to Obsidian.
  const title = { getAttribute: () => 'a.exe', classList: { add() {} } };
  p.app.workspace = { containerEl: { querySelectorAll: () => [] } };
  p.app.openWithDefaultApp = (path) => opened.push(path);
  for (const [pointerType, taken] of [['mouse', true], ['pen', true], ['touch', false]]) {
    let stopped = 0;
    const evt = { pointerType, target: { closest: () => title }, preventDefault() {}, stopPropagation() { stopped++; } };
    opened.length = 0;
    handlers.pointerdown(evt); handlers.click(evt); handlers.dblclick(evt);
    assert.strictEqual(stopped, taken ? 2 : 0, pointerType);
    assert.deepStrictEqual(opened, taken ? ['a.exe'] : [], pointerType);
  }
  console.log('all passed');
})();

