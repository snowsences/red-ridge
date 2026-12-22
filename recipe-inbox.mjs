// Private GitHub recipe inbox. Only the signed-in Red Ridge client writes to Firebase.
export const INBOX_REPO = "snowsences/red-ridge-recipes";
const FILE = /^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\.json$/;
const key = (value) => String(value).trim().normalize("NFC").toLocaleLowerCase("en-US");
const categories = ["Meals", "Baked Goods", "Desserts", "Sides", "Sauces"];
function field(v, label, max, required = false) {
  if (v === undefined || v === null) {
    if (required) throw Error(label + " is required");
    return "";
  }
  if (typeof v !== "string" || v.length > max) throw Error("Invalid " + label);
  const s = v.trim();
  if (required && !s) throw Error(label + " is required");
  return s;
}
export function recipeId(filename) {
  const match = FILE.exec(filename);
  return match ? "inbox_recipe_" + match[1] : null;
}
// A companion manifest may attach one cover without rewriting a recipe.
export function photoRecipeId(filename) {
  return typeof filename === "string" && filename.endsWith(".photo.json")
    ? recipeId(filename.replace(/\.photo\.json$/, ".json"))
    : null;
}
export function canAttachPhoto(record) {
  return (
    !!record &&
    record.type === "recipe" &&
    !record.deleted &&
    !record.inboxPhotoImported &&
    !record.photos?.length
  );
}
export function validatePhotoUrl(value) {
  const source = field(value, "photo URL", 2000, true);
  let url;
  try {
    url = new URL(source);
  } catch {
    throw Error("Invalid photo URL");
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !/^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i.test(url.hostname) ||
    /\.(local|internal|localhost|test|invalid|example|onion)$/i.test(url.hostname)
  )
    throw Error("Use a public HTTPS photo URL");
  return url.href;
}
export function parsePhotoManifest(input) {
  if (!input || input.version !== 1) throw Error("Expected photo manifest version 1");
  return {
    url: validatePhotoUrl(input.url),
    credit: field(input.credit, "photo credit", 300),
    source: field(input.source, "photo source", 2000),
  };
}
export function planCoverPhoto(record, photo, manifest, stamp) {
  if (!canAttachPhoto(record)) return [];
  if (
    !photo?.id ||
    !photo?.publicId ||
    typeof photo.url !== "string" ||
    !/^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\//.test(photo.url)
  )
    throw Error("Invalid uploaded cover photo");
  const attachment = {
    ...photo,
    sourceUrl: manifest.url,
    ...(manifest.credit ? { credit: manifest.credit } : {}),
    ...(manifest.source ? { sourcePage: manifest.source } : {}),
  };
  return [
    {
      id: record.id,
      base: record,
      value: {
        ...record,
        photos: [attachment],
        coverPhotoId: photo.id,
        inboxPhotoImported: true,
        updatedAt: stamp,
      },
    },
  ];
}

export function parseCookingIngredients(input) {
  if (input.stepIngredients == null) return undefined;
  if (
    !Array.isArray(input.method) ||
    !Array.isArray(input.stepIngredients) ||
    input.method.length !== input.stepIngredients.length ||
    input.method.length > 200
  )
    throw Error("Expected stepIngredients aligned with method");
  return input.method.map((text, i) => {
    const items = input.stepIngredients[i];
    if (!Array.isArray(items) || items.length > 100) throw Error("Invalid step ingredients");
    return {
      text: field(text, "step text", 20000, true),
      items: items.map((item) => {
        if (!item || typeof item !== "object") throw Error("Invalid step ingredient");
        return {
          name: field(item.name, "step ingredient name", 200, true),
          amount: field(item.amount, "step ingredient amount", 100),
        };
      }),
    };
  });
}
export function stepsRecipeId(filename) {
  return typeof filename === "string" && filename.endsWith(".steps.json")
    ? recipeId(filename.replace(/\.steps\.json$/, ".json"))
    : null;
}
// A metadata-only companion for an already imported recipe. Never replace
// its method, ingredient list, notes, photos or other user edits.
export function planCookingIngredients(record, input, stamp) {
  if (!record || record.type !== "recipe" || record.deleted || record.cookingIngredients) return [];
  if (input?.version !== 1) throw Error("Invalid cooking metadata version");
  const cookingIngredients = parseCookingIngredients(input);
  if (!cookingIngredients) throw Error("Missing step ingredients");
  return [{ id: record.id, base: record, value: { ...record, cookingIngredients, updatedAt: stamp } }];
}

export function planRecipe(input, filename, { ingredients, get, date, stamp, uuid }) {
  const id = recipeId(filename);
  if (!id) throw Error("Invalid recipe filename");
  if (get(id)) return [];
  if (!input || input.version !== 1) throw Error("Expected recipe format version 1");
  const title = field(input.title, "title", 300, true),
    category = field(input.category, "category", 100) || "Meals";
  if (!categories.includes(category)) throw Error("Invalid recipe category");
  const method = Array.isArray(input.method)
    ? input.method.map((s, i) => field(s, "step " + (i + 1), 20000, true)).join("\n\n")
    : field(input.method, "method", 20000);
  if (method.length > 20000) throw Error("Method is too long");
  const source = field(input.source, "source", 2000),
    notes = field(input.notes, "notes", 20000);
  const body = [notes, source ? "Source: " + source : ""].filter(Boolean).join("\n\n");
  if (body.length > 20000) throw Error("Notes are too long");
  const recipeDate = field(input.date, "date", 10) || date;
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(recipeDate) ||
    !Number.isFinite(Date.parse(recipeDate + "T00:00:00Z")) ||
    new Date(recipeDate + "T00:00:00Z").toISOString().slice(0, 10) !== recipeDate
  )
    throw Error("Invalid recipe date");
  if (
    input.servings != null &&
    (typeof input.servings !== "number" ||
      !Number.isFinite(input.servings) ||
      input.servings <= 0 ||
      input.servings > 1000)
  )
    throw Error("Invalid servings");
  if (!Array.isArray(input.ingredients) || input.ingredients.length > 100)
    throw Error("Expected up to 100 ingredients");
  const index = new Map(),
    ops = [],
    rows = [];
  for (const item of ingredients) {
    if (item.deleted) continue;
    for (const name of [item.title, ...(item.aliases || [])])
      if (name) {
        const k = key(name);
        if (!index.has(k)) index.set(k, item);
        else if (index.get(k)?.id !== item.id) index.set(k, null);
      }
  }
  for (const row of input.ingredients) {
    if (!row || typeof row !== "object") throw Error("Invalid ingredient");
    const name = field(row.name, "ingredient name", 200, true),
      amount = field(row.amount, "amount", 100),
      prep = field(row.notes, "ingredient notes", 300),
      k = key(name);
    let item = index.get(k);
    if (index.has(k) && !item) throw Error("Ambiguous ingredient name: " + name);
    if (!item) {
      const ingredientId = uuid();
      item = {
        id: ingredientId,
        type: "ingredient",
        title: name,
        aliases: [],
        tagIds: [],
        hidden: false,
        body: "",
        substitutes: "",
        photos: [],
        richText: false,
        createdAt: stamp,
        updatedAt: stamp,
      };
      index.set(k, item);
      ops.push({ id: ingredientId, value: item, base: null });
    }
    rows.push({ id: uuid(), ingredientId: item.id, amount, notes: prep });
  }
  const recipe = {
    id,
    type: "recipe",
    title,
    category,
    date: recipeDate,
    recipeIngredients: rows,
    method,
    body,
    photos: [],
    richText: false,
    createdAt: stamp,
    updatedAt: stamp,
  };
  if (input.servings != null) recipe.servings = input.servings;
  const cookingIngredients = parseCookingIngredients(input);
  if (cookingIngredients) recipe.cookingIngredients = cookingIngredients;
  ops.push({ id, value: recipe, base: null });
  return ops;
}
// Ingredient manifests are separate from recipe and cover manifests, so old clients ignore them.
export function ingredientCommandId(filename) {
  const match = /^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\.ingredient\.json$/.exec(
    filename,
  );
  return match ? match[1] : null;
}
export function planIngredient(input, filename, { ingredients, recipes, get, stamp }, photo = null) {
  const command = ingredientCommandId(filename);
  if (!command || input?.version !== 1) throw Error("Invalid ingredient command");
  const id = "inbox_ingredient_" + command;
  if (get(id)?.deleted || ingredients.some((item) => item.inboxIngredientCommands?.includes(command)))
    return null;
  const title = field(input.title, "ingredient name", 200, true);
  const names = (item) => [item.title, ...(item.aliases || [])].filter(Boolean).map(key);
  const matches = input.id
    ? ingredients.filter((item) => item.id === input.id)
    : ingredients.filter((item) => names(item).includes(key(title)));
  if (matches.length > 1 || (input.id && matches.length !== 1))
    throw Error("Ingredient target missing or ambiguous");
  const existing = matches[0];
  if (existing?.deleted) throw Error("Ingredient was deleted");
  const record = existing || {
    id,
    type: "ingredient",
    title,
    aliases: [],
    tagIds: [],
    hidden: false,
    body: "",
    substitutes: "",
    photos: [],
    richText: false,
    createdAt: stamp,
    updatedAt: stamp,
  };
  if (get(id) && record.id !== id) throw Error("Ingredient command ID already exists");
  const aliases = input.aliases ?? [];
  if (!Array.isArray(aliases) || aliases.length > 100) throw Error("Invalid aliases");
  const known = new Set(names(record));
  const nextAliases = [...(record.aliases || [])];
  for (const alias of aliases) {
    const value = field(alias, "alias", 200, true);
    if (known.has(key(value))) continue;
    if (
      ingredients.some((item) => item.id !== record.id && !item.deleted && names(item).includes(key(value)))
    )
      throw Error("Alias already belongs to another ingredient: " + value);
    known.add(key(value));
    nextAliases.push(value);
  }
  if (nextAliases.length > 100) throw Error("Too many aliases");
  const description = field(input.description, "description", 20000);
  const substitutes = field(input.substitutes, "substitutes", 10000);
  const next = {
    ...record,
    aliases: nextAliases,
    body: record.body || description,
    substitutes: record.substitutes || substitutes,
    inboxIngredientCommands: [...(record.inboxIngredientCommands || []), command],
    updatedAt: stamp,
  };
  // Recipe relationships are represented by recipe ingredient rows, never a second link table.
  const links = input.recipes ?? [];
  if (!Array.isArray(links) || links.length > 50) throw Error("Invalid recipe links");
  const recipeOps = new Map();
  for (const [index, link] of links.entries()) {
    if (!link || typeof link !== "object") throw Error("Invalid recipe link");
    const name = link.id ? "" : field(link.title, "recipe title", 300, true);
    const found = recipes.filter(
      (r) => !r.deleted && (link.id ? r.id === link.id : key(r.title) === key(name)),
    );
    if (found.length !== 1) throw Error("Recipe missing or ambiguous: " + (name || link.id));
    const recipe = found[0];
    const current = recipeOps.get(recipe.id)?.value || recipe;
    const amount = field(link.amount, "amount", 100);
    const notes = field(link.notes, "preparation notes", 300);
    if ((current.recipeIngredients || []).some((row) => row.ingredientId === record.id)) continue;
    if ((current.recipeIngredients || []).length >= 200) throw Error("Recipe ingredient limit reached");
    recipeOps.set(recipe.id, {
      id: recipe.id,
      base: recipe,
      value: {
        ...current,
        recipeIngredients: [
          ...(current.recipeIngredients || []),
          { id: "inbox_row_" + command + "_" + index, ingredientId: record.id, amount, notes },
        ],
        updatedAt: stamp,
      },
    });
  }
  const manifest = input.photo ? parsePhotoManifest({ ...input.photo, version: 1 }) : null;
  const wantsPhoto = manifest && !record.photos?.length && !record.inboxPhotoImported;
  if (wantsPhoto && !photo) return { photo: manifest, ingredientId: record.id, ops: [] };
  if (wantsPhoto) {
    if (
      !photo?.id ||
      !photo.publicId ||
      !/^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\//.test(photo.url)
    )
      throw Error("Invalid uploaded ingredient photo");
    next.photos = [
      {
        ...photo,
        sourceUrl: manifest.url,
        ...(manifest.credit ? { credit: manifest.credit } : {}),
        ...(manifest.source ? { sourcePage: manifest.source } : {}),
      },
    ];
    next.coverPhotoId = photo.id;
    next.inboxPhotoImported = true;
  }
  return {
    ingredientId: record.id,
    ops: [{ id: record.id, base: existing || null, value: next }, ...recipeOps.values()],
  };
}
export function createRecipeInbox({
  ready,
  ingredients,
  allIngredients = ingredients,
  recipes = () => [],
  get,
  persist,
  date,
  notify,
  uploadPhoto,
  account,
}) {
  const storageKey = "red-ridge-recipe-inbox-read-token-v1";
  let token = "",
    status = "Checking account connection…",
    busy = false,
    enabled = false,
    paused = false,
    generation = 0;
  const device = crypto.randomUUID();
  try {
    token = localStorage.getItem(storageKey) || "";
  } catch {}
  enabled = !!token;
  function update(message) {
    status = message;
    const el = document.querySelector("#recipeInboxStatus");
    if (el) el.textContent = message;
    const syncButton = document.querySelector("#recipeInboxSync");
    if (syncButton) syncButton.hidden = !enabled;
  }
  function clearLocal() {
    token = "";
    try {
      localStorage.removeItem(storageKey);
    } catch {}
  }
  function forget() {
    paused = true;
    generation++;
    enabled = false;
    clearLocal();
    update("Signed out");
  }
  const permissionDenied = (err) =>
    err?.code === "permission-denied" || err?.code === "firestore/permission-denied";
  async function request(path, credential, raw = false) {
    const response = await fetch("https://api.github.com/repos/" + INBOX_REPO + path, {
      headers: {
        Authorization: "Bearer " + credential,
        Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      cache: "no-store",
      redirect: "error",
    });
    if (!response.ok)
      throw Error(
        "GitHub returned " +
          response.status +
          (response.status === 404 ? " (check the private repo, inbox folder and token access)" : ""),
      );
    if (raw) {
      const body = await response.text();
      if (body.length > 160000) throw Error("Recipe file is too large");
      return JSON.parse(body);
    }
    return response.json();
  }
  async function verify(credential) {
    const repo = await request("", credential);
    if (repo.private !== true || repo.full_name?.toLowerCase() !== INBOX_REPO)
      throw Error("Recipe inbox must be the designated private repository");
  }
  // What happened to each file this session: imported files with nothing to do, and failures, which
  // are retried after a while, straight away if the file changes, or on "Sync now".
  const attempts = new Map(),
    RETRY_MS = 15 * 60 * 1000;
  async function sync({ retry = false } = {}) {
    if (retry === true) attempts.clear();
    if (paused || busy || !ready() || !navigator.onLine) return;
    busy = true;
    const runGeneration = generation;
    let credential = "",
      lease = false,
      legacy = false,
      added = 0,
      photosAdded = 0,
      ingredientsAdded = 0,
      errors = [];
    const active = () => !paused && generation === runGeneration && ready();
    let renewedAt = 0;
    const stillOwn = async () => {
      if (!active()) return false;
      if (legacy) return credential === token;
      if (!lease) return false;
      // The claim lasts five minutes, so renewing it once a minute is plenty.
      if (Date.now() - renewedAt < 60000) return true;
      if (!(await account.renew(device, credential))) return false;
      renewedAt = Date.now();
      return active();
    };
    const waiting = (file) => {
      const last = attempts.get(file.name);
      return !!last && last.sha === file.sha && Date.now() < last.until;
    };
    // Only files that still have something to import. Everything else costs no request and no write.
    const wanted = (file, kind) => {
      const name = file.name || "";
      if (file.type !== "file" || waiting(file)) return false;
      if (kind === "recipe") return !!recipeId(name) && !get(recipeId(name));
      if (kind === "steps") {
        const record = stepsRecipeId(name) && get(stepsRecipeId(name));
        return !!record && !record.deleted && !record.cookingIngredients;
      }
      if (kind === "photo") return !!photoRecipeId(name) && canAttachPhoto(get(photoRecipeId(name)));
      const command = ingredientCommandId(name);
      return !!command && !allIngredients().some((item) => item.inboxIngredientCommands?.includes(command));
    };
    const settle = (file) => attempts.set(file.name, { sha: file.sha, until: Infinity, message: "" });
    const failed = (file, err) => {
      const message = file.name + ": " + err.message;
      attempts.set(file.name, { sha: file.sha, until: Date.now() + RETRY_MS, message });
      errors.push(message);
    };
    // Claims the inbox for this device. Returns false when there is nothing more to do.
    const claim = async () => {
      try {
        const result = await account.acquire(device, token);
        if (result.state === "busy") {
          enabled = true;
          clearLocal();
          update("Connected on all devices · another device is syncing");
          return false;
        }
        if (result.state === "disconnected") {
          enabled = false;
          clearLocal();
          update("Not connected · connect once for all devices");
          return false;
        }
        if (result.state !== "acquired") throw Error("Unexpected account connection state");
        lease = true;
        renewedAt = Date.now();
        credential = result.token;
        enabled = true;
        clearLocal();
      } catch (err) {
        if (!permissionDenied(err)) throw err;
        legacy = true;
        credential = token;
        enabled = !!credential;
        if (!credential) {
          update("Account connection unavailable · update Firestore rules");
          return false;
        }
      }
      return true;
    };
    const run = async () => {
      if (!active()) return;
      try {
        credential = (await account.peek()).token;
      } catch (err) {
        if (!permissionDenied(err)) throw err;
      }
      if (credential) {
        enabled = true;
        clearLocal();
      } else if (!(await claim())) return;
      if (!active()) return;
      update("Checking private recipe inbox…");
      await verify(credential);
      const entries = await request("/contents/inbox", credential);
      if (!Array.isArray(entries)) throw Error("Inbox folder not found");
      if (entries.length >= 1000) throw Error("Inbox folder is full; archive processed files");
      const work = entries.some((file) =>
        ["recipe", "steps", "photo", "ingredient"].some((kind) => wanted(file, kind)),
      );
      if (work && !lease && !legacy && !(await claim())) return;
      for (const file of work ? entries : []) {
        if (!wanted(file, "recipe")) continue;
        if (!(await stillOwn())) break;
        try {
          if (file.size > 160000) throw Error("Recipe file is too large");
          const input = await request("/contents/inbox/" + encodeURIComponent(file.name), credential, true);
          if (!(await stillOwn())) break;
          const ops = planRecipe(input, file.name, {
            ingredients: ingredients(),
            get,
            date: date(),
            stamp: new Date().toISOString(),
            uuid: () => crypto.randomUUID(),
          });
          if (!ops.length) {
            settle(file);
            continue;
          }
          await persist(ops, { waitForServer: true });
          added++;
        } catch (err) {
          failed(file, err);
          if (errors.length >= 5) break;
        }
      }

      // Optional step metadata for recipes that were already imported.
      for (const file of entries) {
        if (!work || errors.length >= 5) break;
        if (!wanted(file, "steps")) continue;
        if (!(await stillOwn())) break;
        const id = stepsRecipeId(file.name);
        try {
          if (file.size > 160000) throw Error("Step metadata file is too large");
          const input = await request("/contents/inbox/" + encodeURIComponent(file.name), credential, true);
          if (!(await stillOwn())) break;
          const ops = planCookingIngredients(get(id), input, new Date().toISOString());
          if (ops.length) await persist(ops, { waitForServer: true });
        } catch (err) {
          failed(file, err);
        }
      }

      // Process companions after recipes; older clients ignore these filenames.
      for (const file of entries) {
        if (!work || errors.length >= 5) break;
        if (!wanted(file, "photo")) continue;
        if (!(await stillOwn())) break;
        const id = photoRecipeId(file.name);
        try {
          if (file.size > 160000) throw Error("Photo manifest is too large");
          const manifest = parsePhotoManifest(
            await request("/contents/inbox/" + encodeURIComponent(file.name), credential, true),
          );
          if (!(await stillOwn()) || !canAttachPhoto(get(id))) continue;
          update("Importing cover photo…");
          const photo = await uploadPhoto({
            id: "inbox_cover_" + id.slice("inbox_recipe_".length),
            url: manifest.url,
          });
          if (!(await stillOwn())) break;
          const ops = planCoverPhoto(get(id), photo, manifest, new Date().toISOString());
          if (!ops.length) continue;
          await persist(ops, { waitForServer: true });
          photosAdded++;
        } catch (err) {
          failed(file, err);
        }
      }
      // Ingredient commands run after recipe creation so a new recipe can be linked in the same sync.
      for (const file of entries) {
        if (!work || errors.length >= 5) break;
        if (!wanted(file, "ingredient")) continue;
        if (!(await stillOwn())) break;
        const command = ingredientCommandId(file.name);
        try {
          if (file.size > 160000) throw Error("Ingredient file is too large");
          const input = await request("/contents/inbox/" + encodeURIComponent(file.name), credential, true);
          if (!(await stillOwn())) break;
          const context = () => ({
            ingredients: allIngredients(),
            recipes: recipes(),
            get,
            stamp: new Date().toISOString(),
          });
          let plan = planIngredient(input, file.name, context());
          if (plan?.photo) {
            update("Importing ingredient photo…");
            const photo = await uploadPhoto({
              id: "inbox_ingredient_photo_" + command,
              url: plan.photo.url,
              type: "ingredient",
            });
            if (!(await stillOwn())) break;
            const refreshed = planIngredient(input, file.name, context(), photo);
            if (refreshed && refreshed.ingredientId !== plan.ingredientId)
              throw Error("Ingredient changed during photo upload; retry");
            plan = refreshed;
          }
          if (!plan?.ops.length) {
            settle(file);
            continue;
          }
          await persist(plan.ops, { waitForServer: true });
          ingredientsAdded++;
        } catch (err) {
          failed(file, err);
        }
      }
      if (ingredientsAdded)
        notify(
          ingredientsAdded === 1
            ? "Ingredient update received from ChatGPT"
            : ingredientsAdded + " ingredient updates received from ChatGPT",
        );
      if (photosAdded)
        notify(
          photosAdded === 1 ? "Recipe cover photo received" : photosAdded + " recipe cover photos received",
        );
      if (added)
        notify(added === 1 ? "Recipe received from ChatGPT" : added + " recipes received from ChatGPT");
      if (active() && enabled) {
        const problems = [...attempts.values()].map((item) => item.message).filter(Boolean);
        const summary =
          "Imported " +
          added +
          " recipe" +
          (added === 1 ? "" : "s") +
          ", " +
          photosAdded +
          " cover photo" +
          (photosAdded === 1 ? "" : "s") +
          ", " +
          ingredientsAdded +
          " ingredient update" +
          (ingredientsAdded === 1 ? "" : "s");
        update(
          problems.length
            ? summary + " · " + problems.join(" · ")
            : added || photosAdded || ingredientsAdded
              ? summary + " · Up to date" + (legacy ? " · this device only" : " · all devices")
              : "Up to date · " +
                new Date().toLocaleTimeString() +
                (legacy ? " · this device only (update Firestore rules)" : " · all devices"),
        );
      }
    };
    try {
      if (navigator.locks)
        await navigator.locks.request("red-ridge-recipe-inbox", { ifAvailable: true }, (lock) =>
          lock ? run() : undefined,
        );
      else await run();
    } catch (err) {
      if (!paused && generation === runGeneration) update("Inbox: " + err.message);
    } finally {
      if (lease)
        try {
          await account.release(device);
        } catch {}
      busy = false;
    }
  }
  function mount(host) {
    if (!host) return;
    host.innerHTML =
      '<h2>ChatGPT inbox</h2><p id="recipeInboxStatus" role="status"></p><button class="secondary" id="recipeInboxSync">Sync now</button><details id="recipeInboxSetup"><summary>Connection and setup</summary><p class="small">Imports recipes, ingredients, recipe links and photos from your private GitHub inbox while Red Ridge is open and signed in.</p><p class="small">Repository: snowsences/red-ridge-recipes. Use a fine-grained GitHub token with Contents: read-only for this repository only. Connect once for all your signed-in devices. The read-only token is stored in a private owner-only Firebase settings document, separate from journal data and backups.</p><label>Read-only token <input id="recipeInboxToken" type="password" autocomplete="off" placeholder="github_pat_…"></label><button class="primary" id="recipeInboxConnect">Connect</button><button class="ghost" id="recipeInboxDisconnect">Disconnect all devices</button></details>';
    const input = host.querySelector("#recipeInboxToken"),
      connect = host.querySelector("#recipeInboxConnect");
    update(status);
    connect.onclick = async () => {
      const candidate = input.value.trim();
      if (!candidate.startsWith("github_pat_")) {
        update("Use a fine-grained GitHub token");
        return;
      }
      if (busy) {
        update("Wait for the current sync to finish");
        return;
      }
      connect.disabled = true;
      try {
        await verify(candidate);
        await account.configure(candidate);
        generation++;
        clearLocal();
        enabled = true;
        input.value = "";
        update("Connected on all devices");
        await sync();
      } catch (err) {
        update(
          permissionDenied(err)
            ? "Account connection unavailable · update Firestore rules"
            : "Connection failed: " + err.message,
        );
      } finally {
        connect.disabled = false;
      }
    };
    host.querySelector("#recipeInboxSync").onclick = () => {
      if (!ready()) update("Wait for Red Ridge to finish syncing");
      else sync({ retry: true });
    };
    host.querySelector("#recipeInboxDisconnect").onclick = async () => {
      if (busy) {
        update("Wait for the current sync to finish");
        return;
      }
      try {
        await account.configure("");
        generation++;
        enabled = false;
        clearLocal();
        input.value = "";
        update("Disconnected on all devices");
      } catch (err) {
        update("Could not disconnect account: " + err.message);
      }
    };
  }
  setInterval(() => {
    if (!document.hidden) sync();
  }, 60000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) sync();
  });
  window.addEventListener("online", () => sync());
  return { mount, sync, forget };
}
