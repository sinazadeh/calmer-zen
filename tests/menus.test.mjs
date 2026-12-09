import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

import { extractPrefs } from "../scripts/css_targets.mjs";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

// context-menu/menus.js is a plain script shared by the browser window and
// the settings page; run it the way they do.
const Z = vm.runInNewContext(
  `${await read("context-menu/menus.js")}\nZenContextMenuShared;`,
  {},
);
const css = await read("chrome.css");
// Arrays from another context don't deepEqual this one's.
const plain = (value) => JSON.parse(JSON.stringify(value));

test("itemKey prefers ids, then localization ids, commands and labels", () => {
  const key = (info) => Z.itemKey({ tag: "menuitem", ...info }, "menu");
  assert.equal(
    key({ id: "context_pinTab", label: "Pin Tab" }),
    "#context_pinTab",
  );
  assert.equal(
    key({ l10n: "zen-panel-ui-workspaces-create", command: "cmd_x" }),
    "menu|l10n:zen-panel-ui-workspaces-create",
  );
  assert.equal(
    key({ command: "cmd_zenNewEmptySplit" }),
    "menu|cmd:cmd_zenNewEmptySplit",
  );
  assert.equal(key({ label: "Something" }), "menu|label:Something");
  assert.equal(key({}), null);
});

test("itemKey keeps extensions' items apart from their session ids", () => {
  const key = (info) =>
    Z.itemKey({ tag: "menuitem", extension: true, ...info }, "menu");
  // Named by the extension: stable.
  assert.equal(
    key({ id: "_d634138d-c276-4fc8-924b-40a0ea21d284_-menuitem-_fill" }),
    "#_d634138d-c276-4fc8-924b-40a0ea21d284_-menuitem-_fill",
  );
  // Numbered by Firefox, differently every session.
  assert.equal(
    key({ id: "read-later_example_com-menuitem-12", label: "Open list" }),
    "ext:read-later_example_com|Open list",
  );
  assert.equal(
    key({
      tag: "menu",
      id: "read-later_example_com-menuitem-3",
      extType: "top-level-menu",
      label: "Read Later",
    }),
    "ext:read-later_example_com",
  );
  assert.equal(key({ id: "read-later_example_com-menuitem-4" }), null);
});

test("widgetId matches Firefox's ids for extensions", () => {
  assert.equal(Z.widgetId("read-later@example.com"), "read-later_example_com");
  assert.equal(
    Z.widgetId("{D634138D-c276-4fc8-924b-40a0ea21d284}"),
    "_d634138d-c276-4fc8-924b-40a0ea21d284_",
  );
});

test("extensionOf finds the extension of an item key", () => {
  assert.equal(
    Z.extensionOf("ext:read-later_example_com|Open list"),
    "read-later_example_com",
  );
  assert.equal(
    Z.extensionOf("#_d634138d-c276-4fc8-924b-40a0ea21d284_-menuitem-_fill"),
    "_d634138d-c276-4fc8-924b-40a0ea21d284_",
  );
  assert.equal(Z.extensionOf("#context_pinTab"), null);
});

test("sourceOf recognizes Zen's and mods' items", () => {
  assert.equal(Z.sourceOf({ id: "context_zen-add-essential" }), "Zen");
  assert.equal(Z.sourceOf({ l10n: "zen-panel-ui-folder-create" }), "Zen");
  assert.equal(Z.sourceOf({ command: "cmd_zenNewEmptySplit" }), "Zen");
  assert.equal(
    Z.sourceOf({ id: "context_opentabaswebpanel" }),
    "Second Sidebar",
  );
  assert.equal(Z.sourceOf({ id: "context_zsg-settings" }), "Tab Groups");
  assert.equal(
    Z.sourceOf({ id: "toolbar-context-zcm-settings" }),
    "Calmer Zen",
  );
  assert.equal(Z.sourceOf({ id: "context_pinTab" }), null);
});

test("aliases point at items that aren't aliases themselves", () => {
  for (const [alias, target] of Object.entries(Z.ALIASES)) {
    assert.notEqual(alias, target);
    assert.ok(!(target in Z.ALIASES), `${alias} -> ${target} is a chain`);
    assert.equal(Z.canonicalKey(alias), target);
  }
  assert.equal(Z.canonicalKey("#context_closeTab"), "#context_closeTab");
});

test("separatorsToHide leaves no separator at an edge or next to another", () => {
  const item = (visible = true) => ({ separator: false, visible });
  const sep = (visible = true) => ({ separator: true, visible });
  const hide = (entries) =>
    [...Z.separatorsToHide(entries)].sort((a, b) => a - b);
  assert.deepEqual(hide([item(), sep(), item()]), []);
  assert.deepEqual(hide([sep(), item(), sep()]), [0, 2]);
  // Everything between two separators hidden.
  assert.deepEqual(hide([item(), sep(), item(false), sep(), item()]), [3]);
  // Already hidden separators are left alone.
  assert.deepEqual(hide([item(), sep(false), sep(), item()]), []);
  assert.deepEqual(hide([item(false), sep(), item(false)]), [1]);
  assert.deepEqual(hide([]), []);
});

test("groupRows splits menus without sections at their separators", () => {
  const rows = [
    { separator: true },
    { key: "#a" },
    { separator: true },
    { separator: true },
    { key: "#b" },
    { key: "#c" },
    { separator: true },
  ];
  assert.deepEqual(
    plain(Z.groupRows({}, rows)).map((group) =>
      group.rows.map((row) => row.key),
    ),
    [["#a"], ["#b", "#c"]],
  );
});

test("groupRows puts unnamed items with their neighbors", () => {
  const menu = {
    sections: [
      { title: "Links", ids: ["link1", "link2"] },
      { title: "Search", ids: ["search"] },
    ],
  };
  const groups = plain(
    Z.groupRows(menu, [
      { key: "#zen-before" },
      { key: "#link1" },
      { key: "#mod-link" },
      { separator: true },
      { key: "#link2" },
      { key: "#search" },
      { key: "#mod-search" },
      { key: "#ext", extension: true },
      { key: "#mod-end" },
    ]),
  );
  assert.deepEqual(
    groups.map((group) => [group.title, group.rows.map((row) => row.key)]),
    [
      ["Links", ["#zen-before", "#link1", "#mod-link", "#link2"]],
      ["Search", ["#search"]],
      ["More", ["#mod-search", "#mod-end"]],
      ["Extensions", ["#ext"]],
    ],
  );
});

test("parseHidden ignores anything that isn't an item key", () => {
  assert.deepEqual(
    [
      ...Z.parseHidden(
        '["#context_unpinTab", 3, "", null, "#context_closeTab"]',
      ),
    ],
    ["#context_pinTab", "#context_closeTab"],
  );
  assert.deepEqual([...Z.parseHidden("not json")], []);
  assert.deepEqual([...Z.parseHidden('{"a": 1}')], []);
  assert.equal(Z.serializeHidden(new Set(["#b", "#a"])), '["#a","#b"]');
});

test("menu order keeps stable canonical keys and known menus only", () => {
  const orders = Z.parseOrders(
    JSON.stringify({
      tabContextMenu: [
        "#context_unpinTab",
        "#context_pinTab",
        3,
        "#context_reloadTab",
      ],
      unknownMenu: ["#x"],
    }),
  );
  assert.deepEqual(plain([...orders]), [
    ["tabContextMenu", ["#context_pinTab", "#context_reloadTab"]],
  ]);
  assert.equal(
    Z.serializeOrders(
      new Map([
        ["zenWorkspaceMoreActions", ["#b", "#a"]],
        ["tabContextMenu", ["#c"]],
      ]),
    ),
    '{"tabContextMenu":["#c"],"zenWorkspaceMoreActions":["#b","#a"]}',
  );
  assert.deepEqual(plain([...Z.parseOrders("not json")]), []);
});

test("custom order rearranges saved slots without moving new items", () => {
  const rows = [{ key: "#a" }, { key: "#new" }, { key: "#b" }, { key: "#c" }];
  assert.deepEqual(
    plain(Z.orderByKeys(rows, ["#c", "#a", "#b"])).map(({ key }) => key),
    ["#c", "#new", "#a", "#b"],
  );
});

test("the old Hide options are turned into hidden items", () => {
  const on = new Set(["uc.hidecontext.reloadtab", "uc.hidecontext.pin"]);
  assert.deepEqual(plain(Z.legacyHiddenKeys((pref) => on.has(pref))), [
    "#context_reloadTab",
    "#toolbar-context-reloadSelectedTab",
    "#context_pinTab",
    "#context_zen-add-essential",
  ]);
});

test("the old Hide options are gone from chrome.css", () => {
  for (const pref of Object.keys(Z.LEGACY_PREFS)) {
    assert.ok(!css.includes(`"${pref}"`), `${pref} is still in chrome.css`);
  }
});

test("DEFAULT_ON keeps the intended style defaults", () => {
  assert.deepEqual(plain(Z.DEFAULT_ON), [
    "uc.calmerzen.fixcontext.ergonomicsfortabs",
    "uc.calmerzen.hidecontext.copylink",
  ]);
});

test("the settings page shows every style option", async () => {
  const settings = await read("context-menu/settings.js");
  const shown = new Set(
    [...settings.matchAll(/pref: "([^"]+)"/g)].map((match) => match[1]),
  );
  for (const pref of extractPrefs(css)) {
    assert.ok(shown.has(pref), pref);
  }
  assert.ok(shown.has(Z.PREF_ICON_PACK));
  assert.ok(shown.has("widget.macos.native-context-menus"));
});

test("the preference migration covers every mod setting", async () => {
  const settings = await read("context-menu/settings.js");
  const shown = [...settings.matchAll(/pref: "(uc\.calmerzen\.[^"]+)"/g)].map(
    (match) => match[1],
  );
  const migrated = new Set(Object.values(Z.RENAMED_PREFS));
  for (const pref of [...shown, Z.PREF_HIDDEN, Z.PREF_FOLDED, Z.PREF_ORDER]) {
    assert.ok(migrated.has(pref), `${pref} has no migration`);
  }
});

test("menus and sections are listed once", () => {
  const menus = Z.MENUS.map((menu) => menu.id);
  assert.equal(new Set(menus).size, menus.length);
  const ids = Z.MENUS.flatMap((menu) =>
    (menu.sections ?? []).flatMap((section) => section.ids),
  );
  assert.equal(new Set(ids).size, ids.length, "an id is in two sections");
  for (const key of [...Z.SUGGESTED, ...Object.values(Z.LEGACY_PREFS).flat()]) {
    assert.match(key, /^#[\w:-]+$/);
  }
});

test("the browser menu is hide-only and never exposes the account label", () => {
  const menu = Z.MENUS.find(({ id }) => id === "appMenu-popup");
  assert.equal(menu?.viewId, "appMenu-mainView");
  assert.equal(menu?.noReorder, true);
  assert.equal(menu?.noFold, true);
  assert.equal(
    Z.itemKey({ tag: "toolbaritem", id: "appMenu-fxa-status2" }, menu.id),
    "#appMenu-fxa-status2",
  );
  assert.equal(Z.LABELS["#appMenu-fxa-status2"], "Account");
});

test("the standalone settings preview uses an anonymized browser account row", async () => {
  const sample = await read("context-menu/sample.js");
  const data = vm.runInNewContext(`${sample}\nZenContextMenuSample;`, {});
  const menu = data.menus.find(({ id }) => id === "appMenu-popup");
  const account = menu.groups
    .flatMap(({ rows }) => rows)
    .find(({ key }) => key === "#appMenu-fxa-status2");
  assert.equal(account.label, "Account");
});

test("withoutSelection keeps the selected text out of saved labels", () => {
  const selection = "  Selectable paragraph text. ";
  assert.equal(
    Z.withoutSelection("Search Google for “Selectable par…”", selection),
    "Search Google for “…”",
  );
  assert.equal(
    Z.withoutSelection(
      "Search “Selectable paragraph…” in Second Sidebar",
      selection,
    ),
    "Search “…” in Second Sidebar",
  );
  assert.equal(
    Z.withoutSelection('Look up "hunter2pass" now', "hunter2pass"),
    'Look up "…" now',
  );
  assert.equal(Z.withoutSelection("Copy", selection), "Copy");
  // Too short to tell apart from ordinary words.
  assert.equal(Z.withoutSelection("Ship it", "hi"), "Ship it");
});

test("keys made from a label that quotes the selection aren't saved", () => {
  const selection = "hunter2pass";
  assert.ok(
    Z.keyQuotesSelection("ext:read-later|Save “hunter2pass”", selection),
  );
  assert.ok(
    Z.keyQuotesSelection("tabContextMenu|label:Look up hunter2pass", selection),
  );
  assert.ok(!Z.keyQuotesSelection("ext:read-later|Open list", selection));
  assert.ok(!Z.keyQuotesSelection("ext:hunter2pass-ext", selection));
  assert.ok(!Z.keyQuotesSelection("#context_hunter2pass", selection));
  assert.ok(
    !Z.keyQuotesSelection("tabContextMenu|l10n:hunter2pass", selection),
  );
});

test("a backup restores the hidden items and style options it saved", () => {
  const text = Z.makeBackup(
    new Set(["#context_reloadTab", "#context-selectall"]),
    {
      "uc.calmerzen.hidecontext.separators": true,
      "uc.calmerzen.fixcontext.ergonomicsfortabs": false,
    },
    new Date("2026-10-17T12:00:00Z"),
  );
  const data = JSON.parse(text);
  assert.equal(data.format, "calmer-context-menu-backup");
  assert.equal(data.version, 2);
  assert.equal(data.exportedAt, "2026-10-17T12:00:00.000Z");
  assert.deepEqual(data.hidden, ["#context-selectall", "#context_reloadTab"]);

  const backup = Z.parseBackup(text, [
    "uc.calmerzen.hidecontext.separators",
    "uc.calmerzen.fixcontext.ergonomicsfortabs",
  ]);
  assert.deepEqual([...backup.hidden].sort(), data.hidden);
  assert.deepEqual(Object.fromEntries(backup.options), {
    "uc.calmerzen.hidecontext.separators": true,
    "uc.calmerzen.fixcontext.ergonomicsfortabs": false,
  });
});

test("old backups convert options, preserving choices and preferring new names", () => {
  const backup = Z.parseBackup(
    JSON.stringify({
      format: "calmer-context-menu-backup",
      version: 1,
      hidden: ["#context_reloadTab"],
      folded: ["#context-savepage"],
      order: { tabContextMenu: ["#context_pinTab", "#context_reloadTab"] },
      options: {
        "uc.fixcontext.ergonomicsfortabs": false,
        "uc.hidecontext.icons": true,
        "uc.fixcontext.iconpack": "fluent",
        "uc.fixcontext.centerbookmarks": true,
        "uc.calmerzen.fixcontext.centerbookmarks": false,
        "uc.fixcontext.unknown": true,
      },
    }),
    [
      "uc.calmerzen.fixcontext.ergonomicsfortabs",
      "uc.calmerzen.hidecontext.icons",
      "uc.calmerzen.fixcontext.centerbookmarks",
    ],
    { "uc.calmerzen.fixcontext.iconpack": ["zen", "fluent", "zenui"] },
  );
  assert.deepEqual([...backup.hidden], ["#context_reloadTab"]);
  assert.deepEqual([...backup.folded], ["#context-savepage"]);
  assert.deepEqual(plain([...backup.orders]), [
    ["tabContextMenu", ["#context_pinTab", "#context_reloadTab"]],
  ]);
  assert.deepEqual(Object.fromEntries(backup.options), {
    "uc.calmerzen.fixcontext.ergonomicsfortabs": false,
    "uc.calmerzen.hidecontext.icons": true,
    "uc.calmerzen.fixcontext.centerbookmarks": false,
    "uc.calmerzen.fixcontext.iconpack": "fluent",
  });
});

test("a backup only sets what it's expected to", () => {
  const text = JSON.stringify({
    format: "calmer-context-menu-backup",
    version: 1,
    hidden: ["#context_unpinTab", 42, "", null, "x".repeat(1001), "#a"],
    options: {
      "uc.calmerzen.hidecontext.separators": "yes",
      "uc.calmerzen.hidecontext.icons": true,
      "browser.startup.homepage": true,
      "widget.macos.native-context-menus": false,
    },
  });
  const backup = Z.parseBackup(text, [
    "uc.calmerzen.hidecontext.separators",
    "uc.calmerzen.hidecontext.icons",
  ]);
  // Aliases become the item whose switch they follow.
  assert.deepEqual([...backup.hidden].sort(), ["#a", "#context_pinTab"]);
  assert.deepEqual(Object.fromEntries(backup.options), {
    "uc.calmerzen.hidecontext.icons": true,
  });
  // No options at all is fine.
  const noOptions = Z.parseBackup(
    JSON.stringify({
      format: "calmer-context-menu-backup",
      version: 1,
      hidden: [],
    }),
    ["uc.calmerzen.hidecontext.icons"],
  );
  assert.equal(noOptions.options.size, 0);
});

test("anything but a backup this version can read is refused", () => {
  const backup = (fields) =>
    JSON.stringify({
      format: "calmer-context-menu-backup",
      version: 1,
      hidden: [],
      ...fields,
    });
  const refused = [
    ["not json", /isn't JSON/],
    ["[]", /isn't a Calmer Zen backup/],
    ["null", /isn't a Calmer Zen backup/],
    [backup({ format: "something-else" }), /isn't a Calmer Zen/],
    [backup({ version: undefined }), /no version/],
    [backup({ version: "1" }), /no version/],
    [backup({ version: 3 }), /newer version/],
    [backup({ hidden: "#context_pinTab" }), /damaged/],
    [backup({ hidden: new Array(10001).fill("#a") }), /damaged/],
    [" ".repeat(Z.BACKUP_MAX_LENGTH + 1), /too big/],
  ];
  for (const [text, message] of refused) {
    assert.throws(() => Z.parseBackup(text, []), message, text.slice(0, 60));
  }
});

test("a backup keeps the folded items and the icon style", () => {
  const text = Z.makeBackup(
    ["#context_reloadTab"],
    {
      "uc.calmerzen.fixcontext.iconpack": "fluent",
      "uc.calmerzen.hidecontext.icons": true,
    },
    new Date("2026-10-17T12:00:00Z"),
    ["#context-savepage", "#context_unpinTab"],
  );
  assert.deepEqual(JSON.parse(text).folded, [
    "#context-savepage",
    "#context_unpinTab",
  ]);
  const choices = {
    "uc.calmerzen.fixcontext.iconpack": ["zen", "fluent", "zenui"],
  };
  const backup = Z.parseBackup(
    text,
    ["uc.calmerzen.hidecontext.icons"],
    choices,
  );
  // Aliases become the item whose switch they follow.
  assert.deepEqual([...backup.folded].sort(), [
    "#context-savepage",
    "#context_pinTab",
  ]);
  assert.deepEqual(Object.fromEntries(backup.options), {
    "uc.calmerzen.fixcontext.iconpack": "fluent",
    "uc.calmerzen.hidecontext.icons": true,
  });

  // Only a value from the list, and backups from before folding fold nothing.
  const old = Z.parseBackup(
    JSON.stringify({
      format: "calmer-context-menu-backup",
      version: 1,
      hidden: [],
      options: { "uc.calmerzen.fixcontext.iconpack": "../../evil" },
    }),
    [],
    choices,
  );
  assert.equal(old.folded.size, 0);
  assert.equal(old.options.size, 0);
  assert.throws(
    () =>
      Z.parseBackup(
        JSON.stringify({
          format: "calmer-context-menu-backup",
          version: 1,
          hidden: [],
          folded: "#context_pinTab",
        }),
        [],
      ),
    /folded items is damaged/,
  );
});

test("a backup keeps custom menu order", () => {
  const text = Z.makeBackup(
    [],
    {},
    new Date("2026-10-17T12:00:00Z"),
    [],
    new Map([["tabContextMenu", ["#context_reloadTab", "#context_pinTab"]]]),
  );
  assert.deepEqual(JSON.parse(text).order, {
    tabContextMenu: ["#context_reloadTab", "#context_pinTab"],
  });
  const backup = Z.parseBackup(text, []);
  assert.deepEqual(plain([...backup.orders]), [
    ["tabContextMenu", ["#context_reloadTab", "#context_pinTab"]],
  ]);

  const old = Z.parseBackup(
    JSON.stringify({
      format: "calmer-context-menu-backup",
      version: 1,
      hidden: [],
    }),
    [],
  );
  assert.equal(old.orders.size, 0);
  assert.throws(
    () =>
      Z.parseBackup(
        JSON.stringify({
          format: "calmer-context-menu-backup",
          version: 1,
          hidden: [],
          order: { tabContextMenu: "#context_pinTab" },
        }),
        [],
      ),
    /menu order is damaged/,
  );
});

test("alternative options: the first of a group that's on wins", () => {
  const on =
    (...prefs) =>
    (pref) =>
      prefs.includes(pref);
  assert.deepEqual(plain(Z.conflictingOptions(on())), []);
  assert.deepEqual(
    plain(
      Z.conflictingOptions(
        on(
          "uc.calmerzen.fixcontext.restoreicons",
          "uc.calmerzen.hidecontext.icons",
          "uc.calmerzen.fixcontext.faintseparators",
        ),
      ),
    ),
    ["uc.calmerzen.fixcontext.restoreicons"],
  );
  assert.deepEqual(
    plain(
      Z.conflictingOptions(
        on(
          "uc.calmerzen.fixcontext.settingsintab",
          "uc.calmerzen.fixcontext.zensettingsintab",
        ),
      ),
    ),
    ["uc.calmerzen.fixcontext.zensettingsintab"],
  );
  for (const group of Z.EXCLUSIVE_OPTIONS) {
    for (const pref of group) {
      // One that's on by default would switch the others off on its own.
      assert.ok(!Z.DEFAULT_ON.includes(pref), pref);
    }
  }
});

test("the settings page shows each group of alternatives as one choice", async () => {
  const settings = await read("context-menu/settings.js");
  for (const group of Z.EXCLUSIVE_OPTIONS) {
    const at = group.map((pref) => settings.indexOf(`pref: "${pref}"`));
    assert.ok(Math.min(...at) >= 0, group.join(", "));
    const between = settings.slice(Math.min(...at), Math.max(...at));
    assert.doesNotMatch(between, /\btitle:/, `${group.join(", ")} are apart`);
  }
});
