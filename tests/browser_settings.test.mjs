import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const source = await readFile(
  new URL("../context-menu.uc.js", import.meta.url),
  "utf8",
);
const hooks = source.slice(
  source.indexOf("  function hookZenSettings()"),
  source.indexOf("  function openSettings()"),
);
const url =
  "chrome://browser/content/zen-components/windows/zen-settings-window.xhtml";

function setup() {
  const prefs = new Map();
  const calls = [];
  const settings = {
    windowURL: url,
    open(pane) {
      calls.push(pane);
      return "window";
    },
  };
  const original = settings.open;
  let top;
  const services = { wm: { getMostRecentWindow: () => top } };

  function makeWindow() {
    const listeners = new Map();
    const win = {
      ZenSettings: settings,
      openPreferences: (...args) => calls.push(args),
      addEventListener: (type, fn) => listeners.set(type, fn),
      removeEventListener: (type) => listeners.delete(type),
    };
    const gBrowser = {
      tabs: [],
      addTrustedTab(spec) {
        const events = new Map();
        const browser = {
          currentURI: { spec },
          contentDocument: {},
          contentWindow: {},
          addEventListener: (type, fn) => events.set(type, fn),
          removeEventListener: (type) => events.delete(type),
          load() {
            events.get("load")?.({ target: this.contentDocument });
          },
        };
        const tab = { linkedBrowser: browser };
        this.tabs.push(tab);
        return tab;
      },
    };
    const cleanups = [];
    vm.runInNewContext(`${hooks}\nhookZenSettings(); hookBrowserSettings();`, {
      window: win,
      gBrowser,
      Services: services,
      cleanups,
      isOn: (name) => prefs.get(name) ?? false,
      unloaded: false,
    });
    return {
      win,
      gBrowser,
      unload: () => cleanups.forEach((cleanup) => cleanup()),
      close: () => listeners.get("unload")?.(),
    };
  }
  return {
    prefs,
    calls,
    settings,
    original,
    makeWindow,
    setTop: (win) => (top = win),
  };
}

test("Zen settings tab is opt-in, reused, and opens a requested pane after loading", () => {
  const env = setup();
  const { win, gBrowser, unload } = env.makeWindow();
  env.setTop(win);
  assert.equal(env.settings.open(), "window");
  env.prefs.set("uc.fixcontext.zensettingsintab", true);
  env.settings.open("advanced");
  const browser = gBrowser.selectedTab.linkedBrowser;
  const panes = [];
  browser.contentWindow.gZenSettingsWindow = {
    showPane: (pane) => panes.push(pane),
  };
  browser.load();
  assert.deepEqual(panes, ["advanced"]);
  env.settings.open("appearance");
  assert.deepEqual(panes, ["advanced", "appearance"]);
  assert.equal(gBrowser.tabs.length, 1);
  unload();
  assert.equal(env.settings.open, env.original);
});

test("classic settings routing remains independent and unload restores both hooks", () => {
  const env = setup();
  const { win, unload } = env.makeWindow();
  env.setTop(win);
  env.prefs.set("uc.fixcontext.settingsintab", true);
  win.openPreferences();
  win.openPreferences("panePrivacy");
  assert.deepEqual(env.calls, [
    ["paneGeneral", undefined],
    ["panePrivacy", undefined],
  ]);
  unload();
  win.openPreferences();
  assert.deepEqual(env.calls.at(-1), []);
  assert.equal(env.settings.open, env.original);
});

test("shared hook follows the active browser and survives closing another window", () => {
  const env = setup();
  const first = env.makeWindow();
  const second = env.makeWindow();
  env.prefs.set("uc.fixcontext.zensettingsintab", true);
  env.setTop(first.win);
  env.settings.open();
  env.setTop(second.win);
  first.close();
  env.settings.open();
  assert.equal(first.gBrowser.tabs.length, 1);
  assert.equal(second.gBrowser.tabs.length, 1);
  second.unload();
  assert.equal(env.settings.open, env.original);
});
