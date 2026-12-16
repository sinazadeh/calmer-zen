import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const source = await readFile(
  new URL("../context-menu.uc.js", import.meta.url),
  "utf8",
);
const hooks = source.slice(
  source.indexOf("  let openZenSettingsTab = null;"),
  source.indexOf("  function openSettings()"),
);
const clickHook = source.slice(
  source.indexOf("  function onPreferencesClick(e)"),
  source.indexOf("  function hookModCard(browser)"),
);
const url =
  "chrome://browser/content/zen-components/windows/zen-settings-window.xhtml";

test("clearing the startup cache requires confirmation and reports failures", async () => {
  const page = await readFile(
    new URL("../context-menu/settings.js", import.meta.url),
    "utf8",
  );
  const action = page.slice(
    page.indexOf("async function clearStartupCache()"),
    page.indexOf("const clearCacheButton"),
  );
  const calls = [];
  const status = { textContent: "" };
  const context = {
    ask: async () => false,
    Services: {
      appinfo: { invalidateCachesOnRestart: () => calls.push("invalidate") },
      startup: { quit: (flags) => calls.push(flags) },
    },
    Ci: { nsIAppStartup: { eRestart: 2, eAttemptQuit: 4 } },
    document: { getElementById: () => status },
    console: { error: (...args) => calls.push(args) },
  };
  vm.runInNewContext(action, context);
  await context.clearStartupCache();
  assert.deepEqual(calls, []);
  context.ask = async () => true;
  await context.clearStartupCache();
  assert.deepEqual(calls, ["invalidate", 6]);
  calls.length = 0;
  context.Services.appinfo.invalidateCachesOnRestart = () => {
    throw new Error("failed");
  };
  await context.clearStartupCache();
  assert.equal(calls.length, 1);
  assert.match(status.textContent, /couldn't clear/i);
});

test("existing user preferences migrate once without overwriting newer choices", async () => {
  const shared = await readFile(
    new URL("../context-menu/menus.js", import.meta.url),
    "utf8",
  );
  const Z = vm.runInNewContext(`${shared}\nZenContextMenuShared;`, {});
  const migration = source.slice(
    source.indexOf("  function migratePreferenceNames()"),
    source.indexOf('  // The "Hide ..." options'),
  );
  const values = new Map([
    ["uc.hidecontext.items", '["#context_reloadTab"]'],
    ["uc.fixcontext.iconpack", "fluent"],
    ["uc.fixcontext.centerbookmarks", true],
    ["uc.calmerzen.fixcontext.centerbookmarks", false],
    ["uc.hidecontext.icons", "invalid"],
  ]);
  const errors = [];
  const read = (name, fallback, type) => {
    if (!values.has(name)) return fallback;
    const value = values.get(name);
    if (typeof value !== type) throw new TypeError(name);
    return value;
  };
  const prefs = {
    prefHasUserValue: (name) => values.has(name),
    getBoolPref: (name, fallback) => read(name, fallback, "boolean"),
    getStringPref: (name) => read(name, undefined, "string"),
    setBoolPref: (name, value) => values.set(name, value),
    setStringPref: (name, value) => values.set(name, value),
  };
  const context = {
    Z,
    Services: { prefs },
    log: (...args) => errors.push(args),
  };
  vm.runInNewContext(`${migration}\nmigratePreferenceNames();`, context);
  assert.equal(values.get(Z.PREF_HIDDEN), '["#context_reloadTab"]');
  assert.equal(values.get(Z.PREF_ICON_PACK), "fluent");
  assert.equal(values.get("uc.calmerzen.fixcontext.centerbookmarks"), false);
  assert.equal(values.get("uc.fixcontext.centerbookmarks"), true);
  assert.equal(values.has("uc.calmerzen.preferencesMigrated"), false);
  assert.equal(errors.length, 1);
  values.set("uc.hidecontext.icons", true);
  vm.runInNewContext("migratePreferenceNames();", context);
  assert.equal(values.get("uc.calmerzen.hidecontext.icons"), true);
  assert.equal(values.get("uc.calmerzen.preferencesMigrated"), true);
  values.delete(Z.PREF_HIDDEN);
  vm.runInNewContext("migratePreferenceNames();", context);
  assert.equal(values.has(Z.PREF_HIDDEN), false);
});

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
    vm.runInNewContext(
      `${hooks}\n${clickHook}\nhookZenSettings(); hookBrowserSettings(); window.onPreferencesClick = onPreferencesClick;`,
      {
        window: win,
        gBrowser,
        Services: services,
        cleanups,
        SINE_MOD_ID: "zen-context-menu",
        isOn: (name) => prefs.get(name) ?? false,
        unloaded: false,
      },
    );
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
  env.prefs.set("uc.calmerzen.fixcontext.zensettingsintab", true);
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
  env.prefs.set("uc.calmerzen.fixcontext.settingsintab", true);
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
  env.prefs.set("uc.calmerzen.fixcontext.zensettingsintab", true);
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

test("the Firefox settings link can open a Zen tab independently of the Settings command", () => {
  const env = setup();
  const { win, gBrowser, unload } = env.makeWindow();
  env.setTop(win);
  env.prefs.set("uc.calmerzen.fixcontext.settingsintab", true);
  const event = () => ({
    button: 0,
    target: {
      closest: (selector) =>
        selector === "#category-zen-settings" ? {} : null,
    },
    preventDefault() {
      this.prevented = true;
    },
    stopImmediatePropagation() {
      this.stopped = true;
    },
  });
  const disabled = event();
  win.onPreferencesClick(disabled);
  assert.equal(disabled.prevented, undefined);
  assert.equal(gBrowser.tabs.length, 0);

  env.prefs.set("uc.calmerzen.fixcontext.zenlinkintab", true);
  win.openPreferences();
  assert.deepEqual(env.calls.at(-1), ["paneGeneral", undefined]);
  assert.equal(env.settings.open(), "window");
  const enabled = event();
  win.onPreferencesClick(enabled);
  assert.equal(enabled.prevented, true);
  assert.equal(enabled.stopped, true);
  assert.equal(gBrowser.selectedTab.linkedBrowser.currentURI.spec, url);
  win.onPreferencesClick(event());
  assert.equal(gBrowser.tabs.length, 1);
  unload();
  const afterUnload = event();
  win.onPreferencesClick(afterUnload);
  assert.equal(afterUnload.prevented, undefined);
});

test("settings cards separate menu and browser controls without losing their preferences", async () => {
  const page = await readFile(
    new URL("../context-menu/settings.js", import.meta.url),
    "utf8",
  );
  const definitions = page.slice(
    page.indexOf("const OPTIONS = ["),
    page.indexOf("const isOn ="),
  );
  const render = page.slice(
    page.indexOf("function renderOptions()"),
    page.indexOf("/* ---------- backup ---------- */"),
  );
  const values = new Map();
  const links = new Map();
  const containers = new Map(
    [
      "options",
      "browser-appearance-options",
      "browsing-options",
      "browser-behavior-options",
    ].map((id) => [
      id,
      {
        parentElement: { querySelector: () => ({ id }) },
        replaceChildren(...children) {
          this.children = children;
        },
      },
    ]),
  );
  const context = {
    Z: { ICON_PACKS: [] },
    inZen: true,
    isMac: false,
    hasBrowserPref: () => false,
    chromeWin: { ZenSettings: {} },
    Services: {
      appinfo: { OS: "WINNT" },
      prefs: { getPrefType: () => 1, prefIsLocked: () => false, PREF_BOOL: 1 },
    },
    document: {
      getElementById: (id) => containers.get(id),
      querySelector: (selector) => {
        if (!links.has(selector)) links.set(selector, {});
        return links.get(selector);
      },
    },
    isOn: () => false,
    optionValue: (option) => values.get(option.pref) ?? false,
    optionText: (option) => option.title,
    renderChoices: (option) => ({ title: option.title }),
    renderPreview() {},
    prefs: { setBool: (pref, value) => values.set(pref, value) },
    h: (tag, props, ...children) => ({
      tag,
      props,
      children: children.filter((child) => child != null && child !== false),
    }),
  };
  vm.runInNewContext(`${definitions}\n${render}\nrenderOptions();`, context);
  const titles = (id) =>
    containers
      .get(id)
      .children.map((option) => option.title ?? option.children[0]);
  assert.ok(titles("options").includes("Icons"));
  assert.ok(!titles("options").includes("Browser settings"));
  assert.ok(titles("browser-appearance-options").includes("Center bookmarks"));
  assert.ok(titles("browser-behavior-options").includes("Browser settings"));
  assert.ok(titles("browser-behavior-options").includes("Disable Zen Library"));
  const center = containers
    .get("browser-appearance-options")
    .children.find((option) => option.children[0] === "Center bookmarks");
  center.children[1].props.onchange({ target: { checked: true } });
  assert.equal(values.get("uc.calmerzen.fixcontext.centerbookmarks"), true);
  assert.equal(
    containers
      .get("browser-appearance-options")
      .children.find((option) => option.children[0] === "Center bookmarks")
      .children[1].props.checked,
    true,
  );
  context.chromeWin = {};
  context.Services.prefs.getPrefType = () => 0;
  vm.runInNewContext("renderOptions();", context);
  assert.equal(
    containers.get("browser-behavior-options").parentElement.hidden,
    true,
  );
  assert.equal(
    links.get('[data-section="browser-behavior-options"]').hidden,
    true,
  );
});

test("browser controls preserve preferences, reflect external changes, and report failed writes", async () => {
  const page = await readFile(
    new URL("../context-menu/settings.js", import.meta.url),
    "utf8",
  );
  const definitions = page.slice(
    page.indexOf("const OPTIONS = ["),
    page.indexOf("/* ---------- helpers ---------- */"),
  );
  const rendering = page.slice(
    page.indexOf("const optionText ="),
    page.indexOf("/* ---------- backup ---------- */"),
  );
  const backupLists = page.slice(
    page.indexOf("const BACKUP_OPTIONS ="),
    page.indexOf("function backupStatus"),
  );
  const values = new Map([
    ["zen.tabs.show-newtab-vertical", true],
    ["zen.urlbar.behavior", "unrecognized"],
    ["browser.ctrlTab.sortByRecentlyUsed", false],
    ["accessibility.typeaheadfind", false],
    ["browser.menu.showViewImageInfo", false],
    ["zen.keyboard.global-shortcuts.enabled", true],
  ]);
  const original = new Map(values);
  const locked = new Set(["zen.keyboard.global-shortcuts.enabled"]);
  const status = { textContent: "" };
  const errors = [];
  let failWrites = false;
  const containers = new Map(
    [
      "options",
      "browser-appearance-options",
      "browsing-options",
      "browser-behavior-options",
    ].map((id) => [
      id,
      {
        parentElement: { querySelector: () => ({ id }) },
        replaceChildren(...children) {
          this.children = children;
        },
      },
    ]),
  );
  const context = {
    Z: { ICON_PACKS: [], DEFAULT_ON: [] },
    inZen: true,
    isMac: false,
    chromeWin: {},
    Services: {
      appinfo: { OS: "WINNT" },
      prefs: { prefIsLocked: (pref) => locked.has(pref) },
    },
    hasBrowserPref: (name, _type, allowMissing) =>
      values.has(name) || allowMissing,
    prefs: {
      getBool: (name, fallback) => values.get(name) ?? fallback,
      getString: (name, fallback) => values.get(name) ?? fallback,
      setBool(name, value) {
        if (failWrites) throw new Error("write failed");
        values.set(name, value);
      },
      setString(name, value) {
        if (failWrites) throw new Error("write failed");
        values.set(name, value);
      },
    },
    document: {
      getElementById: (id) =>
        id === "browsing-status" ? status : containers.get(id),
      querySelector: () => ({}),
    },
    console: { error: (...args) => errors.push(args) },
    renderPreview() {},
    h: (tag, props, ...children) => ({
      tag,
      props,
      children: children
        .flat()
        .filter((child) => child != null && child !== false),
    }),
  };
  vm.runInNewContext(
    `${definitions}\n${rendering}\n${backupLists}\n` +
      `OPTIONS.splice(0, OPTIONS.length, ...OPTIONS.filter((option) => option.browserPref));\nrenderOptions();`,
    context,
  );
  const rows = () => containers.get("browsing-options").children;
  const row = (title) =>
    rows().find((item) => item.children[0].children[0].children[0] === title);
  assert.deepEqual(values, original, "rendering must not write preferences");
  assert.ok(
    row("Start in compact mode"),
    "missing startup pref remains available",
  );
  const address = row("Address bar behavior");
  assert.match(
    address.children[0].children[2].children[0],
    /not a supported choice/,
  );
  assert.equal(
    address.children[1].children.filter(
      (button) => button.props["aria-checked"] === "true",
    ).length,
    0,
  );
  address.children[1].children
    .find((button) => button.children[0] === "Floating")
    .props.onclick();
  assert.equal(values.get("zen.urlbar.behavior"), "float");
  assert.equal(
    row("Global keyboard shortcuts").children[1].props.disabled,
    true,
  );

  values.set("browser.ctrlTab.sortByRecentlyUsed", true);
  vm.runInNewContext("renderOptions();", context);
  assert.equal(
    row("Ctrl+Tab: recently used tabs first").children[1].props.checked,
    true,
  );
  failWrites = true;
  row("Ctrl+Tab: recently used tabs first").children[1].props.onchange({
    target: { checked: false },
  });
  assert.equal(values.get("browser.ctrlTab.sortByRecentlyUsed"), true);
  assert.equal(
    row("Ctrl+Tab: recently used tabs first").children[1].props.checked,
    true,
  );
  assert.match(status.textContent, /Couldn't change/);
  assert.equal(errors.length, 1);
  assert.equal(
    vm.runInNewContext(
      'Object.hasOwn(BACKUP_CHOICES, "zen.urlbar.behavior")',
      context,
    ),
    false,
  );
  assert.equal(
    vm.runInNewContext(
      'BACKUP_OPTIONS.includes("browser.ctrlTab.sortByRecentlyUsed")',
      context,
    ),
    false,
  );
});
