import type { HareruyaPriceSlot } from "../shared/hareruyaBuyMode";
import {
  captureHareruyaPriceSlot,
  dueHareruyaPriceSlot,
  ensureHareruyaPriceBaseline,
  loadHareruyaPriceHistoryStore,
} from "./hareruyaPriceHistory";

const CHECK_INTERVAL_MS = 30_000;
const BASELINE_DELAY_MS = 20_000;

let checkTimer: ReturnType<typeof setInterval> | null = null;
let baselineTimer: ReturnType<typeof setTimeout> | null = null;
let running = false;

export function isHareruyaPriceScheduleEnabled(): boolean {
  return process.env.HARERUYA_PRICE_HISTORY !== "0";
}

export async function runHareruyaPriceScheduleCheck(now = new Date()): Promise<HareruyaPriceSlot | null> {
  if (running) return null;

  const slot = dueHareruyaPriceSlot(loadHareruyaPriceHistoryStore().completedSlots, now);
  if (!slot) return null;

  running = true;
  try {
    await captureHareruyaPriceSlot(slot, now);
    return slot;
  } finally {
    running = false;
  }
}

export function startHareruyaPriceSchedule(): () => void {
  if (!isHareruyaPriceScheduleEnabled()) {
    console.log("[hareruya-price] 無効 (HARERUYA_PRICE_HISTORY=0)");
    return () => {};
  }

  if (checkTimer) return stopHareruyaPriceSchedule;

  console.log("[hareruya-price] 開始（毎日 12:00 / 18:00 JST。枠を過ぎた分は追いかけない）");

  void runHareruyaPriceScheduleCheck().catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[hareruya-price] 起動時の照合に失敗:", message);
  });

  baselineTimer = setTimeout(() => {
    void ensureHareruyaPriceBaseline().catch((error) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error("[hareruya-price] 基準の記録に失敗:", message);
    });
  }, BASELINE_DELAY_MS);

  checkTimer = setInterval(() => {
    void runHareruyaPriceScheduleCheck().catch((error) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error("[hareruya-price] 照合に失敗:", message);
    });
  }, CHECK_INTERVAL_MS);

  return stopHareruyaPriceSchedule;
}

export function stopHareruyaPriceSchedule(): void {
  if (checkTimer) {
    clearInterval(checkTimer);
    checkTimer = null;
  }
  if (baselineTimer) {
    clearTimeout(baselineTimer);
    baselineTimer = null;
  }
}
