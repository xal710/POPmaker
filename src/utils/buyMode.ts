import type { HareruyaBuyCard, HareruyaPriceSlot } from "../../shared/hareruyaBuyMode";
import { extractHareruyaRarityFromTitle, rarityMatches } from "../../shared/hareruyaRarity";
import type { ComparisonItem } from "../types";
import { formatHareruyaCardName, formatYen } from "./format";
import type { CardSeries } from "./series";

export type BuyChangeFilter = "all" | "latest" | "today";
export type BuySortKey = "buy" | "sell" | "changed";
export type BuySortDirection = "asc" | "desc";

export interface BuySortState {
  key: BuySortKey;
  direction: BuySortDirection;
}

export interface BuyModeFilterState {
  change: BuyChangeFilter;
  buyMin: string;
  buyMax: string;
  sellMin: string;
  sellMax: string;
  /** 空なら全シリーズ。選んだものだけを出す */
  series: CardSeries[];
  /** 空なら全レアリティ。選んだものだけを出す */
  rarity: string[];
}

export const DEFAULT_BUY_MODE_FILTER: BuyModeFilterState = {
  change: "all",
  buyMin: "",
  buyMax: "",
  sellMin: "",
  sellMax: "",
  series: [],
  rarity: [],
};

export interface BuyQuickFilter {
  id: string;
  label: string;
  filter: BuyModeFilterState;
}

/** 買取金額の下限・上限、レアリティ、シリーズをまとめて入れる */
export const BUY_QUICK_FILTERS: BuyQuickFilter[] = [
  {
    id: "rr-guarantee",
    label: "RR保証",
    filter: {
      ...DEFAULT_BUY_MODE_FILTER,
      buyMin: "11",
      buyMax: "1000",
      rarity: ["RR"],
      series: ["M", "SV", "S", "SM"],
    },
  },
  {
    id: "single-10",
    label: "シングル10円",
    filter: {
      ...DEFAULT_BUY_MODE_FILTER,
      buyMin: "11",
      buyMax: "100",
      rarity: ["SR"],
      series: ["M"],
    },
  },
];

function sameMembers(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false;
  const values = new Set(left);
  return right.every((item) => values.has(item));
}

export function activeBuyQuickFilterId(filter: BuyModeFilterState): string | null {
  const match = BUY_QUICK_FILTERS.find(
    (preset) =>
      filter.change === preset.filter.change &&
      filter.buyMin === preset.filter.buyMin &&
      filter.buyMax === preset.filter.buyMax &&
      filter.sellMin === preset.filter.sellMin &&
      filter.sellMax === preset.filter.sellMax &&
      sameMembers(filter.series, preset.filter.series) &&
      sameMembers(filter.rarity, preset.filter.rarity),
  );
  return match?.id ?? null;
}

export function cloneBuyQuickFilter(preset: BuyQuickFilter): BuyModeFilterState {
  return {
    ...preset.filter,
    series: [...preset.filter.series],
    rarity: [...preset.filter.rarity],
  };
}

/** 買取モードのボタン順。ここに無い表記は件数の多い順で後ろに足す */
const BUY_RARITY_ORDER = [
  "SAR",
  "MUR",
  "SR",
  "SSR",
  "UR",
  "HR",
  "CSR",
  "CHR",
  "AR",
  "RR",
  "RRR",
  "ACE",
  "TR",
  "K",
  "PR",
  "S",
  "R",
  "U",
  "C",
  "D",
  "PROMO",
  "CP",
  "☆",
  "★H",
  "★★★",
  "◇",
  "-",
  "‐",
  "MA",
  "H",
  "?",
  "P",
  "RGB",
  "BWR",
  "FUR",
];

export function buyCardRarity(card: Pick<HareruyaBuyCard, "title">): string | null {
  return extractHareruyaRarityFromTitle(card.title);
}

export function listBuyRarities(cards: HareruyaBuyCard[]): string[] {
  const counts = new Map<string, number>();
  for (const card of cards) {
    const rarity = buyCardRarity(card);
    if (!rarity) continue;
    counts.set(rarity, (counts.get(rarity) ?? 0) + 1);
  }

  const rank = new Map(BUY_RARITY_ORDER.map((rarity, index) => [rarity, index]));
  return [...counts.keys()].sort((a, b) => {
    const aRank = rank.get(a) ?? BUY_RARITY_ORDER.length;
    const bRank = rank.get(b) ?? BUY_RARITY_ORDER.length;
    if (aRank !== bRank) return aRank - bRank;
    return (counts.get(b) ?? 0) - (counts.get(a) ?? 0);
  });
}

export const DEFAULT_BUY_SORT: BuySortState = {
  key: "buy",
  direction: "desc",
};

export function parseExactYen(value: string): number | null {
  const trimmed = value.trim().replace(/,/g, "").replace(/円/g, "");
  if (!trimmed || !/^\d+$/.test(trimmed)) return null;
  return Number(trimmed);
}

export function isExactYenInvalid(value: string): boolean {
  return value.trim() !== "" && parseExactYen(value) === null;
}

export function isBuyPriceInputInvalid(filter: BuyModeFilterState): boolean {
  return [filter.buyMin, filter.buyMax, filter.sellMin, filter.sellMax].some(isExactYenInvalid);
}

export function countActiveBuyFilters(filter: BuyModeFilterState): number {
  let count = 0;
  if (filter.change !== "all") count += 1;
  if (filter.buyMin.trim() || filter.buyMax.trim()) count += 1;
  if (filter.sellMin.trim() || filter.sellMax.trim()) count += 1;
  if (filter.series.length > 0) count += 1;
  if (filter.rarity.length > 0) count += 1;
  return count;
}

function withinYenRange(value: number, min: number | null, max: number | null): boolean {
  if (min !== null && value < min) return false;
  if (max !== null && value > max) return false;
  return true;
}

export function applyBuyModeFilters(
  cards: HareruyaBuyCard[],
  filter: BuyModeFilterState,
): HareruyaBuyCard[] {
  if (isBuyPriceInputInvalid(filter)) return [];

  const buyMin = parseExactYen(filter.buyMin);
  const buyMax = parseExactYen(filter.buyMax);
  const sellMin = parseExactYen(filter.sellMin);
  const sellMax = parseExactYen(filter.sellMax);

  return cards.filter((card) => {
    if (filter.series.length > 0 && (!card.series || !filter.series.includes(card.series))) return false;
    if (
      filter.rarity.length > 0 &&
      !filter.rarity.some((rarity) => rarityMatches(buyCardRarity(card), rarity))
    ) {
      return false;
    }
    if (!withinYenRange(card.buyPrice, buyMin, buyMax)) return false;
    if (!withinYenRange(card.sellPrice, sellMin, sellMax)) return false;
    if (filter.change === "latest" && !card.changedOnLastCheck) return false;
    if (filter.change === "today" && !card.changedToday) return false;
    return true;
  });
}

export function sortBuyCards(cards: HareruyaBuyCard[], sort: BuySortState): HareruyaBuyCard[] {
  const direction = sort.direction === "asc" ? 1 : -1;
  const copy = [...cards];

  copy.sort((a, b) => {
    if (sort.key === "buy") return (a.buyPrice - b.buyPrice) * direction;
    if (sort.key === "sell") return (a.sellPrice - b.sellPrice) * direction;

    const aTime = a.lastChangedAt ? Date.parse(a.lastChangedAt) : Number.NaN;
    const bTime = b.lastChangedAt ? Date.parse(b.lastChangedAt) : Number.NaN;
    const aMissing = Number.isNaN(aTime);
    const bMissing = Number.isNaN(bTime);
    if (aMissing && bMissing) return b.buyPrice - a.buyPrice;
    if (aMissing) return 1;
    if (bMissing) return -1;
    return (aTime - bTime) * direction;
  });

  return copy;
}

export function toBuySearchItem(card: HareruyaBuyCard): ComparisonItem {
  return {
    id: card.id,
    name: card.title,
    hareruya2: card.buyPrice,
    cardrush: null,
    diff: null,
    matched: true,
    series: card.series ?? undefined,
    hareruyaSellPrice: card.sellPrice,
    hareruyaSeriesName: card.seriesName,
    hareruyaProductId: card.id,
    officialBuyListVisible: card.officialBuyList,
  };
}

export function formatPriceTransition(prev: number, next: number): string {
  const delta = next - prev;
  if (delta === 0) return `${formatYen(next)}（変化なし）`;
  const arrow = delta > 0 ? "▲" : "▼";
  return `${formatYen(prev)}→${formatYen(next)} ${arrow}${formatYen(Math.abs(delta))}`;
}

export function formatCheckLabel(at: string, slot: HareruyaPriceSlot | null): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return slot ?? "—";
  const when = date.toLocaleString("ja-JP", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  return slot ? `${when}（${slot}枠）` : when;
}

export function formatCheckAxis(at: string): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("ja-JP", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** ポスターと同じ並び用。名前と [パック] を分ける */
export function splitBuyTileName(title: string): { name: string; pack: string } {
  const formatted = formatHareruyaCardName(title);
  const match = /^(.*?)(\[[^\]]+\])\s*$/.exec(formatted);
  if (!match?.[1]) return { name: formatted, pack: "" };
  return { name: match[1].trim(), pack: match[2] ?? "" };
}

export function cardSubtitle(card: Pick<HareruyaBuyCard, "setName" | "collectionNumber">): string {
  const number = card.collectionNumber.trim();
  return [card.setName.trim(), number && number !== "-" ? number : ""]
    .filter((part) => part.length > 0)
    .join(" / ");
}
