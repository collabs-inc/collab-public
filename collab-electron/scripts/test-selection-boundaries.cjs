// Run with: bunx electron scripts/test-selection-boundaries.cjs
// --baseline deliberately omits the guard to reproduce the shell-wide selection.
const { app, BrowserWindow, Menu } = require("electron");
const assert = require("node:assert/strict");
const { readFileSync, mkdtempSync, rmSync } = require("node:fs");
const { join } = require("node:path");
const { tmpdir } = require("node:os");

const profile = mkdtempSync(join(tmpdir(), "collab-selection-test-"));
app.setPath("userData", profile);
app.on("window-all-closed", () => {});

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  const wc = win.webContents;
  await win.loadURL("data:text/html," + encodeURIComponent(`
    <button id="chrome">Files</button>
    <div class="embedded-view"><div id="first" contenteditable="true">First note</div></div>
    <div class="embedded-view"><div id="second" contenteditable="true">Second note</div></div>
    <div class="embedded-view"><p id="preview">Read-only preview</p></div>
    <input id="url" value="https://example.test/">
    <textarea id="terminal" class="xterm-helper-textarea">terminal input</textarea>
  `));
  if (!process.argv.includes("--baseline")) {
    const source = readFileSync(join(__dirname, "../src/windows/shell/src/selection-boundaries.js"), "utf8");
    await wc.executeJavaScript(`import(${JSON.stringify("data:text/javascript," + encodeURIComponent(source))}).then(m => { m.initSelectionBoundaries(document); })`);
  }
  const evaluate = (code) => wc.executeJavaScript(code);
  const selection = () => evaluate("getSelection().toString()");
  // Let Chromium dispatch the asynchronous selectionchange event.
  const settle = () => evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))");
  const focus = (id) => evaluate(`getSelection().removeAllRanges(); document.getElementById(${JSON.stringify(id)}).focus()`);

  for (const modifier of ["meta", "control"]) {
    await focus("chrome");
    if (!process.argv.includes("--baseline")) {
      assert.equal(await evaluate(`(() => { const e = new KeyboardEvent('keydown', { key: 'a', ${modifier === "meta" ? "metaKey" : "ctrlKey"}: true, bubbles: true, cancelable: true }); document.activeElement.dispatchEvent(e); return e.defaultPrevented; })()`), true, "shell handles the select-all shortcut");
    }
    wc.sendInputEvent({ type: "keyDown", keyCode: "A", modifiers: [modifier] });
    wc.sendInputEvent({ type: "keyUp", keyCode: "A", modifiers: [modifier] });
    await settle();
    assert.equal(await selection(), "", `${modifier}+A must not select app chrome`);
  }

  // The native Edit > Select All action bypasses DOM keydown listeners.
  await focus("chrome");
  wc.selectAll();
  await settle();
  assert.equal(await selection(), "", "native Select All must not select the shell");

  for (const [id, expected] of [["first", "First note"], ["second", "Second note"]]) {
    await focus(id);
    wc.selectAll();
    await settle();
    assert.equal(await selection(), expected, "rich-text selection stays in its editor");
  }
  for (const id of ["url", "terminal"]) {
    await focus(id);
    assert.equal(await evaluate(`(() => { const e = new KeyboardEvent('keydown', { key: 'a', metaKey: true, bubbles: true, cancelable: true }); document.activeElement.dispatchEvent(e); return e.defaultPrevented; })()`), false, "input keeps its select-all shortcut");
    wc.selectAll();
    await settle();
    assert.equal(await evaluate(`(() => { const e = document.getElementById('${id}'); return e.value.slice(e.selectionStart, e.selectionEnd); })()`), id === "url" ? "https://example.test/" : "terminal input");
  }

  await evaluate(`{ document.activeElement.blur(); const r = document.createRange(); r.selectNodeContents(document.getElementById('preview')); getSelection().removeAllRanges(); getSelection().addRange(r); }`);
  await settle();
  assert.equal(await selection(), "Read-only preview", "manual selection within a panel remains copyable");
  await evaluate(`{ const r = document.createRange(); r.setStart(document.getElementById('first').firstChild, 0); r.setEnd(document.getElementById('second').firstChild, 6); getSelection().removeAllRanges(); getSelection().addRange(r); }`);
  await settle();
  assert.equal(await selection(), "", "selections cannot span separate panels");

  console.log("PASS: shell shortcuts, native menu, rich editors, URL/terminal inputs, and panel boundaries");
  win.destroy();
}).then(() => app.exit(0)).catch(error => {
  console.error(error);
  app.exit(1);
});
app.on("quit", () => rmSync(profile, { recursive: true, force: true }));
