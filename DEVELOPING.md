# Developing Red Ridge

- `npm install` once (only Prettier), then `npm test` before every push.
- `npm run format` formats everything except `vendor/`, HTML and Markdown.
- **Releasing:** run `npm run stamp -- <build-name>` (for example `106-something`). It writes one
  `?v=` tag into every file URL, the service worker cache name and `APP_BUILD`. Never edit tags by
  hand: a file loaded under two tags runs twice, and a tag the service worker did not cache breaks
  offline start. `tests/offline-cache.test.mjs` catches both.
- New `.mjs` files must be added to `ASSETS` in `sw.js` (the offline test will fail until they are).

## Files

| File | What it holds |
| --- | --- |
| `app.js` | Start-up, sync and the offline write queue, navigation, lists, the detail panel, the entry editor |
| `core.mjs` | Pure helpers shared everywhere (validation, dates, merging edits, ingredient scaling) |
| `cloud.js` | Firebase sign-in and Firestore |
| `todos.mjs` | To-Do list, swipes, snooze, recurring reminders |
| `note-hubs.mjs` | Home Owner's Manual, Packing List and Photography Reference notes |
| `cars.mjs` | Car detail extras: odometer history, ownership, gallery |
| `cook-log.mjs` | Cooking log: the "I made this" form and the log on a recipe page |
| `conflicts.mjs` | Review screen for changes rejected because another device saved first |
| `settings.mjs` | Settings screen, backups, restore |
| `cooking-mode.mjs` / `cooking-steps.mjs` | Cooking Mode screen / its pure step, ingredient and timer helpers |
| `recipe-share.mjs` | The shareable recipe image |
| `photo-viewer.mjs` | Full-screen photo viewer |
| `rich-text.mjs` | Cleaning pasted formatting and the bold/list editor |
| `colors.mjs`, `icons.mjs` | List colors and SVG icons |
| `image-resizer.mjs`, `video-converter.mjs` | Tools tab, loaded the first time Tools opens |
| `recipe-inbox.mjs` | AI Inbox: recipe and ingredient import |

Feature modules import shared state from `app.js`. They can read `tab`, `selected` and the like
directly but must change them through `setTab()`, `setSelected()`, `setFilter()`, `setFoodView()`
and `setQuery()`, because a module cannot assign another module's variable.
