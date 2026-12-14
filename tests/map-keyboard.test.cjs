const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function mapControls() {
  const elements = new Map();
  const document = {
    settingsOpen: false,
    nativeDialogOpen: false,
    activeElement: 'map',
    querySelectorAll() { return []; },
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, {
        hidden: false,
        classList: new Set(['open']),
        focus: () => { document.activeElement = id; }
      });
      return elements.get(id);
    },
    querySelector(selector) {
      return (this.settingsOpen && selector.includes('#services-dialog:not([hidden])')) ||
        (this.nativeDialogOpen && selector.includes('dialog[open]')) ? {} : null;
    },
    addEventListener(type, handler) {
      if (type === 'keydown') this.keydown = handler;
    }
  };
  for (const id of ['sidebar', 'detail-panel']) {
    const classes = document.getElementById(id).classList;
    classes.remove = classes.delete.bind(classes);
  }
  const context = vm.createContext({document, window: {addEventListener() {}}});
  vm.runInContext(fs.readFileSync(require.resolve('../app.js'), 'utf8') + '\nwireControls();', context);
  function press(key, modifiers = {}) {
    const event = {key, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...modifiers};
    document.keydown(event);
    return event;
  }
  return {document, press};
}

for (const modal of ['settingsOpen', 'nativeDialogOpen']) {
  test(`map keyboard commands wait for ${modal} to close`, () => {
    const {document, press} = mapControls();
    document[modal] = true;
    document.activeElement = 'dialog-control';
    for (const modifier of [{metaKey: true}, {ctrlKey: true}]) {
      assert.equal(press('k', modifier).defaultPrevented, true);
      assert.equal(document.activeElement, 'dialog-control');
    }
    assert.equal(press('Escape').defaultPrevented, false);
    assert.equal(document.getElementById('detail-panel').classList.has('open'), true);
    assert.equal(document.getElementById('search-results').hidden, false);

    document[modal] = false;
    assert.equal(press('K', {ctrlKey: true}).defaultPrevented, true);
    assert.equal(document.activeElement, 'search');
    press('Escape');
    assert.equal(document.getElementById('search-results').hidden, true);
    assert.equal(document.getElementById('detail-panel').classList.has('open'), false);
  });
}
