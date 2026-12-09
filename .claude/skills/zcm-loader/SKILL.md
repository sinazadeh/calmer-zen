---
name: zcm-loader
description: How Sine and fx-autoconfig load Zen Calmer Context Menu - theme.json, chrome:// paths, loading the script again or unloading it live, default prefs, the Sine gear-button hook and the one-mod-per-repository rule. Use when touching theme.json, the start or end of context-menu.uc.js, how it finds its own files, or when debugging "installed but nothing happens".
---

# Loaders

## Sine

- Sine downloads the whole repository (a zip of the default branch) into
  `chrome/sine-mods/<id>/` and serves it at `chrome://sine/content/<id>/`.
  `theme.json`'s `id` is `zen-context-menu`; it's deliberately not the theme
  store's UUID, so a store copy and this fork never overwrite each other.
- The `id` stayed `zen-context-menu` when the mod became Zen Context Menu
  Enhanced, Zen Calmer Context Menu and then Calmer Zen (repository
  `sinazadeh/calmer-zen`). Sine keeps an
  installed mod's `id` across updates and only new installs read it from
  `theme.json`, so changing it would split users between two ids, and
  `SINE_MOD_ID` in the script (the gear-button hook) can only match one.
  Keep it, and `zen-context-menu.json`, with their old names.
- It loads `chrome.css` as a user style sheet and runs the `.uc.js` files in
  `scripts` on each matching window's `load` event
  (`loadSubScriptWithOptions`). Scripts from a repository only run with
  "Enable installing JS from unofficial sources" on (`sine.allow-unsafe-js`);
  without it only the style options work.
- Sine picks `chrome.css` and `preferences.json` by file name and treats a
  repository with more than one `theme.json` as a collection of mods. The
  preferences file deliberately contains `[]`: its presence supplies the
  gear, while its emptiness prevents Sine duplicating the settings page's
  controls. Don't add other files with those names; `tests/theme.test.mjs`
  checks.
- Sine offers an update when `updatedAt` is newer than the installed
  copy's, not when `version` is, so bump both with every release
  (`zcm-release`). It's a full UTC timestamp: 5.1.0 kept 5.0.0's date and
  copies of 5.0.0 weren't offered it.
- The script sets `DEFAULT_ON` prefs on the default branch, so defaults apply
  at once and vanish with the mod; the empty preferences file has no
  `defaultValue`s for Sine to apply.

## Live unload

`theme.json` has `"supportsUnload": true`. The script passes `unload` to
`window.addUnloadListener` (Sine keys it by the caller's file name), and
Sine calls it when the mod is switched off, updated or removed, then loads
the script again if needed. `unload()` must undo everything `init()` did:
window listeners, the prefs observers (hidden and folded items, the
alternative options), the progress listener and hooked settings pages,
hidden items in open menus (`restore`) and moved ones (`unarrange`: quick
actions, "More options"), the icon styles' style sheets, the quick actions'
tooltip, and the "Calmer Zen Settings…" item. Work that finishes after
an `await` checks `unloaded` first (`loadIconPacks`). The script also
unloads a previous copy in the same window before starting, in case it's
loaded twice.

## Finding its own files

`SCRIPT_URL` comes from `Components.stack.filename` (the last part after
" -> "), and `menus.js`, the settings page, `chrome.css` and the icon styles
(`context-menu/icons/<pack>.css` and their SVGs) are resolved next to it.
That works for `chrome://sine/content/zen-context-menu/` and for
fx-autoconfig's `chrome://userchromejs/content/` (or `userscripts`) alike, as
long as the `context-menu` folder sits next to the script. `loadSubScript`
refuses `file://` URLs: always load from a chrome:// package.

The icon styles' sheets are fetched and loaded per window as `data:` user
sheets with their icon URLs made absolute: a relative `url()` inside a
custom property resolves against the sheet that uses the variable
(`chrome.css`, wherever the loader put it), and only `chrome://` and
`resource://` SVGs get `context-fill`; a `file://` one is drawn black. Never
point them at another site: the icons ship in the repository
(`context-menu/icons/`, with their license), so the mod works offline and
if Context Menu Icons' repository goes away.

## Opening the settings

- "Calmer Zen Settings…" goes after "Customize Toolbar…" in
  `#toolbar-context-menu` (right-click the sidebar's empty space).
- The gear button on the mod's card in Sine (`.sineItemConfigureButton`
  inside `.sineItem[mod-id="zen-context-menu"]`, in about:preferences)
  opens the page instead of Sine's options box; the script hooks every
  about:preferences/about:settings page through a tabs progress listener.
- Browser settings has three exclusive choices. `uc.calmerzen.fixcontext.settingsintab`
  keeps the existing classic `about:preferences` behavior;
  `uc.calmerzen.fixcontext.zensettingsintab` opens Zen's settings window URL in a tab.
  The shared `ZenSettings.open` hook follows the active browser window,
  reuses its settings tab, and is restored after the last window unloads.
- `uc.calmerzen.fixcontext.zenlinkintab` separately redirects the Zen Settings link
  inside `about:preferences` to that tab, without changing the Settings
  command's choice. Its click listener shares the Sine gear hook and unloads
  with it.

## fx-autoconfig

`context-menu.uc.js` and the `context-menu` folder go in `chrome/JS/`;
`chrome.css` goes in `chrome/` and is imported from `userChrome.css`. The
settings page then has no `chrome.css` next to the script to read Zen's
icons from and shows rows without them (the Fluent and ZenUI ones still
show, from `context-menu/icons/`); nothing else changes.
