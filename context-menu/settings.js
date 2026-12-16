"use strict";

/* global ZenContextMenuShared */

/* ---------- connection to Zen ---------- */

const Z = ZenContextMenuShared;

const inZen = typeof Services !== "undefined";
const chromeWin = (() => {
  try {
    return window.browsingContext?.topChromeWindow ?? null;
  } catch {
    return null;
  }
})();
const api = chromeWin?.ZenContextMenu ?? null;

// A system-principal chrome:// page cannot directly navigate a new content
// tab to an https: URL. Let the browser window open these known web links;
// ordinary anchors remain the fallback for the standalone sample page.
for (const link of document.querySelectorAll(".support-link")) {
  link.addEventListener("click", (event) => {
    if (api?.openSupportPage(link.href)) {
      event.preventDefault();
    }
  });
}

// Opened outside Zen (or before Zen was restarted after installing), the page
// shows sample data (sample.js) so it can still be looked at.
const SAMPLE_PREFS = new Map();

const prefs = inZen
  ? {
      getString: (name, fallback) =>
        Services.prefs.getStringPref(name, fallback),
      setString: (name, value) => Services.prefs.setStringPref(name, value),
      getBool: (name, fallback) => Services.prefs.getBoolPref(name, fallback),
      setBool: (name, value) => Services.prefs.setBoolPref(name, value),
      observe(branches, fn) {
        const observer = { observe: (_s, _t, name) => fn(name) };
        for (const branch of branches) {
          Services.prefs.addObserver(branch, observer);
        }
        window.addEventListener("unload", () => {
          for (const branch of branches) {
            Services.prefs.removeObserver(branch, observer);
          }
        });
      },
    }
  : {
      getString: (name, fallback) => SAMPLE_PREFS.get(name) ?? fallback,
      setString: (name, value) => SAMPLE_PREFS.set(name, value),
      getBool: (name, fallback) =>
        SAMPLE_PREFS.has(name) ? SAMPLE_PREFS.get(name) : fallback,
      setBool: (name, value) => SAMPLE_PREFS.set(name, value),
      observe() {},
    };

const isMac = inZen
  ? Services.appinfo.OS === "Darwin"
  : /Mac/.test(navigator.platform);
const hasBrowserPref = (name, type, allowMissing = false) =>
  !inZen ||
  Services.prefs.getPrefType(name) === Services.prefs[type] ||
  (allowMissing &&
    Services.prefs.getPrefType(name) === Services.prefs.PREF_INVALID);

/* ---------- options ---------- */

// The appearance and browser options, each one row on this settings page.
// `section` selects a browser card; omitted options are for context menus.
// - a switch: `pref`;
// - a choice of values for one preference: `pref` and `choices` with ids;
// - a choice between alternatives (Z.EXCLUSIVE_OPTIONS): `choices`, each
//   switching its own `pref` on and the others off (none for "neither").
// `needs` says when an option has an effect; it's dimmed otherwise.
const OPTIONS = [
  {
    pref: "uc.calmerzen.fixcontext.ergonomicsfortabs",
    title: "Reorder the tab menu",
    text: "Tab actions first (split view, mute, Essentials, pin...), then moving and organizing, then everything else, then closing.",
  },
  {
    pref: "uc.calmerzen.fixcontext.tabactions",
    title: "Quick actions in the tab menu",
    text: "Reload, Pin, Essentials and Bookmark as a row of buttons at the top of the tab menu. Point at one to see its name.",
  },
  {
    pref: "uc.calmerzen.hidecontext.copylink",
    title: "One Copy Link option",
    text: "Show “Copy Clean Link” when a link has tracking parameters to remove, and “Copy Link” when it doesn't, instead of both.",
  },
  {
    pref: "uc.calmerzen.hidecontext.disabled",
    title: "Hide unavailable options",
    text: "Hide the options Zen shows greyed out, like Paste with nothing copied or Undo with nothing to undo.",
  },
  {
    title: "Icons",
    text: "Zen's: only the ones Zen shows (extensions, containers...). Every option: one next to each, like Zen before 1.12.9b. None: only checkmarks.",
    choices: [
      { id: "zen", name: "Zen's" },
      {
        id: "every",
        name: "Every option",
        pref: "uc.calmerzen.fixcontext.restoreicons",
      },
      { id: "none", name: "None", pref: "uc.calmerzen.hidecontext.icons" },
    ],
  },
  {
    pref: "uc.calmerzen.fixcontext.iconpack",
    title: "Icon style",
    text: "For the icons of every option and the quick actions. Fluent and ZenUI are from Context Menu Icons by Starry-AXQG.",
    choices: Z.ICON_PACKS,
    samples: true,
    needs: () =>
      (isOn("uc.calmerzen.fixcontext.restoreicons") &&
        !isOn("uc.calmerzen.hidecontext.icons")) ||
      isOn("uc.calmerzen.fixcontext.tabactions"),
    inactiveText:
      "Not used yet: set Icons to “Every option”, or turn on the quick actions.",
  },
  {
    pref: "uc.calmerzen.fixcontext.grayscaleicons",
    title: "Gray extension icons",
    text: "Draw the icons of extensions' options in grays, in color again under the pointer.",
    needs: () => !isOn("uc.calmerzen.hidecontext.icons"),
    inactiveText: "Not used while Icons is set to None.",
  },
  {
    title: "Separators",
    text: "The lines between groups of options.",
    choices: [
      { id: "lines", name: "Lines" },
      {
        id: "faint",
        name: "Faint",
        pref: "uc.calmerzen.fixcontext.faintseparators",
      },
      { id: "none", name: "None", pref: "uc.calmerzen.hidecontext.separators" },
    ],
  },
  {
    title: "Menu color",
    text: "Paint menus and other pop-ups with your space's gradient, or tint them with its main color.",
    choices: [
      { id: "theme", name: "Theme's" },
      {
        id: "gradient",
        name: "Space gradient",
        pref: "uc.calmerzen.fixcontext.applyzengradient",
      },
      {
        id: "color",
        name: "Space color",
        pref: "uc.calmerzen.fixcontext.applyzenaccent",
      },
    ],
  },
  {
    section: "browser-appearance-options",
    pref: "uc.calmerzen.fixcontext.hideworkspaceindicator",
    title: "Hide workspace indicator",
    text: "Hide the current workspace indicator from the sidebar.",
  },
  {
    section: "browser-appearance-options",
    pref: "uc.calmerzen.fixcontext.hideunavailablebackforward",
    title: "Hide unavailable Back and Forward",
    text: "Hide each button when there is no page to go back or forward to; both remain visible while customizing the toolbar.",
  },
  {
    section: "browser-appearance-options",
    pref: "uc.calmerzen.fixcontext.centerbookmarks",
    title: "Center bookmarks",
    text: "Center bookmarks and folders in the bookmarks toolbar.",
  },
  {
    section: "browser-appearance-options",
    pref: "uc.calmerzen.fixcontext.hidebookmarkicons",
    title: "Hide bookmark icons",
    text: "Hide bookmark and folder icons in the bookmarks toolbar.",
  },
  {
    section: "browsing-options",
    browserPref: true,
    pref: "zen.tabs.show-newtab-vertical",
    available: () =>
      hasBrowserPref("zen.tabs.show-newtab-vertical", "PREF_BOOL"),
    title: "Show the New Tab button",
    text: "Show the New Tab button in the vertical tab bar.",
  },
  {
    section: "browsing-options",
    browserPref: true,
    pref: "zen.urlbar.behavior",
    available: () => hasBrowserPref("zen.urlbar.behavior", "PREF_STRING"),
    title: "Address bar behavior",
    text: "Choose when the address bar opens as a floating panel.",
    choices: [
      { id: "default", name: "Standard" },
      { id: "float", name: "Floating" },
      { id: "floating-on-type", name: "Floating with keyboard" },
    ],
  },
  {
    section: "browsing-options",
    browserPref: true,
    pref: "zen.view.compact.enable-at-startup",
    available: () =>
      hasBrowserPref("zen.view.compact.enable-at-startup", "PREF_BOOL", true),
    title: "Start in compact mode",
    text: "Start Zen in compact mode. Toggling compact mode can also change this preference.",
  },
  {
    section: "browsing-options",
    browserPref: true,
    pref: "browser.ctrlTab.sortByRecentlyUsed",
    available: () =>
      hasBrowserPref("browser.ctrlTab.sortByRecentlyUsed", "PREF_BOOL"),
    title: "Ctrl+Tab: recently used tabs first",
    text: "Switch through tabs in recently used order instead of tab-bar order.",
  },
  {
    section: "browsing-options",
    browserPref: true,
    pref: "accessibility.typeaheadfind",
    available: () => hasBrowserPref("accessibility.typeaheadfind", "PREF_BOOL"),
    title: "Find as you type",
    text: "Start finding text on a page when you begin typing.",
  },
  {
    section: "browsing-options",
    browserPref: true,
    pref: "browser.menu.showViewImageInfo",
    available: () =>
      hasBrowserPref("browser.menu.showViewImageInfo", "PREF_BOOL"),
    title: "Show View Image Info",
    text: "Offer View Image Info when right-clicking an image. Also show it in the Menus list if you've hidden it there.",
  },
  {
    section: "browsing-options",
    browserPref: true,
    pref: "zen.keyboard.global-shortcuts.enabled",
    available: () =>
      (!inZen || ["Darwin", "WINNT"].includes(Services.appinfo.OS)) &&
      hasBrowserPref("zen.keyboard.global-shortcuts.enabled", "PREF_BOOL"),
    title: "Global keyboard shortcuts",
    text: "Enable Zen's global keyboard shortcuts on Windows and macOS.",
  },
  {
    section: "browser-behavior-options",
    pref: "zen.library.enabled",
    invert: true,
    available: () =>
      !inZen ||
      Services.prefs.getPrefType("zen.library.enabled") ===
        Services.prefs.PREF_BOOL,
    title: "Disable Zen Library",
    text: "Use the previous Library and toolbar controls. Restart Zen to apply this change.",
  },
  {
    section: "browser-behavior-options",
    available: () => !inZen || (chromeWin && "ZenSettings" in chromeWin),
    title: "Browser settings",
    text: "Clicking Settings opens the selected page or window. Firefox Settings uses about:preferences.",
    choices: [
      { id: "window", name: "Zen Settings (Window)" },
      {
        id: "zen",
        name: "Zen Settings (Tab)",
        pref: "uc.calmerzen.fixcontext.zensettingsintab",
      },
      {
        id: "classic",
        name: "Firefox Settings",
        pref: "uc.calmerzen.fixcontext.settingsintab",
      },
    ],
  },
  {
    section: "browser-behavior-options",
    pref: "uc.calmerzen.fixcontext.zenlinkintab",
    available: () => !inZen || (chromeWin && "ZenSettings" in chromeWin),
    title: "Open the Zen Settings link in a tab",
    text: "In Firefox Settings, open its Zen Settings link in a tab instead of a window. This does not change the Settings command above.",
  },
  {
    pref: "widget.macos.native-context-menus",
    invert: true,
    macOnly: true,
    title: "Zen's own menus on macOS",
    text: "macOS draws its own menus, which mods can't restyle. Hiding options works either way; the options above need Zen's menus. Switch this off again before removing the mod.",
  },
];

const isOn = (pref) => prefs.getBool(pref, Z.DEFAULT_ON.includes(pref));

// The alternative that's on: the first of its group (as in chrome.css) if
// several are, the one without a preference if none is.
function alternativeValue(option) {
  const group = Z.EXCLUSIVE_OPTIONS.find((g) =>
    option.choices.some((choice) => g.includes(choice.pref)),
  );
  const on = group.find(isOn);
  return (
    option.choices.find((choice) => choice.pref === on) ??
    option.choices.find((choice) => !choice.pref)
  ).id;
}

const optionValue = (option) => {
  if (option.choices && !option.pref) {
    return alternativeValue(option);
  }
  if (option.choices) {
    const value = prefs.getString(option.pref, option.choices[0].id);
    return option.choices.some(({ id }) => id === value)
      ? value
      : option.browserPref
        ? null
        : option.choices[0].id;
  }
  const fallback = option.invert || Z.DEFAULT_ON.includes(option.pref);
  const value = prefs.getBool(option.pref, fallback);
  return option.invert ? !value : value;
};

function pick(option, id) {
  if (option.pref) {
    if (option.browserPref) {
      setBrowserPref(option, id);
    } else {
      prefs.setString(option.pref, id);
    }
  } else {
    // Off first, so two are never on at once.
    const choices = [...option.choices].sort(
      (a, b) => (a.id === id) - (b.id === id),
    );
    for (const choice of choices) {
      if (choice.pref) {
        prefs.setBool(choice.pref, choice.id === id);
      }
    }
  }
  renderOptions();
  renderPreview();
}

function setBrowserPref(option, value) {
  const status = document.getElementById("browsing-status");
  try {
    if (typeof value === "boolean") {
      prefs.setBool(option.pref, value);
    } else {
      prefs.setString(option.pref, value);
    }
    status.textContent = "";
  } catch (ex) {
    console.error("[Calmer Context Menu]", ex);
    status.textContent = `Couldn't change ${option.title}. Check whether the preference is locked.`;
  }
}

/* ---------- helpers ---------- */

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "class") {
      el.className = value;
    } else if (key.startsWith("on")) {
      el.addEventListener(key.slice(2), value);
    } else if (key === "checked" || key === "disabled") {
      el[key] = !!value;
    } else if (value !== false && value != null) {
      el.setAttribute(key, value === true ? "" : value);
    }
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

function icon(src) {
  if (!src) {
    return null;
  }
  const img = h("img", { alt: "", src });
  // chrome:// icons don't load outside Zen; keep the space so labels line up.
  img.addEventListener("error", () => (img.style.visibility = "hidden"), {
    once: true,
  });
  return img;
}

function tagFor(source) {
  if (!source) {
    return null;
  }
  if (source === "Calmer Context Menu") {
    source = "Calmer Zen";
  }
  const kind =
    source === "Zen"
      ? "zen"
      : Z.MODS.some((mod) => mod.name === source)
        ? "mod"
        : "extension";
  return h("span", { class: `tag ${kind}` }, source);
}

const confirmDialog = document.getElementById("confirm");
function ask(text, okLabel) {
  document.getElementById("confirm-text").textContent = text;
  document.getElementById("confirm-ok").textContent = okLabel;
  confirmDialog.returnValue = "";
  confirmDialog.showModal();
  return new Promise((resolve) => {
    confirmDialog.addEventListener(
      "close",
      () => resolve(confirmDialog.returnValue === "ok"),
      { once: true },
    );
  });
}

async function clearStartupCache() {
  if (
    !(await ask(
      "Zen will restart to clear its startup cache. Save your work before continuing.",
      "Clear cache and restart",
    ))
  ) {
    return;
  }
  try {
    Services.appinfo.invalidateCachesOnRestart();
    Services.startup.quit(
      Ci.nsIAppStartup.eRestart | Ci.nsIAppStartup.eAttemptQuit,
    );
  } catch (ex) {
    console.error("[Calmer Zen] couldn't clear the startup cache", ex);
    document.getElementById("startup-cache-status").textContent =
      "Couldn't clear the startup cache. Try about:support instead.";
  }
}

const clearCacheButton = document.getElementById("clear-startup-cache");
if (inZen) {
  clearCacheButton.disabled = false;
  clearCacheButton.addEventListener("click", clearStartupCache);
}

function ago(time) {
  const days = Math.floor((Date.now() - time) / 86400000);
  return days < 1 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}

/* ---------- state ---------- */

let catalog = { menus: [] };
let hidden = Z.parseHidden(prefs.getString(Z.PREF_HIDDEN, "[]"));
let lastSaved = Z.serializeHidden(hidden);
// Items in "More options" (see foldItems in context-menu.uc.js).
let folded = Z.parseHidden(prefs.getString(Z.PREF_FOLDED, "[]"));
let lastSavedFolded = Z.serializeHidden(folded);
let orders = Z.parseOrders(prefs.getString(Z.PREF_ORDER, "{}"));
let lastSavedOrders = Z.serializeOrders(orders);
let current = decodeURIComponent(location.hash.slice(1)) || "tabContextMenu";
let context = null;
let query = "";
let searchAll = false;
let dragging = null;
// Submenus and "only in some situations" groups that are unfolded.
const unfolded = new Set();

function save() {
  lastSaved = Z.serializeHidden(hidden);
  prefs.setString(Z.PREF_HIDDEN, lastSaved);
  lastSavedFolded = Z.serializeHidden(folded);
  prefs.setString(Z.PREF_FOLDED, lastSavedFolded);
  lastSavedOrders = Z.serializeOrders(orders);
  prefs.setString(Z.PREF_ORDER, lastSavedOrders);
}

const currentMenu = () =>
  catalog.menus.find((menu) => menu.id === current) ?? catalog.menus[0];

function* allRows(menu) {
  for (const group of menu.groups) {
    for (const row of group.rows) {
      yield row;
      yield* row.children;
    }
  }
}

const hiddenCount = (menu) =>
  [...allRows(menu)].filter((row) => hidden.has(row.key)).length;

function orderedRows(menuId, rows) {
  if (catalog.menus.find((menu) => menu.id === menuId)?.noReorder) {
    return [...rows];
  }
  const saved = orders.get(menuId);
  if (!saved?.length) return [...rows];
  return Z.orderByKeys(rows, saved);
}

function setGroupOrder(menu, group, dragged, target, after) {
  if (menu.noReorder) return;
  const rows = orderedRows(menu.id, group.rows);
  const from = rows.findIndex(({ key }) => key === dragged);
  const over = rows.findIndex(({ key }) => key === target);
  if (from < 0 || over < 0 || dragged === target) return;
  const [row] = rows.splice(from, 1);
  let to = rows.findIndex(({ key }) => key === target);
  if (after) to++;
  rows.splice(to, 0, row);

  const groupKeys = new Set(group.rows.map(({ key }) => key));
  const previous = (orders.get(menu.id) ?? []).filter(
    (key) => !groupKeys.has(key),
  );
  orders.set(menu.id, [...previous, ...rows.map(({ key }) => key)]);
  save();
  render();
}

function setHidden(key, hide) {
  if (hide) {
    hidden.add(key);
  } else {
    hidden.delete(key);
  }
  save();
  render({ focusKey: key });
}

function setFolded(key, fold) {
  if (fold) {
    folded.add(key);
  } else {
    folded.delete(key);
  }
  save();
  render();
}

/* ---------- item list ---------- */

const matches = (row) =>
  !query ||
  [row.label, ...row.variants, row.source ?? ""].some((text) =>
    text.toLowerCase().includes(query),
  );

function renderRow(
  row,
  parentOff = false,
  inRareGroup = false,
  inSubmenu = false,
  drag = null,
) {
  const off = hidden.has(row.key);
  const canFold = !inSubmenu && !drag?.menu?.noFold;
  const isFolded = canFold && folded.has(row.key);
  const children = row.children.filter(
    (child) => !query || matches(row) || matches(child),
  );
  const open = children.length > 0 && (unfolded.has(row.key) || !!query);
  const canDrag =
    !!drag &&
    !drag.menu.noReorder &&
    !query &&
    !inRareGroup &&
    !inSubmenu &&
    drag.group.rows.length > 1;
  const dragHandle = h(
    "button",
    {
      type: "button",
      class: "drag-handle",
      draggable: canDrag ? "true" : null,
      "aria-label": `Move “${row.label}”`,
      "aria-disabled": String(!canDrag),
      title: canDrag
        ? "Drag to reorder within this group"
        : query
          ? "Clear the search to reorder items"
          : inRareGroup
            ? "Items shown only in some situations keep Zen's order"
            : "This item can't be reordered here",
      onclick: (event) => event.stopPropagation(),
      ondragstart: (event) => {
        if (!canDrag) {
          event.preventDefault();
          return;
        }
        dragging = { ...drag, key: row.key };
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", row.key);
        event.currentTarget.closest(".row").classList.add("dragging");
      },
      ondragend: () => {
        dragging = null;
        document
          .querySelectorAll(".drag-before, .drag-after, .dragging")
          .forEach((el) =>
            el.classList.remove("drag-before", "drag-after", "dragging"),
          );
      },
    },
    h("span", { "aria-hidden": "true" }, "⠿"),
  );
  const toggle = h("input", {
    type: "checkbox",
    class: "switch",
    checked: !off,
    disabled: parentOff,
    "data-key": row.key,
    "aria-label": `Show “${row.label}”`,
    title: off ? "Hidden. Switch on to show it again." : "Shown",
    onchange: (e) => setHidden(row.key, !e.target.checked),
  });
  const main = h(
    "div",
    {
      class: "row-main",
      "data-key": row.key,
      onclick: (e) => {
        if (!e.target.closest("button, input") && !toggle.disabled) {
          toggle.click();
        }
      },
      onmouseenter: () => highlight(row.key, true),
      onmouseleave: () => highlight(row.key, false),
    },
    dragHandle,
    h("span", { class: "row-icon" }, icon(row.icon)),
    h(
      "span",
      { class: "row-text" },
      h(
        "span",
        { class: "row-label" },
        h("span", {}, row.label),
        tagFor(row.source),
      ),
      row.variants.length
        ? h("span", { class: "row-sub" }, `Also ${row.variants.join(", ")}`)
        : null,
    ),
    row.children.length
      ? h(
          "button",
          {
            type: "button",
            class: `disclose${open ? " open" : ""}`,
            "aria-expanded": String(open),
            title: open
              ? "Hide the submenu's items"
              : "Show the submenu's items",
            onclick: () => {
              if (unfolded.has(row.key)) {
                unfolded.delete(row.key);
              } else {
                unfolded.add(row.key);
              }
              render();
            },
          },
          `${row.children.length} inside`,
          h("span", { class: "chevron" }),
        )
      : h("span"),
    // Only a menu's own items fold into its "More options".
    !canFold
      ? h("span")
      : h(
          "button",
          {
            type: "button",
            class: `fold${isFolded ? " on" : ""}`,
            disabled: off,
            "aria-pressed": String(isFolded),
            title: isFolded
              ? "In “More options” at the end of the menu. Click to put it back."
              : "Move to “More options” at the end of the menu",
            onclick: () => setFolded(row.key, !isFolded),
          },
          isFolded ? "In More options" : "More",
        ),
    toggle,
  );
  return h(
    "li",
    {
      class: `row${off ? " off" : ""}${off && open ? " parent-off" : ""}${
        row.situational && !inRareGroup ? " rare" : ""
      }${isFolded && !off ? " folded" : ""}`,
      ondragover: (event) => {
        if (
          !dragging ||
          dragging.group !== drag?.group ||
          dragging.key === row.key
        ) {
          return;
        }
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        const item = event.currentTarget;
        const after =
          event.clientY >
          item.getBoundingClientRect().top + item.offsetHeight / 2;
        item.classList.toggle("drag-before", !after);
        item.classList.toggle("drag-after", after);
      },
      ondragleave: (event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          event.currentTarget.classList.remove("drag-before", "drag-after");
        }
      },
      ondrop: (event) => {
        if (
          !dragging ||
          dragging.group !== drag?.group ||
          dragging.key === row.key
        ) {
          return;
        }
        event.preventDefault();
        const item = event.currentTarget;
        const after = item.classList.contains("drag-after");
        const { menu, group, key } = dragging;
        dragging = null;
        setGroupOrder(menu, group, key, row.key, after);
      },
      title:
        row.situational && !inRareGroup
          ? "Zen hasn't shown this item yet. It's only in some situations, or not used in Zen."
          : null,
    },
    main,
    open
      ? h(
          "ul",
          { class: "children" },
          children.map((child) =>
            renderRow(child, off || parentOff, inRareGroup, true),
          ),
        )
      : null,
  );
}

function menuGroups(menu, showMenuName) {
  const groups = [];
  let shownRows = 0;
  for (const group of menu.groups) {
    const rows = orderedRows(menu.id, group.rows).filter(
      (row) => matches(row) || row.children.some(matches),
    );
    if (!rows.length) {
      continue;
    }
    shownRows += rows.length;
    const foldKey = `group:${menu.id}:${group.title}`;
    const folded = group.rare && !query && !unfolded.has(foldKey);
    const head = group.rare
      ? h(
          "button",
          {
            type: "button",
            class: `group-head${folded ? "" : " open"}`,
            "aria-expanded": String(!folded),
            onclick: () => {
              if (folded) {
                unfolded.add(foldKey);
              } else {
                unfolded.delete(foldKey);
              }
              render();
            },
          },
          h("h3", {}, `${group.title} (${rows.length})`),
          h("span", { class: "chevron" }),
          group.hint ? h("span", { class: "muted small" }, group.hint) : null,
        )
      : group.title
        ? h(
            "div",
            { class: "group-head" },
            h("h3", {}, group.title),
            group.hint ? h("span", { class: "muted small" }, group.hint) : null,
          )
        : null;
    groups.push(
      h(
        "div",
        { class: "group" },
        head,
        folded
          ? null
          : h(
              "ul",
              { class: "rows" },
              rows.map((row) =>
                renderRow(row, false, !!group.rare, false, { menu, group }),
              ),
            ),
      ),
    );
  }
  if (showMenuName && shownRows) {
    groups.unshift(
      h(
        "button",
        {
          type: "button",
          class: "search-menu-head",
          onclick: () => {
            current = menu.id;
            searchAll = false;
            context = null;
            history.replaceState(null, "", `#${encodeURIComponent(menu.id)}`);
            render();
          },
        },
        h("h3", {}, menu.name),
        h("span", { class: "muted small" }, menu.hint),
      ),
    );
  }
  return { groups, shownRows };
}

function renderGroups(menu) {
  const everywhere = searchAll && !!query;
  const results = (everywhere ? catalog.menus : [menu]).map((candidate) =>
    menuGroups(candidate, everywhere),
  );
  document
    .getElementById("groups")
    .replaceChildren(...results.flatMap(({ groups }) => groups));
  const shownRows = results.reduce((sum, result) => sum + result.shownRows, 0);
  const noMatch = document.getElementById("no-match");
  noMatch.hidden = shownRows > 0;
  noMatch.textContent = query
    ? `Nothing in ${everywhere ? "any menu" : "this menu"} matches “${query}”.`
    : "Zen hasn't shown this menu yet.";
}

function renderTabs() {
  document.getElementById("menu-tabs").replaceChildren(
    ...catalog.menus.map((menu) => {
      const count = hiddenCount(menu);
      return h(
        "button",
        {
          type: "button",
          class: "menu-tab",
          role: "tab",
          "aria-selected": String(menu.id === currentMenu()?.id),
          onclick: () => {
            current = menu.id;
            context = null;
            history.replaceState(null, "", `#${encodeURIComponent(menu.id)}`);
            render();
          },
        },
        menu.name,
        count
          ? h("span", { class: "count", title: `${count} hidden` }, count)
          : null,
      );
    }),
  );
}

/* ---------- preview ---------- */

function listPreviewSource(menu) {
  if (menu.id === "contentAreaContextMenu") {
    return null;
  }
  const entries = [];
  for (const group of menu.groups.filter((g) => !g.rare)) {
    if (entries.length) {
      entries.push({ separator: true });
    }
    for (const row of orderedRows(menu.id, group.rows)) {
      entries.push({
        key: row.key,
        label: row.label,
        icon: row.icon,
        submenu: row.children.length > 0,
      });
    }
  }
  return { context: null, at: null, entries };
}

// What the menu showed the last time it was opened (on this kind of target,
// for the page menu), or a guess from the list. The tab menu uses the live
// catalog's order so its reorder option updates immediately, while keeping
// the snapshot's disabled state and other details.
function previewSource(menu) {
  const snapshots = menu.snapshots ?? [];
  const snapshot =
    snapshots.find((candidate) => candidate.context === context) ??
    snapshots[0];
  if (!snapshot || menu.id !== "tabContextMenu") {
    return snapshot ?? listPreviewSource(menu);
  }
  const listed = listPreviewSource(menu);
  const saved = new Map(
    snapshot.entries
      .filter((entry) => entry.key)
      .map((entry) => [Z.canonicalKey(entry.key), entry]),
  );
  return {
    ...snapshot,
    entries: listed.entries.map((entry) =>
      entry.key ? { ...saved.get(Z.canonicalKey(entry.key)), ...entry } : entry,
    ),
  };
}

function orderedPreviewEntries(menu, source) {
  const rows = new Map(
    [...allRows(menu)].map((row) => [Z.canonicalKey(row.key), row]),
  );
  const result = source.map((entry) => ({
    ...entry,
    key: entry.key && Z.canonicalKey(entry.key),
    extension:
      entry.extension ??
      (entry.key && rows.get(Z.canonicalKey(entry.key))?.extension),
  }));
  for (const group of menu.groups) {
    const keys = new Set(group.rows.map(({ key }) => key));
    const slots = result
      .map((entry, i) => ({ entry, i }))
      .filter(({ entry }) => entry.key && keys.has(entry.key));
    const arranged = orderedRows(
      menu.id,
      slots.map(({ entry }) => entry),
    );
    slots.forEach(({ i }, at) => (result[i] = arranged[at]));
  }
  return result;
}

const TAB_ACTION_KEYS = [
  "#context_reloadTab",
  "#context_pinTab",
  "#context_zen-add-essential",
  "#context_bookmarkTab",
];

const COPY_LINK_PAIRS = [
  ["#context-copylink", "#context-stripOnShareLink"],
  ["#context-copy-link-to-highlight", "#context-copy-clean-link-to-highlight"],
];

function copyLinkEntriesToHide(entries) {
  const hiddenKeys = new Set();
  if (!isOn("uc.calmerzen.hidecontext.copylink")) {
    return hiddenKeys;
  }
  for (const [regularKey, cleanKey] of COPY_LINK_PAIRS) {
    const clean = entries.find((entry) => entry.key === cleanKey);
    if (clean) {
      hiddenKeys.add(clean.disabled ? cleanKey : regularKey);
    }
  }
  return hiddenKeys;
}

function setPreviewAppearance(preview) {
  preview.dataset.separators = isOn("uc.calmerzen.hidecontext.separators")
    ? "none"
    : isOn("uc.calmerzen.fixcontext.faintseparators")
      ? "faint"
      : "lines";
  preview.dataset.color = isOn("uc.calmerzen.fixcontext.applyzenaccent")
    ? "space"
    : isOn("uc.calmerzen.fixcontext.applyzengradient")
      ? "gradient"
      : "theme";
  preview.classList.toggle(
    "gray-extensions",
    isOn("uc.calmerzen.fixcontext.grayscaleicons") &&
      !isOn("uc.calmerzen.hidecontext.icons"),
  );

  if (!chromeWin) {
    return;
  }
  try {
    const rootStyle = chromeWin.getComputedStyle(
      chromeWin.document.documentElement,
    );
    const primary = rootStyle.getPropertyValue("--zen-primary-color").trim();
    const tertiary = rootStyle.getPropertyValue("--zen-colors-tertiary").trim();
    if (primary) {
      preview.style.setProperty("--preview-space-color", primary);
    }
    if (tertiary) {
      preview.style.setProperty("--preview-space-tertiary", tertiary);
    }
    const background = chromeWin.document.getElementById(
      "zen-browser-background",
    );
    const gradient =
      background && chromeWin.getComputedStyle(background).backgroundImage;
    if (gradient && gradient !== "none") {
      preview.style.setProperty("--preview-space-gradient", gradient);
    }
  } catch {
    // The standalone sample and windows without a space use CSS fallbacks.
  }
}

function renderPreview() {
  const menu = currentMenu();
  const preview = document.getElementById("preview");
  const note = document.getElementById("preview-note");
  const contexts = document.getElementById("contexts");
  const count = menu ? hiddenCount(menu) : 0;
  document.getElementById("preview-count").textContent = count
    ? `${count} hidden`
    : "";
  setPreviewAppearance(preview);
  const source = menu && previewSource(menu);
  if (!source) {
    preview.replaceChildren();
    contexts.hidden = true;
    note.textContent = menu
      ? "Right-click a page, a link or an image, then come back here to see the menu."
      : "";
    return;
  }

  // The page menu has one preview for each kind of thing you right-clicked.
  const snapshots = menu.snapshots ?? [];
  const withContext = snapshots.filter((s) => s.context);
  contexts.hidden = withContext.length === 0;
  if (withContext.length) {
    const order = Z.MENUS.find((m) => m.id === menu.id)?.contexts ?? [];
    withContext.sort(
      (a, b) => order.indexOf(a.context) - order.indexOf(b.context),
    );
    contexts.replaceChildren(
      ...withContext.map((snap) =>
        h(
          "button",
          {
            type: "button",
            class: snap === source ? "selected" : "",
            onclick: () => {
              context = snap.context;
              renderPreview();
            },
          },
          snap.context,
        ),
      ),
    );
  }

  let all = orderedPreviewEntries(menu, source.entries);
  const copyLinkHidden = copyLinkEntriesToHide(all);
  all = all.map((entry) => ({
    ...entry,
    visible:
      entry.separator ||
      (!hidden.has(Z.canonicalKey(entry.key)) &&
        !copyLinkHidden.has(entry.key) &&
        !(isOn("uc.calmerzen.hidecontext.disabled") && entry.disabled)),
  }));
  const showIcons = !isOn("uc.calmerzen.hidecontext.icons");
  let actions = [];
  if (
    menu.id === "tabContextMenu" &&
    isOn("uc.calmerzen.fixcontext.tabactions")
  ) {
    actions = TAB_ACTION_KEYS.map((key) =>
      all.find((entry) => entry.key === key && entry.visible),
    ).filter(Boolean);
    if (actions.length >= 2) {
      all = all.filter((entry) => !actions.includes(entry));
    } else {
      actions = [];
    }
  }
  // Folded items go into "More options", at the end.
  const inMore = all.filter(
    (entry) => !entry.separator && entry.visible && folded.has(entry.key),
  );
  const entries = all.filter((entry) => !inMore.includes(entry));
  if (inMore.length) {
    entries.push(
      { separator: true, visible: true },
      {
        key: "#calmer-more-options",
        label: "More options",
        icon: MORE_ICON,
        submenu: true,
        visible: true,
        title: inMore.map((entry) => entry.label).join(", "),
      },
    );
  }
  if (actions.length) {
    entries.unshift(
      { actions, visible: true },
      { separator: true, visible: true },
    );
  }
  const dropped = Z.separatorsToHide(entries);
  preview.replaceChildren(
    ...entries
      .filter((entry, i) => entry.visible && !dropped.has(i))
      .map((entry) =>
        entry.separator
          ? h("div", { class: "p-sep" })
          : entry.actions
            ? h(
                "div",
                { class: "p-actions" },
                entry.actions.map((action) =>
                  h(
                    "span",
                    { title: action.label },
                    icon(action.icon) ?? h("span", { class: "p-blank" }),
                  ),
                ),
              )
            : entry.key === "#context-navigation"
              ? h(
                  "div",
                  {
                    class: "p-item p-nav",
                    "data-key": entry.key,
                    title: entry.label,
                    onmouseenter: () => highlight(entry.key, true),
                    onmouseleave: () => highlight(entry.key, false),
                  },
                  NAVIGATION_ICONS.map((src) => icon(src)),
                )
              : h(
                  "div",
                  {
                    class: `p-item${entry.disabled ? " disabled" : ""}${entry.extension ? " extension" : ""}`,
                    "data-key": entry.key,
                    title: entry.title ?? null,
                    onmouseenter: () => highlight(entry.key, true),
                    onmouseleave: () => highlight(entry.key, false),
                  },
                  showIcons
                    ? (icon(entry.icon) ?? h("span", { class: "p-blank" }))
                    : null,
                  h("span", { class: "p-label" }, entry.label),
                  entry.submenu ? h("span", { class: "chevron" }) : null,
                ),
      ),
  );
  if (!preview.children.length) {
    preview.append(
      h(
        "div",
        { class: "p-item disabled" },
        h("span", { class: "p-label" }, "Everything is hidden"),
      ),
    );
  }
  note.textContent = source.at
    ? `As it looked when you last right-clicked ${
        source.context ? `${articled(source.context)}` : "here"
      } (${ago(source.at)}), without the items you hide.`
    : "Open this menu once to see exactly what it shows.";
}

// "More options"'s icon, as chrome.css gives it.
const MORE_ICON = "chrome://browser/skin/zen-icons/menu.svg";

// The Back, Forward, Reload and Bookmark buttons on top of the page menu.
const NAVIGATION_ICONS = ["back", "forward", "reload", "bookmark-hollow"].map(
  (name) => `chrome://browser/skin/zen-icons/${name}.svg`,
);

const articled = (context) =>
  ({
    Page: "a page",
    Link: "a link",
    Image: "an image",
    Video: "a video",
    Selection: "selected text",
    "Text field": "a text field",
  })[context] ?? context.toLowerCase();

function highlight(key, on) {
  for (const el of document.querySelectorAll(
    `[data-key="${CSS.escape(key)}"]`,
  )) {
    if (el.matches(".row-main, .p-item")) {
      el.classList.toggle("highlight", on);
    }
  }
}

/* ---------- options ---------- */

// A few of each icon style's icons, for its button.
const SAMPLE_ICONS = ["edit-copy", "reload", "pin", "share"];
const sampleIcons = (pack) =>
  SAMPLE_ICONS.map((name) =>
    pack === "zen"
      ? `chrome://browser/skin/zen-icons/${name}.svg`
      : `icons/${pack}/${name}.svg`,
  );

const optionText = (option, inactive, hint) =>
  h(
    "span",
    { class: "option-text" },
    h("b", {}, option.title),
    h("span", { class: "muted" }, option.text),
    inactive && option.inactiveText
      ? h("span", { class: "option-hint" }, option.inactiveText)
      : null,
    hint ? h("span", { class: "option-hint" }, hint) : null,
  );

function renderChoices(option, inactive) {
  const value = optionValue(option);
  const locked =
    inZen && option.browserPref && Services.prefs.prefIsLocked(option.pref);
  return h(
    "div",
    { class: `option${inactive ? " inactive" : ""}` },
    optionText(
      option,
      inactive,
      locked
        ? "Locked by your browser configuration."
        : value === null
          ? "Current value is not a supported choice."
          : null,
    ),
    h(
      "div",
      {
        class: `segmented choices${option.samples ? " with-samples" : ""}`,
        role: "radiogroup",
        "aria-label": option.title,
      },
      option.choices.map((choice) =>
        h(
          "button",
          {
            type: "button",
            role: "radio",
            class: choice.id === value ? "selected" : "",
            "aria-checked": String(choice.id === value),
            disabled: locked,
            onclick: () => pick(option, choice.id),
          },
          option.samples
            ? h("span", { class: "samples" }, sampleIcons(choice.id).map(icon))
            : null,
          choice.name,
        ),
      ),
    ),
  );
}

function renderOptions() {
  for (const section of [
    "options",
    "browser-appearance-options",
    "browsing-options",
    "browser-behavior-options",
  ]) {
    const options = OPTIONS.filter(
      (option) =>
        (option.section ?? "options") === section &&
        (!option.macOnly || isMac) &&
        (option.available?.() ?? true),
    );
    const container = document.getElementById(section);
    container.parentElement.hidden = options.length === 0;
    const heading = container.parentElement.querySelector("h2");
    const link = document.querySelector(`[data-section="${heading.id}"]`);
    link.hidden = container.parentElement.hidden;
    container.replaceChildren(
      ...options.map((option) => {
        const inactive = option.needs && !option.needs();
        const locked =
          inZen &&
          option.browserPref &&
          Services.prefs.prefIsLocked(option.pref);
        return option.choices
          ? renderChoices(option, inactive)
          : h(
              "label",
              { class: `option${inactive ? " inactive" : ""}` },
              optionText(
                option,
                inactive,
                locked ? "Locked by your browser configuration." : null,
              ),
              h("input", {
                type: "checkbox",
                class: "switch",
                checked: optionValue(option),
                disabled: locked,
                onchange: (e) => {
                  const value = option.invert
                    ? !e.target.checked
                    : e.target.checked;
                  if (option.browserPref) {
                    setBrowserPref(option, value);
                  } else {
                    prefs.setBool(option.pref, value);
                  }
                  renderOptions();
                  renderPreview();
                },
              }),
            );
      }),
    );
  }
}

/* ---------- backup ---------- */

// Back up the mod's own options. Browser preferences stay with the profile.
const BACKUP_OPTIONS = OPTIONS.flatMap((option) =>
  option.choices
    ? option.pref
      ? []
      : option.choices.map((choice) => choice.pref).filter(Boolean)
    : [option.pref],
).filter((pref) => pref.startsWith("uc."));
const BACKUP_CHOICES = Object.fromEntries(
  OPTIONS.filter(
    (option) => option.choices && option.pref?.startsWith("uc."),
  ).map((option) => [option.pref, option.choices.map(({ id }) => id)]),
);

function backupStatus(text, { error = false } = {}) {
  const status = document.getElementById("backup-status");
  status.textContent = text;
  status.classList.toggle("error", error);
}

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

const backupName = () =>
  `calmer-zen-backup-${new Date().toISOString().slice(0, 10)}.json`;

// Where to save a backup, picked in Zen's Save dialog; null if cancelled.
// (A chrome:// page can't start a download with <a download>.)
function pickBackupFile(name) {
  const { nsIFilePicker } = Components.interfaces;
  const picker =
    Components.classes["@mozilla.org/filepicker;1"].createInstance(
      nsIFilePicker,
    );
  picker.init(
    window.browsingContext,
    "Export settings",
    nsIFilePicker.modeSave,
  );
  picker.defaultString = name;
  picker.defaultExtension = "json";
  picker.appendFilter("JSON", "*.json");
  return new Promise((resolve) =>
    picker.open((result) =>
      resolve(result === nsIFilePicker.returnCancel ? null : picker.file.path),
    ),
  );
}

async function exportBackup() {
  const options = Object.fromEntries([
    ...BACKUP_OPTIONS.map((pref) => [
      pref,
      prefs.getBool(pref, Z.DEFAULT_ON.includes(pref)),
    ]),
    ...OPTIONS.filter(
      (option) => option.choices && option.pref?.startsWith("uc."),
    ).map((option) => [option.pref, optionValue(option)]),
  ]);
  const text = Z.makeBackup(hidden, options, new Date(), folded, orders);
  const name = backupName();
  const exported = `${plural(hidden.size, "hidden item")}${
    folded.size ? `, ${plural(folded.size, "folded item")}` : ""
  }${orders.size ? `, custom order for ${plural(orders.size, "menu")}` : ""} and the Calmer Zen settings`;
  if (!inZen) {
    // The sample page, in an ordinary tab: a download.
    const url = URL.createObjectURL(
      new Blob([text], { type: "application/json" }),
    );
    const link = h("a", { href: url, download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    backupStatus(`Exported ${exported}.`);
    return;
  }
  let path;
  try {
    path = await pickBackupFile(name);
    if (!path) {
      return;
    }
    await IOUtils.writeUTF8(path, text);
  } catch (ex) {
    console.error("[Calmer Context Menu]", ex);
    backupStatus("The backup couldn't be saved.", { error: true });
    return;
  }
  backupStatus(`Exported ${exported} to ${PathUtils.filename(path)}.`);
}

async function importBackup(file) {
  let backup;
  try {
    if (file.size > Z.BACKUP_MAX_LENGTH) {
      throw new Error("This file is too big to be a backup.");
    }
    backup = Z.parseBackup(await file.text(), BACKUP_OPTIONS, BACKUP_CHOICES);
  } catch (ex) {
    backupStatus(ex.message, { error: true });
    return;
  }
  if (
    !(await ask(
      `Replace your settings with this backup? It hides ${plural(backup.hidden.size, "item")}${
        backup.folded.size
          ? `, moves ${plural(backup.folded.size, "item")} to “More options”`
          : ""
      }${backup.orders.size ? `, restores custom order for ${plural(backup.orders.size, "menu")}` : ""}${
        backup.options.size ? " and sets the Calmer Zen options" : ""
      }.`,
      "Import",
    ))
  ) {
    return;
  }
  hidden = backup.hidden;
  folded = backup.folded;
  orders = backup.orders;
  save();
  // At most one of each group of alternatives (an older backup can have
  // two), and the ones switched off first.
  for (const pref of Z.conflictingOptions(
    (p) => backup.options.get(p) === true,
  )) {
    backup.options.set(pref, false);
  }
  const options = [...backup.options].sort(
    ([, a], [, b]) => (a === true) - (b === true),
  );
  for (const [pref, value] of options) {
    if (typeof value === "boolean") {
      prefs.setBool(pref, value);
    } else {
      prefs.setString(pref, value);
    }
  }
  renderOptions();
  render();
  backupStatus(
    `Imported ${plural(hidden.size, "hidden item")}${
      folded.size ? `, ${plural(folded.size, "folded item")}` : ""
    }${orders.size ? `, custom order for ${plural(orders.size, "menu")}` : ""}${
      backup.options.size ? " and the Calmer Zen settings" : ""
    }.`,
  );
}

document
  .getElementById("backup-export")
  .addEventListener("click", exportBackup);
const backupFile = document.getElementById("backup-file");
document
  .getElementById("backup-import")
  .addEventListener("click", () => backupFile.click());
backupFile.addEventListener("change", () => {
  const [file] = backupFile.files;
  // Picking the same file again must fire "change" again.
  backupFile.value = "";
  if (file) {
    importBackup(file);
  }
});

/* ---------- page ---------- */

for (const link of document.querySelectorAll(".section-links [data-section]")) {
  link.addEventListener("click", () => {
    const heading = document.getElementById(link.dataset.section);
    heading.scrollIntoView({ block: "start" });
    heading.focus({ preventScroll: true });
  });
}

function render({ focusKey } = {}) {
  const menu = currentMenu();
  renderTabs();
  document.getElementById("menu-name").textContent = menu?.name ?? "";
  document.getElementById("menu-hint").textContent = menu?.hint ?? "";
  document.getElementById("show-all").disabled =
    !menu || hiddenCount(menu) === 0;
  const searchEverywhere = document.getElementById("search-all");
  searchEverywhere.setAttribute("aria-pressed", String(searchAll));
  searchEverywhere.classList.toggle("selected", searchAll);
  document.getElementById("reset-order").disabled =
    !menu || menu.noReorder || !orders.has(menu.id) || (searchAll && !!query);
  document.getElementById("suggest").hidden =
    hidden.size > 0 || !catalog.menus.length;
  if (menu) {
    renderGroups(menu);
  }
  renderPreview();
  if (focusKey) {
    document
      .querySelector(`input.switch[data-key="${CSS.escape(focusKey)}"]`)
      ?.focus();
  }
}

async function refresh() {
  if (!api) {
    return;
  }
  try {
    catalog = await api.catalog();
  } catch (ex) {
    console.error("[Calmer Context Menu]", ex);
  }
  render();
}

function loadSample() {
  const script = document.createElement("script");
  script.src = "sample.js";
  script.addEventListener("load", () => {
    const sample = window.ZenContextMenuSample;
    SAMPLE_PREFS.set(Z.PREF_HIDDEN, JSON.stringify(sample.hidden ?? []));
    hidden = Z.parseHidden(prefs.getString(Z.PREF_HIDDEN, "[]"));
    lastSaved = Z.serializeHidden(hidden);
    orders = Z.parseOrders(prefs.getString(Z.PREF_ORDER, "{}"));
    lastSavedOrders = Z.serializeOrders(orders);
    catalog = sample;
    render();
  });
  document.head.append(script);
}

document.getElementById("filter").addEventListener("input", (e) => {
  query = e.target.value.trim().toLowerCase();
  render();
});

document.getElementById("search-all").addEventListener("click", () => {
  searchAll = !searchAll;
  render();
});

document.getElementById("reset-order").addEventListener("click", async () => {
  const menu = currentMenu();
  if (
    menu &&
    orders.has(menu.id) &&
    (await ask(
      `Restore the default item order in the ${menu.name} menu? Hidden items and More options won't change.`,
      "Reset order",
    ))
  ) {
    orders.delete(menu.id);
    save();
    render();
  }
});

document.getElementById("show-all").addEventListener("click", async () => {
  const menu = currentMenu();
  const keys = [...allRows(menu)]
    .map((row) => row.key)
    .filter((key) => hidden.has(key));
  if (
    keys.length &&
    (await ask(
      `Show the ${keys.length} hidden item${keys.length === 1 ? "" : "s"} in the ${menu.name} menu again?`,
      "Show all",
    ))
  ) {
    keys.forEach((key) => hidden.delete(key));
    save();
    render();
  }
});

document.getElementById("suggest-apply").addEventListener("click", () => {
  Z.SUGGESTED.forEach((key) => hidden.add(Z.canonicalKey(key)));
  save();
  render();
});

// Changes made elsewhere (another settings tab, a backup restored by hand).
prefs.observe(
  [
    "uc.calmerzen.hidecontext.",
    "uc.calmerzen.fixcontext.",
    "widget.macos.native-context-menus",
    "zen.library.enabled",
    ...OPTIONS.filter((option) => option.browserPref).map(
      (option) => option.pref,
    ),
  ],
  (name) => {
    if (name === Z.PREF_HIDDEN) {
      if (prefs.getString(Z.PREF_HIDDEN, "[]") !== lastSaved) {
        hidden = Z.parseHidden(prefs.getString(Z.PREF_HIDDEN, "[]"));
        lastSaved = Z.serializeHidden(hidden);
        render();
      }
    } else if (name === Z.PREF_FOLDED) {
      if (prefs.getString(Z.PREF_FOLDED, "[]") !== lastSavedFolded) {
        folded = Z.parseHidden(prefs.getString(Z.PREF_FOLDED, "[]"));
        lastSavedFolded = Z.serializeHidden(folded);
        render();
      }
    } else if (name === Z.PREF_ORDER) {
      if (prefs.getString(Z.PREF_ORDER, "{}") !== lastSavedOrders) {
        orders = Z.parseOrders(prefs.getString(Z.PREF_ORDER, "{}"));
        lastSavedOrders = Z.serializeOrders(orders);
        render();
      }
    } else {
      renderOptions();
      // These options change data the live catalog derives from the menu.
      if (
        name === Z.PREF_ICON_PACK ||
        name === "uc.calmerzen.fixcontext.ergonomicsfortabs"
      ) {
        refresh();
      } else {
        renderPreview();
      }
    }
  },
);

// Menus opened since the page was: their items may be new.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    refresh();
  }
});

document.getElementById("sample-note").hidden = !!api;
renderOptions();
render();
if (api) {
  refresh();
} else {
  loadSample();
}
