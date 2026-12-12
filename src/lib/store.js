/*
 * Local persistence (chrome.storage.local only – never synced, never uploaded).
 *
 * Keys:
 *   settings          → user settings
 *   datasets          → [meta …] newest first
 *   rows:<datasetId>  → [row …]
 *   recipes           → [recipe …]
 */

export const DEFAULT_SETTINGS = {
  delimiter: ',',
  bom: true,
  formulaGuard: true,
  provenance: false,
  delayMs: 1200,
  maxPages: 20,
  maxRows: 50000
};

const local = () => chrome.storage.local;

export async function getSettings() {
  const { settings } = await local().get('settings');
  return Object.assign({}, DEFAULT_SETTINGS, settings || {});
}

export async function setSettings(patch) {
  const next = Object.assign(await getSettings(), patch);
  await local().set({ settings: next });
  return next;
}

/* ---------- datasets ---------- */

export async function listDatasets() {
  const { datasets } = await local().get('datasets');
  return datasets || [];
}

export async function getRows(id) {
  const key = 'rows:' + id;
  const res = await local().get(key);
  return res[key] || [];
}

export async function saveDataset(meta, rows) {
  const list = await listDatasets();
  const i = list.findIndex((d) => d.id === meta.id);
  const m = Object.assign({}, meta, { rowCount: rows.length, updatedAt: Date.now() });
  if (i >= 0) list[i] = m;
  else list.unshift(m);
  await local().set({ datasets: list, ['rows:' + meta.id]: rows });
  return m;
}

export async function renameDataset(id, name) {
  const list = await listDatasets();
  const d = list.find((x) => x.id === id);
  if (d) {
    d.name = name;
    await local().set({ datasets: list });
  }
}

export async function deleteDataset(id) {
  const list = (await listDatasets()).filter((d) => d.id !== id);
  await local().set({ datasets: list });
  await local().remove('rows:' + id);
}

/* ---------- recipes ---------- */

export async function listRecipes() {
  const { recipes } = await local().get('recipes');
  return recipes || [];
}

export async function saveRecipe(recipe) {
  const list = await listRecipes();
  const i = list.findIndex((r) => r.id === recipe.id);
  if (i >= 0) list[i] = recipe;
  else list.unshift(recipe);
  await local().set({ recipes: list });
  return recipe;
}

export async function deleteRecipe(id) {
  await local().set({ recipes: (await listRecipes()).filter((r) => r.id !== id) });
}

/* ---------- housekeeping ---------- */

export async function bytesInUse() {
  return local().getBytesInUse(null);
}

export async function eraseEverything() {
  await local().clear();
}
