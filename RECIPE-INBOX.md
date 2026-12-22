# Private recipe inbox

Create a private repository named `snowsences/red-ridge-recipes` and an `inbox/` directory (add a .gitkeep). Do not put recipes in this public Red Ridge source repository. Give ChatGPT GitHub access to the private repository; create a fine-grained read-only Contents token scoped only to that private repository, and enter it in Red Ridge Settings → ChatGPT recipe inbox once on any personal device. Never paste the token into a chat, issue, or repository. Build 104 stores the restricted read-only token in the owner-only Firestore document `users/{owner}/privateSettings/recipeInbox`, separate from journal and backups. Signed-in clients retrieve it; this is not a server-side secret vault. Deploy the repository's updated `firestore.rules` before enabling account-wide sync. A previously saved device token migrates automatically when no account configuration exists. Disconnect all devices clears the account token; sign-out does not. Revoke the token in GitHub when no longer needed.

ChatGPT creates one new `inbox/<lowercase UUID>.json` file per recipe. Example format (fictional):

```json
{"version":1,"title":"Lemon pasta","category":"Meals","servings":2,"ingredients":[{"name":"Pasta","amount":"200 g","notes":""},{"name":"Lemon","amount":"","notes":"zest"}],"method":["Cook the pasta.","Add lemon zest."],"notes":"Lemon quantity not recorded.","source":""}
```

Categories: Meals, Baked Goods, Desserts, Sides, Sauces. Optional date YYYY-MM-DD; if omitted, import day is used. Optional servings (positive number), source, notes. Empty quantities remain empty. Method may be an array of steps or a string. Import uses existing ingredient names and aliases, and creates missing ingredients; ambiguous matches fail rather than silently choosing. Each file ID is immutable: reusing it does not update or resurrect a recipe. Red Ridge imports via its existing authenticated Firebase write path on open, every minute while visible, and on Sync now. No private content or token is written to the public source repo. A closed app cannot import; the private inbox holds recipes until it is opened. All authorized devices can import; a Firestore transaction lease coordinates clients across devices. Before the new Firestore rules are deployed, an existing local token still works on its original device. Archive processed files before the GitHub directory limit (1000 files). Existing recipe edits/search from ChatGPT are not yet provided.

## Cover photos (build 103+)

For an optional cover, add a separate `inbox/<same recipe UUID>.photo.json` file with `{"version":1,"url":"https://public-image-host.example.org/photo.jpg","credit":"Photographer or site","source":"https://public-image-host.example.org/recipe"}`. Use an actual publicly accessible HTTPS image URL (the example is fictional); credit and source are optional. The signed-in client uses its existing signed Cloudinary image upload flow, sending only the public image URL to Cloudinary, never the GitHub token. Cloudinary downloads and stores the photo rather than hotlinking it. The importer processes recipes first, then cover companions, including already-imported recipes. Existing manual covers, deleted recipes and covers already imported are skipped. The recipe ID and text remain unchanged. Removing a previously imported cover does not re-import it. Retry occurs on sync if the remote upload fails. Do not place personal or private URLs in manifests; only publicly accessible images are supported. Private image-file attachments are not implemented.


## LLM recipe-authoring workflow

This is the canonical contract for ChatGPT or any other LLM adding recipes to Red Ridge. Read this file before creating a recipe.

1. Use the user's actual recipe, corrections, quantities, equipment and preferences as the source of truth. Preserve exact measured amounts and instructions. Do not invent missing measurements, cooking results, ratings, or photos. Clearly label estimated yields and optional adjustments.
2. Write one recipe per request unless the user asks for separate recipes. A split batch with a shared base belongs in one recipe. Choose the closest supported category; use numeric servings only when known or reasonably estimated (explain estimates in notes).
3. Make the ingredient list a shopping/preparation list for the entire recipe. Use recognizable ingredient names, numeric quantities with units, and concise notes for preparation, substitutions and divided amounts. Prefer existing catalog names or aliases when known. Do not add intermediate mixtures to the shopping list.
4. Write an ordered array of complete, concise cooking steps. Put quantities directly in the prose as well as in the structured cooking-step metadata so the recipe is useful outside Cooking Mode. Specify temperatures, timing, resting, chilling and distinct additions where needed. Do not split a logical action unnecessarily.
5. Provide explicit per-step ingredient metadata using the format below. Include only what is actually measured or used in that step, including previously prepared components. Do not repeat a full recipe total when only part is used. Include repeated additions separately or as a divided total with the breakdown in the method. For steps with no ingredients, use an empty array. For optional ingredients use clear wording, and never infer an unknown quantity.
6. Generate a new lowercase UUID and create one UTF-8 JSON file at inbox/<UUID>.json on the main branch of the private snowsences/red-ridge-recipes repository. Do not commit personal recipes to the public application repo. Validate JSON and the format before committing. Verify the GitHub write succeeded and report the commit; do not claim the recipe has appeared in the app unless import is independently confirmed.
7. If the user corrects a recipe, do not create a duplicate. An existing inbox file may be updated before import; after import, the existing recipe is not overwritten by changing its original manifest. Use supported companion manifests only for their intended metadata or explain the limitation. Never delete and re-create a recipe to apply an edit.

### Explicit Cooking Mode ingredients

The following is the supported authoring format for step-level ingredient metadata (build 110 and later). Older recipes without metadata continue to use automatic ingredient matching. Keep version 1 for backward compatibility; old clients ignore extra fields.

Add a top-level stepIngredients array alongside method. Its length must equal method.length; entry n is an array of objects with name and amount for method step n. Use strings for quantities, starting with the number where possible so scaling can work. Intermediate components are allowed even when absent from the shopping list. Use an empty string for an unknown amount, and [] for a step with no ingredients. The step quantities should be consistent with the full ingredient totals, with no double counting of components already prepared in a previous step.

Example (fictional):

```json
{
  "version": 1,
  "title": "Chocolate and vanilla custard",
  "category": "Desserts",
  "servings": 4,
  "ingredients": [
    {
      "name": "Milk",
      "amount": "500 g",
      "notes": "Shared base"
    },
    {
      "name": "Sugar",
      "amount": "100 g",
      "notes": "Shared base"
    },
    {
      "name": "Dark chocolate",
      "amount": "50 g",
      "notes": "Chocolate half only"
    },
    {
      "name": "Vanilla extract",
      "amount": "1 tsp",
      "notes": "Vanilla half only"
    }
  ],
  "method": [
    "Warm 500 g milk and dissolve 100 g sugar.",
    "Divide the prepared base into two portions.",
    "Melt 50 g dark chocolate into one half of the prepared base.",
    "Stir 1 tsp vanilla extract into the other half of the prepared base.",
    "Chill both portions."
  ],
  "stepIngredients": [
    [
      {
        "name": "Milk",
        "amount": "500 g"
      },
      {
        "name": "Sugar",
        "amount": "100 g"
      }
    ],
    [],
    [
      {
        "name": "Prepared base",
        "amount": "1/2 batch"
      },
      {
        "name": "Dark chocolate",
        "amount": "50 g"
      }
    ],
    [
      {
        "name": "Prepared base",
        "amount": "1/2 batch"
      },
      {
        "name": "Vanilla extract",
        "amount": "1 tsp"
      }
    ],
    []
  ],
  "notes": "Example only; not a tested recipe.",
  "source": ""
}
```

Cooking Mode should prefer explicit lists, including explicitly empty lists, over automatic matching; fall back to matching names, aliases and step quantities only when metadata is absent or stale. Metadata must not overwrite a user's edited method or ingredients. If a step is edited, its old list must not be blindly reused. Display exact per-step quantities, scale numeric quantities with the selected servings, and avoid scaling relative amounts such as 1/2 batch. If no step amount can be determined in an older recipe, label a repeated ingredient's full recipe quantity as a recipe total rather than implying it is required again.

### Adding step metadata to an already imported recipe (build 110+)

Use a separate `inbox/<same recipe UUID>.steps.json` file containing `version: 1`, the original `method` array and the aligned `stepIngredients` array. The signed-in client attaches this metadata once, without changing existing recipe text, shopping ingredients, notes or photos. Each explicit list is matched to the actual step text, so edited or ambiguous steps fall back to automatic matching. Do not use this companion to update the recipe itself.
