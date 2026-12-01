import type { CardSeries } from "./series";

export const HARERUYA_PRICE_SLOTS = ["12:00", "18:00"] as const;
export type HareruyaPriceSlot = (typeof HARERUYA_PRICE_SLOTS)[number];

/** 12時または18時の確認で、買取か販売が変わったときの記録 */
export interface HareruyaPriceChange {
  at: string;
  slot: HareruyaPriceSlot;
  buy: number;
  sell: number;
  prevBuy: number;
  prevSell: number;
}

export interface HareruyaBuyCard {
  id: number;
  title: string;
  buyPrice: number;
  sellPrice: number;
  seriesName: string;
  setName: string;
  collectionNumber: string;
  imageUrl: string | null;
  series: CardSeries | null;
  officialBuyList: boolean;
  lastChangedAt: string | null;
  lastChangeSlot: HareruyaPriceSlot | null;
  lastBuy: number | null;
  lastSell: number | null;
  prevBuy: number | null;
  prevSell: number | null;
  changedOnLastCheck: boolean;
  changedToday: boolean;
}

export interface HareruyaBuyCatalogResponse {
  checkedAt: string | null;
  lastSlot: HareruyaPriceSlot | null;
  cards: HareruyaBuyCard[];
}

export interface HareruyaBuyHistoryResponse {
  id: number;
  title: string;
  imageUrl: string | null;
  setName: string;
  collectionNumber: string;
  buyPrice: number;
  sellPrice: number;
  points: HareruyaPriceChange[];
}
