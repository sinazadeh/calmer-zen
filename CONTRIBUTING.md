# Contributing

Thanks for helping keep Calmer Zen working.

## Development model

- `context-menu.uc.js` hides the items chosen on the settings page
  (`context-menu/`); `chrome.css` holds the style options, which the settings
  page exposes. `preferences.json` stays empty so Sine shows only its gear.
  There's no build step, except for the icon styles'
  style sheets: after changing `chrome.css`'s icons or
  `context-menu/icons/packs.json`, run `node scripts/build_icon_packs.mjs`
  (the tests fail until you do).
- `theme.json` is the manifest [Sine](https://github.com/CosmoCreeper/Sine)
  reads when installing from this repository.
- The repository intentionally does not track a `package.json` or lockfile.
  Install development tools ad hoc when you need them.

## Local setup

From the repository root:

```sh
npm install --no-save --package-lock=false eslint@9.7.0 @eslint/js@9.7.0 globals@15 prettier@3.9.9
```

## Checks

Run the checks relevant to your changes:

```sh
node --test "tests/*.test.mjs"
npx prettier --check "**/*.{css,js,mjs,html,md,json,yml}"
npx eslint .
git diff --check
```

If you changed `chrome.css`, `context-menu.uc.js` or `context-menu/menus.js`,
also check them against current Zen and Firefox sources, and in the real
menus of the latest Zen (both need git and network access; the second
downloads Zen for Linux into `.cache/` and runs it headless):

```sh
node scripts/check_selector_targets.mjs release dev
MOZ_HEADLESS=1 node scripts/check_menus.mjs
```

`check_menus.mjs --only=uc.calmerzen.hidecontext.<name>` checks a single option.

## Manual browser validation

The menu check only runs on Linux and doesn't look at how menus or the
settings page look. For changes to the mod, check the affected menus in Zen
with the option on and off, or the items hidden and shown; the
[browser-validation skill](.claude/skills/zcm-browser-validation/SKILL.md)
lists the menus and cases
worth covering. Look out for two separators next to each other or one at the
top or bottom of a menu.

Record the Zen version (`about:support`), operating system and the menus you
actually checked in the pull request.

## Pull requests

- Keep changes focused and avoid unrelated reformatting.
- Don't rename existing preferences, or change how items' keys are made:
  people keep their settings because these stay the same.
- Update `README.md` when options or installation steps change, and add a
  `CHANGELOG.md` entry.
- Mention any checks or menus you could not verify.
- See `AGENTS.md` for how the mod is put together: it's a map to the skills,
  review agents and commands under `.claude/`, which coding agents (and
  people) can use for each area.
