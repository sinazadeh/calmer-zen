# Calmer Zen

> [!NOTE]
> This is a fork of **Zen Context Menu** by [KiKaraage](https://github.com/KiKaraage), from the [Zen theme store](https://zen-browser.app/mods/81fcd6b3-f014-4796-988f-6c3cb3874db8) ([source](https://github.com/zen-browser/theme-store/tree/main/themes/81fcd6b3-f014-4796-988f-6c3cb3874db8), [author's repository](https://github.com/KiKaraage/ZenMods)). This fork keeps it working with current Zen releases (checked against **Zen 1.23.3b**, Firefox 158). Version 5 replaces the long list of "Hide ..." options with a settings page that can hide any item. Compared to v3.1 in the store:
>
> - The tab context menu no longer hides **Duplicate Tab** or **Move Tab** by default. Zen lists your other spaces under Move Tab, so it was the only way to move a tab to another space ([KiKaraage/ZenMods#55](https://github.com/KiKaraage/ZenMods/issues/55)).
> - Items are matched by id instead of by position, so a Zen or Firefox update no longer makes options hide the wrong items or leave separators stacked on top of each other ([KiKaraage/ZenMods#54](https://github.com/KiKaraage/ZenMods/issues/54)).
> - Options that did nothing now work: hiding **Select All Tabs** ([KiKaraage/ZenMods#63](https://github.com/KiKaraage/ZenMods/issues/63)) and **Unload Tab**, **Apply space gradient** ([KiKaraage/ZenMods#64](https://github.com/KiKaraage/ZenMods/issues/64)) and **Prioritize Copy Clean Link**.
> - **Restore icons** draws each icon in the menu's own icon slot, so icons no longer overlap labels like "Copy" ([KiKaraage/ZenMods#56](https://github.com/KiKaraage/ZenMods/issues/56)) and every icon exists in current Zen.
> - Any item can be hidden, including the ones Zen, other mods and extensions add, from a settings page with a preview of each menu.
>
> See the [changelog](CHANGELOG.md) for details.

Calmer Zen (formerly Zen Calmer Context Menu) lets you customize Zen's context menus and other browser UI. Switch off menu items you never use or tuck them away in **More options**, change the sidebar and toolbar, and choose how the Library and Settings work. Existing preferences and installations stay compatible.

![Settings page](previews/settings.png)

## What it can do

- **Hide any menu item.** The settings page lists the tab, page, sidebar, bookmark, space and folder menus, the + button's menu, and the **Browser menu** (New Tab, History, Downloads, Settings and more). Switch off any item; items inside context-menu submenus (Move Tab, Close Multiple Tabs...) can be hidden too.
- **Zen's, mods' and extensions' items included.** Items from Zen, from mods such as [Second Sidebar](https://github.com/sinazadeh/zen-second-sidebar-enhanced) and [Tab Groups](https://github.com/sinazadeh/zen-tab-groups), and from extensions such as 1Password are listed with a tag saying where they come from.
- **Preview.** Context menus are shown as they looked the last time you opened them, without the items you hide. The **Browser menu** preview uses its current item list in Zen's native order, with your current hide choices applied. When live menu data isn't available, it uses the anonymized sample. The page menu keeps one preview for each kind of thing you right-clicked: a page, a link, an image, selected text...
- **Put items in your preferred order.** Drag items within one of the menu's existing groups. Separators stay in place, and **Reset order** restores the default order for that menu.
- **No stray separators.** When you hide every item between two separators, one of them goes too, so a menu never shows two lines in a row or one at its top or bottom. This also tidies up after other mods that show or hide their items late.
- **One switch per option.** "Pin Tab" also covers "Unpin Tab" and "Pin Tabs", "Mute" covers "Unmute", and so on.
- **More options.** Options you rarely use but don't want to lose can go into a **More options** submenu at the end of their menu instead of being hidden: point at an item on the settings page and click **More**. Hold <kbd>Shift</kbd> while you right-click a tab, the sidebar or a toolbar to see the whole menu.
- **Style options:**
  - Reorder the tab context menu: tab actions first (split view, mute, Essentials, pin, unload, duplicate), then moving and organizing (folders, other spaces, containers), then everything else, then closing _(on by default)_
  - Quick actions: Reload, Pin, Add to Essentials and Bookmark as a row of buttons at the top of the tab context menu, with their names as tooltips
  - Show "Copy Clean Link" instead of "Copy Link" when it would remove tracking parameters, and only "Copy Link" when there's nothing to remove _(on by default)_
  - Hide unavailable options: the ones Zen shows greyed out, like Paste with nothing copied or Undo with nothing to undo
  - Icons: the ones Zen shows (extensions, containers...), one for **every option** like Zen had them before 1.12.9b, or **none** but checkmarks. Restored icons line up in one column whatever padding your theme gives menu items, and are drawn in the color of the menu's text (so they show on dark themes that only color the labels)
  - An icon style for restored icons and the quick actions: Zen's own, **Fluent** or **ZenUI**, both from [Context Menu Icons](https://github.com/Starry-AXQG/Context-Menu-Icons)
  - Draw extensions' icons in grays
  - Separators: lines, **faint** lines, or **none**
  - Menu color: your theme's, your space's **gradient**, or its **accent color**, for menus, tab previews and other small pop-ups
- **Sidebar and toolbar:** hide the current workspace indicator or unavailable Back and Forward buttons, center bookmarks and folders, or hide their icons.
- **Tabs and browsing:** control the vertical New Tab button, address bar behavior, compact mode at startup, Ctrl+Tab order, find-as-you-type, View Image Info and Zen's global shortcuts.
- **Library and Settings:** disable Zen Library and restore the previous controls after restarting Zen; choose a Zen Settings window, Zen Settings tab or Firefox Settings tab for the browser's Settings command; and independently open the Zen Settings link in Firefox Settings in a tab.

Coming from version 4 or the theme store version? The "Hide ..." options you had on become hidden items the first time version 5 runs, so your menus stay the way they were.

## Installation

Use one copy of the mod at a time: if you have **Zen Context Menu** from Zen's mod store installed, remove it first.

### Sine

[Sine](https://github.com/CosmoCreeper/Sine) is a mod manager for Zen that can run script mods like this one.

1. Install Sine if you haven't already.
2. This mod runs JavaScript, so until it's listed in Sine's store, turn on **Enable installing JS from unofficial sources** in Sine's settings.
3. In Sine's mod manager, add a mod from a repository and enter:
   ```
   sinazadeh/calmer-zen
   ```
4. Restart Zen.

Updating from version 4 works the same way: update the mod in Sine (with JS from unofficial sources allowed), then restart Zen. Until the script runs, the style options keep working but no items are hidden; your old choices are kept and carried over once it does.

It's recommended to clear the startup cache after each update from `about:support` (**Clear startup cache…**).

### Manually (fx-autoconfig)

1. Set up [fx-autoconfig](https://github.com/MrOtherGuy/fx-autoconfig) in Zen.
2. Download the zip from the [latest release](https://github.com/sinazadeh/calmer-zen/releases/latest) and copy `context-menu.uc.js` **and** the `context-menu` folder into your profile's `chrome/JS/` folder (`about:support` → Profile Folder → Open Folder).
3. For the style options, copy `chrome.css` into the `chrome` folder and add `@import "chrome.css";` at the top of `chrome/userChrome.css` (create it if needed), and set `toolkit.legacyUserProfileCustomizations.stylesheets` to `true` in `about:config`.
4. In `about:support`, click **Clear startup cache…**, then restart Zen.

Without fx-autoconfig, `chrome.css` on its own still gives you the style options (turn their `uc.calmerzen.fixcontext.*` and `uc.calmerzen.hidecontext.*` preferences on in `about:config`), but not hiding items. CSS alone cannot migrate older preferences: run the script once or manually copy your old `uc.fixcontext.*` and `uc.hidecontext.*` values to their matching `uc.calmerzen.*` names.

### macOS

macOS draws its own context menus, which mods can't restyle. Hiding items works with them too, but the menu style options need Zen's menus: turn on **Zen's own menus on macOS** under **Context menu appearance** on the settings page (or set `widget.macos.native-context-menus` to `false` in `about:config`), and turn native menus back on before removing the mod.

## Settings

Open the settings page either way:

- Right-click an empty part of the sidebar (or a toolbar) → **Calmer Zen Settings…**
- Click the gear button of **Calmer Zen** in Sine's mod list.

Under **Menus**, pick a menu and switch off what you don't use. Changes apply the next time you open the menu, in every window. The **Browser menu** is hide-only: it keeps its native order and doesn't support custom reordering or **More options**. **Menu appearance**, **Sidebar and toolbar**, **Tabs and browsing**, and **Library and Settings** group the remaining controls by what they affect. Not sure where to start? The page offers to hide what version 4 hid by default (Bookmark Tab and Bookmark Link, Reload Tab, Select All Tabs, Close Multiple Tabs, Search in a Private Window, Print Selection and Select All).

A few things to know:

- **Clear startup cache…** clears Zen's startup cache and restarts Zen after you confirm. Save your work first.
- Extensions' items, and a few of Zen's, only exist while their menu is open. Open the menu once and they're listed.
- Drag the handle beside an item to reorder it within its group. Separators and items Zen has put in another group do not move. Clear the search before dragging; **Reset order** restores the selected menu's default order. Use **All menus** beside the search box to search every menu at once.
- Items Zen hasn't shown yet are greyed out; in the tab menu they're under **Only in some situations** (pinned tabs, several selected tabs, or Firefox features Zen doesn't use).
- **Calmer Zen Settings…** is a menu item like any other, so you can hide it too; Sine's gear button still opens the page.
- **More** next to a context-menu item (shown when you point at it) moves it into **More options** at the end of its menu; click **In More options** to put it back. The preview shows where it went. Holding <kbd>Shift</kbd> while right-clicking shows the whole menu, for the menus Zen's own interface opens (tabs, sidebar, toolbars, bookmarks); a page's menu is opened by the page's process, which doesn't tell.
- **Icons**, **Separators** and **Menu color** are one choice each on the settings page. Their underlying `about:config` preferences stay separate, and switching one on switches its alternative off. With `chrome.css` alone, hiding icons or separators wins over restoring or fading them, and the accent color over the gradient.
- **Icon style** picks Zen's icons, Fluent or ZenUI for restored icons and the quick actions; the list shows the picked style's icons. It's dimmed, with a note saying why, while neither is on, and so is **Gray extension icons** with no icons.
- **Backup** saves the items you've hidden or moved to **More options**, your custom item order and the mod's preferences to a file (**Export settings…**), and puts them back from one (**Import settings…**), for instance in another profile or after reinstalling. Old backups are converted on import; backups exported by Calmer Zen require a version that supports the new preference names. Importing replaces your current choices, after asking. Browser preferences, including the Tabs and browsing, Library and macOS menu switches, stay with the profile and aren't included.
- **Tabs and browsing** changes Zen and Firefox preferences directly, including some also available in Zen's own settings. Changes made there are reflected here. The address bar can be standard, floating, or floating when focused via the keyboard; Zen may override this in little windows or fullscreen. Compact mode's startup preference can also change when you toggle compact mode. Global shortcuts are available on Windows and macOS. To see **View Image Info**, enable it here and make sure it isn't hidden under **Menus**.
- **Disable Zen Library** sets `zen.library.enabled` to `false`. Restart Zen after changing it. Under **Browser settings**, choose **Zen Settings (Tab)** for Zen's new settings in a tab, **Firefox Settings** for `about:preferences`, or **Zen Settings (Window)** for Zen's default. The tab choices take effect immediately and require the mod's script; existing choices are preserved.
- **Open the Zen Settings link in a tab** separately controls the Zen Settings link in Firefox Settings. Turn it on to open that link in a tab even when the Settings command opens Firefox Settings; it does not change the Settings command itself.
- The hidden items are saved in `uc.calmerzen.hidecontext.items`, the ones in **More options** in `uc.calmerzen.hidecontext.folded`, and custom order in `uc.calmerzen.hidecontext.order` (JSON in `about:config`); the style options use `uc.calmerzen.hidecontext.*` and `uc.calmerzen.fixcontext.*` switches, and the icon style is in `uc.calmerzen.fixcontext.iconpack` (`zen`, `fluent` or `zenui`). What the menus showed, for the list and the preview, is kept in `zen-context-menu.json` in your profile folder.

On the first script run after updating, old user preferences are copied to the new names without overwriting existing new values. The old values remain in place, and the copy runs only once.

If an item can't be hidden or an option stops doing anything after a Zen update, please [open an issue](https://github.com/sinazadeh/calmer-zen/issues) with your Zen version (`about:support`) and the item or option's name.

Finding this useful? [Star the project](https://github.com/sinazadeh/calmer-zen) or [sponsor its continued development](https://github.com/sponsors/sinazadeh).

## Development

There's no build step for the mod itself. `context-menu.uc.js` hides items as menus open, moves them into the quick actions and **More options**, and records what menus show; `context-menu/` holds the settings page and the code it shares with the script, and `context-menu/icons/` the Fluent and ZenUI icon styles (their style sheets are generated from `chrome.css` and `packs.json` by `node scripts/build_icon_packs.mjs`); `chrome.css` holds the style options, while the empty `preferences.json` makes Sine show its gear without duplicating those controls. `theme.json` is the manifest Sine reads. Every week, CI checks that everything `chrome.css` points at still exists in the latest Zen and opens the real menus in it with each option on and with items hidden. See [CONTRIBUTING.md](CONTRIBUTING.md) for the checks to run and [AGENTS.md](AGENTS.md) for how the mod is put together and how to keep it working when Zen changes.

## Credits and license

Zen Context Menu was created by [KiKaraage](https://github.com/KiKaraage) ([KiKaraage/ZenMods](https://github.com/KiKaraage/ZenMods)). This fork, Calmer Zen, is maintained by [sinazadeh](https://github.com/sinazadeh). Both are released under the [MIT License](LICENSE).

The settings page's format (cards with switches and a live preview, opened from the mod's gear button) follows the one [oom333/zen-tab-groups](https://github.com/oom333/zen-tab-groups) made for Tab Groups.

The **Fluent** and **ZenUI** icon styles, and the ideas for the quick actions, **More options**, hiding unavailable options, gray extension icons and faint separators, come from [Context Menu Icons](https://github.com/Starry-AXQG/Context-Menu-Icons) by [Starry-AXQG](https://github.com/Starry-AXQG), released under the MIT License; its icons and license are in [`context-menu/icons`](context-menu/icons). Thank you!

[shanx/ZenMods](https://github.com/shanx/ZenMods) is another community fork of the mod, if you'd like to compare.
