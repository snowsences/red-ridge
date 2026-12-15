# Private recipe inbox

Create a private repository named `snowsences/red-ridge-recipes` and an `inbox/` directory (add a .gitkeep). Do not put recipes in this public Red Ridge source repository. Give ChatGPT GitHub access to the private repository; create a fine-grained read-only Contents token scoped only to that private repository, and enter it in Red Ridge Settings → ChatGPT recipe inbox on one personal device. Never paste the token into a chat, issue, or repository. The token stays in browser local storage until Disconnect or explicit sign-out; other same-origin scripts may technically access browser storage. Revoke the token in GitHub when no longer needed.

ChatGPT creates one new `inbox/<lowercase UUID>.json` file per recipe. Example format (fictional):

```json
{"version":1,"title":"Lemon pasta","category":"Meals","servings":2,"ingredients":[{"name":"Pasta","amount":"200 g","notes":""},{"name":"Lemon","amount":"","notes":"zest"}],"method":["Cook the pasta.","Add lemon zest."],"notes":"Lemon quantity not recorded.","source":""}
```

Categories: Meals, Baked Goods, Desserts, Sides, Sauces. Optional date YYYY-MM-DD; if omitted, import day is used. Optional servings (positive number), source, notes. Empty quantities remain empty. Method may be an array of steps or a string. Import uses existing ingredient names and aliases, and creates missing ingredients; ambiguous matches fail rather than silently choosing. Each file ID is immutable: reusing it does not update or resurrect a recipe. Red Ridge imports via its existing authenticated Firebase write path on open, every minute while visible, and on Sync now. No private content or token is written to the public source repo. A closed app cannot import; the private inbox holds recipes until it is opened. Configure a single importing device to avoid concurrent imports across devices. Archive processed files before the GitHub directory limit (1000 files). Existing recipe edits/search from ChatGPT are not yet provided.
