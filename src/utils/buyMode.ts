import type { HareruyaBuyCard, HareruyaPriceSlot } from "../../shared/hareruyaBuyMode";
import type { ComparisonItem } from "../types";
import { formatHareruyaCardName, formatYen } from "./format";
import type { SeriesFilter } from "./series";

export type BuyChangeFilter = "all" | "latest" | "today";
export type BuySortKey = "buy" | "sell" | "changed";
export type BuySortDirection = "asc" | "desc";

export interface BuySortState {
  key: BuySortKey;
  direction: BuySortDirection;
}

export interface BuyModeFilterState {
  change: BuyChangeFilter;
  buyExact: string;
  sellExact: string;
  series: SeriesFilter;
  officialOnly: boolean;
}

export const DEFAULT_BUY_MODE_FILTER: BuyModeFilterState = {
  change: "all",
  buyExact: "",
  sellExact: "",
  series: "all",
  officialOnly: true,
};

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

export function applyBuyModeFilters(
  cards: HareruyaBuyCard[],
  filter: BuyModeFilterState,
): HareruyaBuyCard[] {
  if (isExactYenInvalid(filter.buyExact) || isExactYenInvalid(filter.sellExact)) return [];

  const buyExact = parseExactYen(filter.buyExact);
  const sellExact = parseExactYen(filter.sellExact);

  return cards.filter((card) => {
    if (filter.officialOnly && !card.officialBuyList) return false;
    if (filter.series !== "all" && card.series !== filter.series) return false;
    if (buyExact !== null && card.buyPrice !== buyExact) return false;
    if (sellExact !== null && card.sellPrice !== sellExact) return false;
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
