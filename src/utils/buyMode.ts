import type { HareruyaBuyCard, HareruyaPriceSlot } from "../../shared/hareruyaBuyMode";
import { extractHareruyaRarityFromTitle, rarityMatches } from "../../shared/hareruyaRarity";
import type { ComparisonItem } from "../types";
import { formatHareruyaCardName, formatYen } from "./format";
import type { CardSeries } from "./series";

export type BuyChangeFilter = "all" | "latest" | "today";
export type BuySortKey = "buy" | "sell" | "changed" | "type";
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

export type BuySpecialFilterId = "rr-guarantee" | "single-10";

export const BUY_QUICK_FILTERS: { id: BuySpecialFilterId; label: string }[] = [
  { id: "rr-guarantee", label: "RR保証" },
  { id: "single-10", label: "シングル10円" },
];

const SPEC_EXCLUSIONS = ["SSR仕様", "SR仕様", "UR仕様"];
const SINGLE_10_CATEGORIES = ["ポケモンのどうぐ", "スタジアム", "エネルギー", "グッズ"];
const RR_FAMILY_PATTERN =
  /(?:VMAX|VSTAR|GX|EX|ex|V)\(\s*D\s*\)|(?:VMAX|VSTAR|EX|ex|V)\(\s*-\s*\)/;

function normalizeBuyTitle(title: string): string {
  return title
    .normalize("NFKC")
    .replace(/[\u002D\u2010\u2011\u2012\u2013\u2014\u2015\u2212\uFF0D]/g, "-");
}

function bracketTokens(title: string): string[] {
  const tokens: string[] = [];
  for (const match of title.matchAll(/\(([^)]*)\)|\{([^}]*)\}/g)) {
    tokens.push((match[1] ?? match[2] ?? "").trim());
  }
  return tokens;
}

function isRrBracketToken(token: string): boolean {
  const value = token.toUpperCase();
  return value === "RR" || value === "RRR" || value === "RR仕様" || value === "RRR仕様";
}

export function isRrGuaranteeTitle(title: string): boolean {
  const name = normalizeBuyTitle(title);
  if (SPEC_EXCLUSIONS.some((label) => name.includes(label))) return false;
  if (RR_FAMILY_PATTERN.test(name)) return true;
  if (name.includes("RR仕様")) return true;
  return bracketTokens(name).some(isRrBracketToken);
}

export function isSingle10Title(title: string): boolean {
  const name = normalizeBuyTitle(title);
  if (!SINGLE_10_CATEGORIES.some((label) => name.includes(label))) return false;
  return bracketTokens(name).some((token) => token.toUpperCase() === "SR");
}

export function matchesBuySpecialFilter(card: HareruyaBuyCard, id: BuySpecialFilterId): boolean {
  if (id === "rr-guarantee") return isRrGuaranteeTitle(card.title);
  return isSingle10Title(card.title);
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

/** {} 内の種類。この並びが昇順 */
const BUY_TYPE_ORDER = [
  "草",
  "炎",
  "水",
  "雷",
  "超",
  "闘",
  "悪",
  "鋼",
  "龍",
  "フェアリー",
  "無",
  "グッズ",
  "サポート",
  "スタジアム",
  "エネルギー",
] as const;

const BUY_TYPE_ALIASES: Record<string, (typeof BUY_TYPE_ORDER)[number]> = {
  ドラゴン: "龍",
  無色: "無",
  サポーター: "サポート",
};

/** `(` より前を同じ名前としてまとめる */
function buyCardNameKey(title: string): string {
  const name = title.normalize("NFKC");
  const index = name.indexOf("(");
  return (index >= 0 ? name.slice(0, index) : name).trim();
}

function compareBuyCardNames(a: HareruyaBuyCard, b: HareruyaBuyCard): number {
  return buyCardNameKey(a.title).localeCompare(buyCardNameKey(b.title), "ja");
}

function buyCardTypeRank(title: string): number {
  const name = title.normalize("NFKC");
  let best: number = BUY_TYPE_ORDER.length;
  for (const match of name.matchAll(/\{([^}]*)\}/g)) {
    const token = match[1].trim();
    if (!token) continue;
    const alias = BUY_TYPE_ALIASES[token];
    const label = alias ?? (token.includes("エネルギー") ? "エネルギー" : token);
    const rank = BUY_TYPE_ORDER.indexOf(label as (typeof BUY_TYPE_ORDER)[number]);
    if (rank >= 0 && rank < best) best = rank;
  }
  return best;
}

export function sortBuyCards(cards: HareruyaBuyCard[], sort: BuySortState): HareruyaBuyCard[] {
  const direction = sort.direction === "asc" ? 1 : -1;
  const copy = [...cards];

  copy.sort((a, b) => {
    if (sort.key === "buy" || sort.key === "sell") {
      const price = sort.key === "buy" ? a.buyPrice - b.buyPrice : a.sellPrice - b.sellPrice;
      return price * direction || compareBuyCardNames(a, b) || a.title.localeCompare(b.title, "ja");
    }
    if (sort.key === "type") {
      const aRank = buyCardTypeRank(a.title);
      const bRank = buyCardTypeRank(b.title);
      const unknown = BUY_TYPE_ORDER.length;
      if (aRank !== bRank) {
        if (aRank === unknown) return 1;
        if (bRank === unknown) return -1;
        return (aRank - bRank) * direction;
      }
      return compareBuyCardNames(a, b) || b.buyPrice - a.buyPrice || a.title.localeCompare(b.title, "ja");
    }

    const aTime = a.lastChangedAt ? Date.parse(a.lastChangedAt) : Number.NaN;
    const bTime = b.lastChangedAt ? Date.parse(b.lastChangedAt) : Number.NaN;
    const aMissing = Number.isNaN(aTime);
    const bMissing = Number.isNaN(bTime);
    if (aMissing && bMissing) return compareBuyCardNames(a, b) || b.buyPrice - a.buyPrice;
    if (aMissing) return 1;
    if (bMissing) return -1;
    return (aTime - bTime) * direction || compareBuyCardNames(a, b) || b.buyPrice - a.buyPrice;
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
