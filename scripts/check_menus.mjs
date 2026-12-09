// Opens Zen's context menus with chrome.css loaded and checks what they show,
// for every option. Run by .github/workflows/menus.yml; locally (Linux, with
// an X server or under xvfb-run):
//
//   xvfb-run -a node scripts/check_menus.mjs [--zen=<zen binary>] [--version=<release>] [--port=<n>] [--only=<option,...>]
//
// Without --zen it downloads the latest Zen release (or --version) for Linux
// into .cache/. Checks:
//   - No menu has a separator at its top or bottom, or two next to each other,
//     with no option on, with the defaults, and with each option on (alone and
//     on top of the defaults).
//   - Each "hide" option hides something, and only items its own block of
//     chrome.css points at. An option that hides nothing while its items are
//     showing has stopped working.
//   - With the defaults, the tab menu keeps Duplicate Tab and Move Tab (which
//     lists the other spaces), and a link shows either "Copy Link" or
//     "Copy Clean Link", depending on whether there's anything to clean.
//   - With restored icons, labels line up and the items the option gives an
//     icon show it.
//   - context-menu.uc.js loads without errors, turns an old "Hide ..." option
//     into hidden items, hides the items it's given (from every menu, with
//     and without the defaults) and nothing else, leaves no separator out of
//     place, and shows everything again once the list is cleared.
//   - The main browser menu can hide an item by its stable id without hiding
//     neighboring items, and is not recorded with potentially personal labels.

import { spawn } from "node:child_process";
import {
  appendFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import vm from "node:vm";

import {
  extractOptionBlocks,
  extractSelectorTargets,
  lintSeparators,
} from "./css_targets.mjs";
import { Marionette } from "./marionette.mjs";
import {
  SCENARIOS,
  setUpWindow,
  TEST_IMAGE,
  TEST_PAGE,
} from "./menu_scenarios.mjs";
import { downloadZen, latestZenRelease } from "./zen_release.mjs";

const ROOT = new URL("..", import.meta.url);
const EMPTY_ICON = "data:image/svg+xml";

// Items the item list hides in its runs: whole groups (Zen's Change
// Label/Icon, the closing options, the page's Save Page As/Select All) and
// first or last items, so separators have to be tidied up.
const HIDDEN_ITEMS = [
  "#context_reloadTab",
  "#context_zen-edit-tab-title",
  "#context_zen-edit-tab-icon",
  "#context_closeTab",
  "#context_closeDuplicateTabs",
  "#context_closeTabOptions",
  "#context_undoCloseTab",
  "#context_moveToEnd",
  "#context-navigation",
  "#context-savepage",
  "#context-selectall",
  "#context-copylink",
  "#context-stripOnShareLink",
  "#context-searchselect",
  "#context-viewpartialsource-selection",
  "#context-sendimage",
  "#spell-check-enabled",
  "#frame",
];

const BROWSER_PREFS = {
  "toolkit.legacyUserProfileCustomizations.stylesheets": true,
  "browser.shell.checkDefaultBrowser": false,
  "browser.startup.homepage_override.mstone": "ignore",
  "browser.startup.page": 0,
  "browser.tabs.warnOnClose": false,
  "datareporting.policy.dataSubmissionEnabled": false,
  "app.update.disabledForTesting": true,
  "zen.welcome-screen.seen": true,
  "ui.popup.disable_autohide": true,
};

function parseArgs() {
  const args = {};
  for (const arg of process.argv.slice(2)) {
    const [key, value] = arg.replace(/^--/, "").split("=");
    args[key] = value ?? true;
  }
  return args;
}

/**
 * @param {Array<{ separator: boolean, id: string, label: string }>} entries
 * @returns {Set<string>} the items (not separators) a menu shows
 */
const itemsOf = (entries) =>
  new Set(
    (entries ?? []).filter((e) => !e.separator).map((e) => e.id || e.label),
  );

/**
 * @param {Marionette} marionette
 * @param {Array<string>} options every option's preference
 * @param {Object<string, boolean>} values the ones to turn on
 */
async function setOptions(marionette, options, values) {
  await marionette.run(
    `const [options, values] = arguments;
     for (const pref of options) Services.prefs.setBoolPref(pref, !!values[pref]);`,
    [options, values],
  );
}

/**
 * Loads context-menu.uc.js into the browser window from a chrome:// package,
 * as Sine does, with an old option turned on to migrate.
 *
 * @param {Marionette} marionette
 * @returns {Promise<{ loaded: boolean, migrated: boolean, errors: Array<string> }>}
 */
async function loadScript(marionette) {
  return marionette.run(
    `const [root] = arguments;
     const errors = [];
     Services.console.registerListener({
       observe(message) {
         if (message instanceof Ci.nsIScriptError && !(message.flags & Ci.nsIScriptError.warningFlag) &&
             /zen-context-menu-check|Calmer Context Menu/.test(message.sourceName + message.errorMessage)) {
           errors.push(message.errorMessage + " (" + message.sourceName + ":" + message.lineNumber + ")");
         }
       },
     });
     window.zenContextMenuErrors = errors;
     const startup = Cc["@mozilla.org/addons/addon-manager-startup;1"]
       .getService(Ci.amIAddonManagerStartup);
     // Kept on the window: the package goes away when this is collected.
     window.zenContextMenuChrome = startup.registerChrome(
       Services.io.newURI(root + "theme.json"),
       [["content", "zen-context-menu-check", "./"]],
     );
     Services.prefs.setStringPref("uc.calmerzen.hidecontext.items", "[]");
     Services.prefs.setBoolPref("uc.hidecontext.reloadtab", true);
     Services.scriptloader.loadSubScriptWithOptions(
       "chrome://zen-context-menu-check/content/context-menu.uc.js",
       { target: window, ignoreCache: true },
     );
     const migrated =
       !Services.prefs.prefHasUserValue("uc.hidecontext.reloadtab") &&
       JSON.parse(Services.prefs.getStringPref("uc.calmerzen.hidecontext.items"))
         .includes("#context_reloadTab");
     return { loaded: !!window.ZenContextMenu, migrated, errors };`,
    [ROOT.href],
  );
}

/**
 * @param {Marionette} marionette
 * @param {string} pageUrl
 * @returns {Promise<Map<string, Array<object>>>} entries of every scenario
 */
async function openMenus(marionette, pageUrl) {
  const menus = new Map();
  for (const [name, scenario] of Object.entries(SCENARIOS)) {
    menus.set(name, await scenario(marionette, pageUrl));
  }
  return menus;
}

async function openAppMenu(marionette) {
  return marionette.run(
    `const done = arguments[arguments.length - 1];
     let finished = false;
     const doneOnce = value => {
       if (!finished) {
         finished = true;
         done(value);
       }
     };
     const popup = document.getElementById("appMenu-popup");
     const describe = () => {
       const body = document.querySelector("#appMenu-mainView > .panel-subview-body");
       if (!body) throw new Error("the browser menu's main view is missing");
       return [...body.children]
       .filter(el => !el.hidden && getComputedStyle(el).display != "none")
       .map(el => ({
         id: el.id,
         label: el.getAttribute("label") || el.label || "",
         separator: el.localName == "toolbarseparator",
       }));
     };
     const finish = () => {
       setTimeout(() => {
         try {
           const entries = describe();
           popup.hidePopup();
           setTimeout(() => doneOnce(entries), 100);
         } catch (error) {
           doneOnce({ error: String(error) });
         }
       }, 300);
     };
     if (!popup) {
       doneOnce({ error: "the browser menu is missing" });
       return;
     }
     if (popup.state == "open") {
       finish();
     } else {
       popup.addEventListener("popupshown", finish, { once: true });
       try {
         PanelUI.show();
       } catch (error) {
         doneOnce({ error: String(error) });
       }
       setTimeout(() => doneOnce({ error: "the browser menu didn't open" }), 7000);
     }`,
    [],
    { async: true, timeoutMs: 10000 },
  );
}

async function main() {
  const args = parseArgs();
  const css = await readFile(new URL("chrome.css", ROOT), "utf8");
  const shared = vm.runInNewContext(
    `${await readFile(new URL("context-menu/menus.js", ROOT), "utf8")}; ZenContextMenuShared`,
    {},
  );
  const blocks = extractOptionBlocks(css);
  // preferences.json is deliberately empty so Sine shows its gear without a
  // second options UI. Discover the boolean style options from chrome.css;
  // the icon style string is covered by the icon-pack unit tests.
  const options = [...blocks.keys()].filter((property) =>
    property.startsWith("uc."),
  );
  const defaults = Object.fromEntries(
    Array.from(shared.DEFAULT_ON, (property) => [property, true]),
  );
  const only = args.only ? new Set(args.only.split(",")) : null;
  // Options that change how menus look rather than hiding items.
  const appearanceOptions = new Set([
    "uc.calmerzen.hidecontext.icons",
    "uc.calmerzen.hidecontext.separators",
  ]);
  const hideOptions = options.filter(
    (option) =>
      option.startsWith("uc.calmerzen.hidecontext.") &&
      (!only || only.has(option)),
  );

  let binary = args.zen;
  if (!binary) {
    const version = args.version ?? latestZenRelease();
    console.log(`Downloading Zen ${version}...`);
    binary = await downloadZen(version, new URL(".cache", ROOT).pathname);
  }

  const profile = await mkdtemp(join(tmpdir(), "zen-context-menu-"));
  const port = Number(args.port ?? 2828);
  await mkdir(join(profile, "chrome"));
  // Loaded as a user style sheet, like Zen and Sine load mods.
  await writeFile(join(profile, "chrome", "userChrome.css"), css);
  const prefs = { ...BROWSER_PREFS, "marionette.port": port };
  await writeFile(
    join(profile, "user.js"),
    Object.entries(prefs)
      .map(
        ([key, value]) =>
          `user_pref(${JSON.stringify(key)}, ${JSON.stringify(value)});`,
      )
      .join("\n"),
  );
  const pagePath = join(profile, "test-page.html");
  await writeFile(pagePath, TEST_PAGE);
  await writeFile(join(profile, "test-image.png"), TEST_IMAGE);
  const pageUrl = pathToFileURL(pagePath).href;

  const browser = spawn(
    binary,
    [
      "--marionette",
      "-remote-allow-system-access",
      "--no-remote",
      "--profile",
      profile,
      "about:blank",
    ],
    {
      env: {
        ...process.env,
        MOZ_CRASHREPORTER_DISABLE: "1",
        MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: "1",
      },
      stdio: "ignore",
    },
  );
  const failures = [];
  const notes = [];
  const fail = (run, menu, problem) =>
    failures.push(`[${run}] ${menu}: ${problem}`);
  let marionette;
  try {
    marionette = await Marionette.connect(port);
    await marionette.start();
    const version = await marionette.run("return Services.appinfo.version;");
    console.log(`Checking menus in Zen ${version}`);
    await setUpWindow(marionette, pageUrl);

    const results = new Map();
    const check = async (run, values) => {
      await setOptions(marionette, options, values);
      const menus = await openMenus(marionette, pageUrl);
      for (const [menu, entries] of menus) {
        for (const problem of lintSeparators(entries ?? [])) {
          fail(run, menu, problem);
        }
      }
      results.set(run, menus);
      process.stdout.write(".");
      return menus;
    };

    const none = await check("no options", {});
    const withDefaults = await check("defaults", defaults);

    // Defaults: nothing a user needs is gone.
    const tab = itemsOf(withDefaults.get("tab menu"));
    for (const id of ["context_duplicateTab", "context_moveTabOptions"]) {
      if (!tab.has(id)) fail("defaults", "tab menu", `#${id} is hidden`);
    }
    if (!itemsOf(withDefaults.get("Move Tab submenu")).has("Second space")) {
      fail("defaults", "Move Tab submenu", "doesn't list the other space");
    }
    const tracked = itemsOf(withDefaults.get("link with tracking parameters"));
    if (
      !tracked.has("context-stripOnShareLink") ||
      tracked.has("context-copylink")
    ) {
      fail(
        "defaults",
        "link with tracking parameters",
        "should only show Copy Clean Link",
      );
    }
    const plain = itemsOf(withDefaults.get("plain link"));
    if (
      !plain.has("context-copylink") ||
      plain.has("context-stripOnShareLink")
    ) {
      fail("defaults", "plain link", "should only show Copy Link");
    }

    // Each option, alone and with the defaults.
    for (const option of hideOptions) {
      const targets = extractSelectorTargets(blocks.get(option) ?? "").ids;
      // "Hide unavailable options" hides whatever Zen shows greyed out.
      const hidesDisabled = option === "uc.calmerzen.hidecontext.disabled";
      const alone = await check(option, { [option]: true });
      // Appearance options (icons, separators) don't hide items.
      if (!appearanceOptions.has(option)) {
        let hidSomething = false;
        let hasTargets = false;
        for (const [menu, entries] of alone) {
          // A submenu the option made unreachable (Move Tab) is covered by its
          // parent menu.
          if (!entries) continue;
          const before = itemsOf(none.get(menu));
          const after = itemsOf(entries);
          const disabled = itemsOf(
            (none.get(menu) ?? []).filter((e) => e.disabled),
          );
          const targeted = (item) =>
            targets.has(item) || (hidesDisabled && disabled.has(item));
          for (const item of before) {
            if (targeted(item)) hasTargets = true;
            if (after.has(item)) continue;
            hidSomething = true;
            if (!targeted(item)) fail(option, menu, `also hides ${item}`);
          }
          for (const item of after) {
            if (!before.has(item)) fail(option, menu, `makes ${item} appear`);
          }
        }
        if (!hidSomething && hasTargets) {
          fail(
            option,
            "all menus",
            "hides nothing, though its items are showing",
          );
        } else if (!hidSomething) {
          notes.push(
            `${option}: none of its items show up in the tested menus`,
          );
        }
      }
      if (!defaults[option]) {
        await check(`${option} + defaults`, { ...defaults, [option]: true });
      }
    }

    // Restored icons.
    if (!only) {
      const iconTargets = extractSelectorTargets(
        blocks.get("uc.calmerzen.fixcontext.restoreicons") ?? "",
      ).ids;
      const run = "restore icons";
      for (const [menu, entries] of await check(run, {
        ...defaults,
        "uc.calmerzen.fixcontext.restoreicons": true,
      })) {
        const items = (entries ?? []).filter(
          (e) => !e.separator && e.textX !== null,
        );
        const columns = new Set(items.map((e) => e.textX));
        if (columns.size > 1) {
          fail(
            run,
            menu,
            `labels don't line up (x = ${[...columns].join(", ")})`,
          );
        }
        for (const entry of items) {
          if (
            iconTargets.has(entry.id) &&
            (!entry.icon || entry.icon.includes(EMPTY_ICON))
          ) {
            fail(run, menu, `#${entry.id} shows no icon`);
          }
        }
      }
    }

    // The item list (context-menu.uc.js).
    console.log("\nChecking the browser menu item list...");
    const script = await loadScript(marionette);
    if (!script.loaded) {
      fail("item list", "browser window", "context-menu.uc.js didn't load");
    } else {
      if (!script.migrated) {
        fail(
          "item list",
          "options",
          "the old Reload Tab option wasn't migrated",
        );
      }
      const browserMenuCatalog = await marionette.run(
        `const done = arguments[arguments.length - 1];
         window.ZenContextMenu.catalog().then(({ menus }) => {
           const menu = menus.find(item => item.id == "appMenu-popup");
           if (!menu) {
             done({ error: "the Browser menu isn't listed" });
             return;
           }
           const rows = menu.groups.flatMap(group => group.rows);
           done({
             keys: rows.map(row => row.key),
             account: rows.find(row => row.key == "#appMenu-fxa-status2")?.label,
             noReorder: menu.noReorder,
             noFold: menu.noFold,
           });
         }).catch(error => done({ error: String(error) }));`,
        [],
        { async: true },
      );
      if (browserMenuCatalog?.error) {
        fail("browser menu", "settings catalog", browserMenuCatalog.error);
      } else {
        const keys = new Set(browserMenuCatalog?.keys ?? []);
        for (const id of ["history-button", "settings-button"]) {
          if (!keys.has(`#appMenu-${id}`)) {
            fail(
              "browser menu",
              "settings catalog",
              `#appMenu-${id} is missing`,
            );
          }
        }
        if (browserMenuCatalog?.account !== "Account") {
          fail(
            "browser menu",
            "settings catalog",
            "account label isn't anonymized",
          );
        }
        if (!browserMenuCatalog?.noReorder || !browserMenuCatalog?.noFold) {
          fail(
            "browser menu",
            "settings catalog",
            "native-order constraints are missing",
          );
        }
      }
      // One switch also hides the item's other states ("Reload Tabs").
      const { ALIASES } = vm.runInNewContext(
        `${await readFile(new URL("context-menu/menus.js", ROOT), "utf8")}
         ZenContextMenuShared;`,
        {},
      );
      const hiddenIds = new Set(
        [
          ...HIDDEN_ITEMS,
          ...Object.keys(ALIASES).filter((alias) =>
            HIDDEN_ITEMS.includes(ALIASES[alias]),
          ),
        ].map((key) => key.slice(1)),
      );
      const setHidden = (keys) =>
        marionette.run(
          `Services.prefs.setStringPref("uc.calmerzen.hidecontext.items", JSON.stringify(arguments[0]));`,
          [keys],
        );
      console.log("Checking browser menu hide/restore and saved data...");
      await openMenus(marionette, pageUrl);
      await new Promise((resolve) => setTimeout(resolve, 2200));
      const readBrowserMenu = async () => {
        const entries = await openAppMenu(marionette);
        if (!Array.isArray(entries)) {
          fail(
            "browser menu",
            "main menu",
            entries?.error ?? "couldn't read the menu",
          );
          return [];
        }
        return entries;
      };
      const browserMenu = itemsOf(await readBrowserMenu());
      for (const id of ["appMenu-history-button", "appMenu-settings-button"]) {
        if (!browserMenu.has(id)) {
          fail("browser menu", "main menu", `#${id} is missing`);
        }
      }
      await setHidden(["#appMenu-history-button"]);
      const browserMenuHidden = itemsOf(await readBrowserMenu());
      if (browserMenuHidden.has("appMenu-history-button")) {
        fail("browser menu", "main menu", "#appMenu-history-button is showing");
      }
      if (!browserMenuHidden.has("appMenu-settings-button")) {
        fail(
          "browser menu",
          "main menu",
          "also hides #appMenu-settings-button",
        );
      }
      await setHidden([]);
      if (
        !(await readBrowserMenu()).some(
          (entry) => entry.id === "appMenu-history-button",
        )
      ) {
        fail("browser menu", "main menu", "the hidden item wasn't restored");
      }
      const recordedAppMenu = await marionette.run(
        `const done = arguments[arguments.length - 1];
         (async () => {
           const text = await IOUtils.readUTF8(
             PathUtils.join(PathUtils.profileDir, "zen-context-menu.json"));
           const data = JSON.parse(text);
           done(Object.values(data.items).some(item => item.menu == "appMenu-popup") ||
             Object.keys(data.snapshots).some(key => key == "appMenu-popup" ||
               key.startsWith("appMenu-popup/")));
         })().catch(error => done({ error: String(error) }));`,
        [],
        { async: true },
      );
      if (typeof recordedAppMenu !== "boolean") {
        fail(
          "browser menu",
          "saved data",
          `couldn't inspect saved data: ${recordedAppMenu?.error}`,
        );
      } else if (recordedAppMenu) {
        fail("browser menu", "saved data", "the browser menu was recorded");
      }
      const compare = (run, baseline, menus, hiding) => {
        for (const [menu, entries] of menus) {
          if (!entries) continue;
          const before = itemsOf(baseline.get(menu));
          const after = itemsOf(entries);
          for (const item of after) {
            if (hiding.has(item)) fail(run, menu, `#${item} is showing`);
            if (!before.has(item)) fail(run, menu, `makes ${item} appear`);
          }
          for (const item of before) {
            if (!after.has(item) && !hiding.has(item)) {
              fail(run, menu, `also hides ${item}`);
            }
          }
        }
      };
      await setHidden(HIDDEN_ITEMS);
      compare("hidden items", none, await check("hidden items", {}), hiddenIds);
      compare(
        "hidden items + defaults",
        withDefaults,
        await check("hidden items + defaults", defaults),
        hiddenIds,
      );
      // Everything comes back: nothing is left hidden from before.
      await setHidden([]);
      compare(
        "item list cleared",
        none,
        await check("item list cleared", {}),
        new Set(),
      );
      const errors = await marionette.run(
        "return window.zenContextMenuErrors;",
      );
      for (const error of errors ?? []) fail("item list", "script", error);
    }
    console.log();
  } finally {
    await marionette?.quit();
    browser.kill();
    if (browser.exitCode === null) {
      await new Promise((resolve) => browser.once("exit", resolve));
    }
    await rm(profile, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 500,
    });
  }

  const summary = [
    `### Zen menus: ${failures.length === 0 ? "all checks passed" : `${failures.length} problem(s)`}`,
    ...failures.map((failure) => `- ${failure}`),
    ...(notes.length
      ? ["", "Not exercised by the test page:", ...notes.map((n) => `- ${n}`)]
      : []),
  ];
  console.log(summary.join("\n"));
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(
      process.env.GITHUB_STEP_SUMMARY,
      summary.join("\n") + "\n",
    );
  }
  process.exitCode = failures.length === 0 ? 0 : 1;
}

await main();
