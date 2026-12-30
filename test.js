// Loads the plugin with a stubbed obsidian module and checks it. Run: node test.js
const Module = require('module');
const assert = require('assert');

const settings = [];
const node = (o = {}) => ({ text: o.text ?? '', kids: [], createDiv(a) { const n = node(a); this.kids.push(n); return n; }, createSpan(a) { return this.createDiv(a); } });
const textOf = (n) => [n.text, ...n.kids.map(textOf)].join(' ').replace(/ +/g, ' ').trim();
class Setting {
  constructor() { this.descEl = node(); settings.push(this); }
  setName(name) { this.name = name; return this; }
  setDesc() { return this; }
  setHeading() { return this; }
  addToggle(f) {
    this.toggle = { setValue(v) { this.value = v; return this; }, onChange(fn) { this.change = fn; return this; } };
    f(this.toggle); return this;
  }
}
const handlers = {}, opened = [];
class Plugin { registerDomEvent(_, type, fn) { handlers[type] = fn; } addSettingTab(t) { this.tab = t; } async loadData() { return { extensions: ['zip'] }; } async saveData() {} }
class PluginSettingTab { constructor() { this.containerEl = { empty() {} }; } }
const load = Module._load;
Module._load = (name, ...rest) => name === 'obsidian' ? { Notice: class {}, Plugin, PluginSettingTab, Setting } : load(name, ...rest);

global.document = {};
(async () => {
  const P = require('./main.js');
  const typeByExtension = { md: 'markdown', ts: 'vscode-editor', log: 'vscode-editor' };
  const viewByType = { markdown: 'e=>new Ye(e)', 'vscode-editor': 'leaf=>new CodeEditorView(leaf,this)' };
  const p = new P();
  p.app = {
    viewRegistry: { typeByExtension, viewByType },
    plugins: { plugins: { 'vscode-editor': { manifest: { id: 'vscode-editor', name: 'VSCode Editor', dir: 'v' } } } },
    vault: { adapter: { read: async () => `x="vscode-editor";register(${viewByType['vscode-editor']})` } },
    workspace: { containerEl: { querySelectorAll: () => [] } },
    openWithDefaultApp: (path) => opened.push(path),
  };
  await p.onload();
  assert.ok(!p.isUnsupported('a.MD') && !p.isUnsupported('a.ts') && !p.isUnsupported('noext'));
  assert.ok(p.isUnsupported('a.zip'));

  await p.tab.display();
  const [own, , vsCode] = settings;
  assert.strictEqual(textOf(own.descEl), 'Always on. These open on a single click. md');
  assert.strictEqual(vsCode.name, 'VSCode Editor');
  assert.strictEqual(textOf(vsCode.descEl), 'ts log');
  assert.strictEqual(vsCode.toggle.value, true);
  await vsCode.toggle.change(false);
  assert.ok(p.isUnsupported('a.ts') && !p.isUnsupported('a.md'));
  await vsCode.toggle.change(true);
  assert.deepStrictEqual(p.settings.ignoredViewTypes, []);

  // Mouse and pen are intercepted, a finger tap is left to Obsidian.
  const title = { getAttribute: () => 'a.exe', classList: { add() {} } };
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
