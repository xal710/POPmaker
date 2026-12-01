import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import type { HareruyaPriceChange, HareruyaPriceSlot } from "../shared/hareruyaBuyMode";
import { getDataDir } from "./config";
import { getJstParts } from "./dailyRefreshSchedule";
import { loadHareruyaCatalog, type HareruyaCatalogProduct } from "./fetch/hareruyaCatalog";

const STORE_FILENAME = "hareruya_price_history.json";

export interface HareruyaSnapshotRow {
  id: number;
  buyPrice: number;
  sellPrice: number;
}

export interface HareruyaPriceHistoryStore {
  version: 1;
  /** productId -> [buy, sell]。初見の金額は変化としては残さない */
  snapshot: Record<string, [number, number]>;
  changes: Record<string, HareruyaPriceChange[]>;
  lastCheckAt: string | null;
  lastSlot: HareruyaPriceSlot | null;
  /** YYYY-MM-DD -> その日に照合済みの枠 */
  completedSlots: Record<string, HareruyaPriceSlot[]>;
}

export function emptyHareruyaPriceHistoryStore(): HareruyaPriceHistoryStore {
  return {
    version: 1,
    snapshot: {},
    changes: {},
    lastCheckAt: null,
    lastSlot: null,
    completedSlots: {},
  };
}

function isPriceSlot(value: unknown): value is HareruyaPriceSlot {
  return value === "12:00" || value === "18:00";
}

function normalizePrice(value: number): number | null {
  if (!Number.isFinite(value)) return null;
  return Math.round(value);
}

function normalizeRow(row: HareruyaSnapshotRow): { id: number; buy: number; sell: number } | null {
  if (!Number.isInteger(row.id) || row.id <= 0) return null;
  const buy = normalizePrice(row.buyPrice);
  const sell = normalizePrice(row.sellPrice);
  if (buy === null || sell === null) return null;
  return { id: row.id, buy, sell };
}

/**
 * 12:00枠は12:00〜17:59、18:00枠は18:00〜23:59。
 * 枠を過ぎた分は追いかけない。次の成功した照合が、前回スナップショットとの差分を取る。
 */
export function dueHareruyaPriceSlot(
  completedSlots: Record<string, HareruyaPriceSlot[]>,
  now = new Date(),
): HareruyaPriceSlot | null {
  const { dateKey, hour, minute } = getJstParts(now);
  const minutes = hour * 60 + minute;
  const done = new Set(completedSlots[dateKey] ?? []);

  if (minutes >= 12 * 60 && minutes < 18 * 60 && !done.has("12:00")) {
    return "12:00";
  }

  if (minutes >= 18 * 60 && !done.has("18:00")) {
    return "18:00";
  }

  return null;
}

export function seedHareruyaPriceSnapshot(
  store: HareruyaPriceHistoryStore,
  rows: HareruyaSnapshotRow[],
): HareruyaPriceHistoryStore {
  const snapshot = { ...store.snapshot };
  let added = 0;

  for (const row of dedupeRows(rows)) {
    const key = String(row.id);
    if (snapshot[key]) continue;
    snapshot[key] = [row.buy, row.sell];
    added += 1;
  }

  if (added === 0) return store;
  return { ...store, snapshot };
}

export function applyHareruyaPriceSnapshot(
  store: HareruyaPriceHistoryStore,
  rows: HareruyaSnapshotRow[],
  options: { at: string; slot: HareruyaPriceSlot; dateKey: string },
): { store: HareruyaPriceHistoryStore; changedCount: number } {
  const snapshot = { ...store.snapshot };
  const changes = { ...store.changes };
  let changedCount = 0;

  for (const row of dedupeRows(rows)) {
    const key = String(row.id);
    const prev = snapshot[key];
    if (!prev) {
      snapshot[key] = [row.buy, row.sell];
      continue;
    }

    if (prev[0] === row.buy && prev[1] === row.sell) continue;

    const point: HareruyaPriceChange = {
      at: options.at,
      slot: options.slot,
      buy: row.buy,
      sell: row.sell,
      prevBuy: prev[0],
      prevSell: prev[1],
    };
    changes[key] = [...(changes[key] ?? []), point];
    snapshot[key] = [row.buy, row.sell];
    changedCount += 1;
  }

  const completedSlots = { ...store.completedSlots };
  const slots = new Set(completedSlots[options.dateKey] ?? []);
  slots.add(options.slot);
  completedSlots[options.dateKey] = [...slots];

  return {
    changedCount,
    store: {
      ...store,
      snapshot,
      changes,
      lastCheckAt: options.at,
      lastSlot: options.slot,
      completedSlots,
    },
  };
}

function dedupeRows(rows: HareruyaSnapshotRow[]): Array<{ id: number; buy: number; sell: number }> {
  const byId = new Map<number, { id: number; buy: number; sell: number }>();
  for (const row of rows) {
    const normalized = normalizeRow(row);
    if (!normalized) continue;
    byId.set(normalized.id, normalized);
  }
  return [...byId.values()];
}

export function latestHareruyaPriceChange(
  store: HareruyaPriceHistoryStore,
  productId: number,
): HareruyaPriceChange | null {
  const points = store.changes[String(productId)];
  if (!points || points.length === 0) return null;
  return points[points.length - 1] ?? null;
}

export function listHareruyaPriceChanges(
  store: HareruyaPriceHistoryStore,
  productId: number,
): HareruyaPriceChange[] {
  return store.changes[String(productId)] ?? [];
}

let memoryStore: HareruyaPriceHistoryStore | null = null;
let queue: Promise<void> = Promise.resolve();

function getStorePath(): string {
  return resolve(getDataDir(), STORE_FILENAME);
}

function enqueue<T>(task: () => Promise<T> | T): Promise<T> {
  const run = queue.then(task, task);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function parseChange(value: unknown): HareruyaPriceChange | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (typeof record.at !== "string" || !isPriceSlot(record.slot)) return null;
  const buy = normalizePrice(Number(record.buy));
  const sell = normalizePrice(Number(record.sell));
  const prevBuy = normalizePrice(Number(record.prevBuy));
  const prevSell = normalizePrice(Number(record.prevSell));
  if (buy === null || sell === null || prevBuy === null || prevSell === null) return null;
  return { at: record.at, slot: record.slot, buy, sell, prevBuy, prevSell };
}

function parseStore(raw: unknown): HareruyaPriceHistoryStore | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  if (record.version !== 1 || !record.snapshot || typeof record.snapshot !== "object") return null;

  const snapshot: Record<string, [number, number]> = {};
  for (const [key, value] of Object.entries(record.snapshot as Record<string, unknown>)) {
    if (!/^\d+$/.test(key) || !Array.isArray(value) || value.length !== 2) continue;
    const buy = normalizePrice(Number(value[0]));
    const sell = normalizePrice(Number(value[1]));
    if (buy === null || sell === null) continue;
    snapshot[key] = [buy, sell];
  }

  const changes: Record<string, HareruyaPriceChange[]> = {};
  if (record.changes && typeof record.changes === "object") {
    for (const [key, value] of Object.entries(record.changes as Record<string, unknown>)) {
      if (!/^\d+$/.test(key) || !Array.isArray(value)) continue;
      const points = value.map(parseChange).filter((point): point is HareruyaPriceChange => point !== null);
      if (points.length > 0) changes[key] = points;
    }
  }

  const completedSlots: Record<string, HareruyaPriceSlot[]> = {};
  if (record.completedSlots && typeof record.completedSlots === "object") {
    for (const [key, value] of Object.entries(record.completedSlots as Record<string, unknown>)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !Array.isArray(value)) continue;
      const slots = [...new Set(value.filter(isPriceSlot))];
      if (slots.length > 0) completedSlots[key] = slots;
    }
  }

  return {
    version: 1,
    snapshot,
    changes,
    lastCheckAt: typeof record.lastCheckAt === "string" ? record.lastCheckAt : null,
    lastSlot: isPriceSlot(record.lastSlot) ? record.lastSlot : null,
    completedSlots,
  };
}

export function loadHareruyaPriceHistoryStore(): HareruyaPriceHistoryStore {
  if (memoryStore) return memoryStore;

  const path = getStorePath();
  if (!existsSync(path)) {
    memoryStore = emptyHareruyaPriceHistoryStore();
    return memoryStore;
  }

  try {
    const parsed = parseStore(JSON.parse(readFileSync(path, "utf-8")));
    memoryStore = parsed ?? emptyHareruyaPriceHistoryStore();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[hareruya-price] 履歴ファイルを読めませんでした:", message);
    memoryStore = emptyHareruyaPriceHistoryStore();
  }

  return memoryStore;
}

export function saveHareruyaPriceHistoryStore(store: HareruyaPriceHistoryStore): void {
  const path = getStorePath();
  mkdirSync(getDataDir(), { recursive: true });
  const tmp = `${path}.tmp`;
  const json = JSON.stringify(store);
  writeFileSync(tmp, json);
  try {
    renameSync(tmp, path);
  } catch {
    writeFileSync(path, json);
    try {
      unlinkSync(tmp);
    } catch {
      // 一時ファイルが残っても次回の書き込みで上書きする
    }
  }
  memoryStore = store;
}

export function resetHareruyaPriceHistoryMemory(): void {
  memoryStore = null;
}

function productToRow(product: HareruyaCatalogProduct): HareruyaSnapshotRow {
  return {
    id: product.id,
    buyPrice: product.buy_price,
    sellPrice: product.sell_price,
  };
}

export async function captureHareruyaPriceSlot(slot: HareruyaPriceSlot, now = new Date()): Promise<number> {
  const products = await loadHareruyaCatalog({ force: true });
  if (products.length === 0) {
    throw new Error("晴れる屋2の一覧が空です");
  }

  return enqueue(() => {
    const store = loadHareruyaPriceHistoryStore();
    if (dueHareruyaPriceSlot(store.completedSlots, now) !== slot) return 0;

    const applied = applyHareruyaPriceSnapshot(store, products.map(productToRow), {
      at: now.toISOString(),
      slot,
      dateKey: getJstParts(now).dateKey,
    });
    saveHareruyaPriceHistoryStore(applied.store);
    console.log(
      `[hareruya-price] ${getJstParts(now).dateKey} ${slot} 照合完了 変化 ${applied.changedCount.toLocaleString("ja-JP")}件`,
    );
    return applied.changedCount;
  });
}

export async function ensureHareruyaPriceBaseline(): Promise<void> {
  if (Object.keys(loadHareruyaPriceHistoryStore().snapshot).length > 0) return;

  const products = await loadHareruyaCatalog();
  if (products.length === 0) return;

  await enqueue(() => {
    const store = loadHareruyaPriceHistoryStore();
    if (Object.keys(store.snapshot).length > 0) return;
    const seeded = seedHareruyaPriceSnapshot(store, products.map(productToRow));
    saveHareruyaPriceHistoryStore(seeded);
    console.log(
      `[hareruya-price] 基準を記録しました（${Object.keys(seeded.snapshot).length.toLocaleString("ja-JP")}件）`,
    );
  });
}
