import type { IncomingMessage, ServerResponse } from "node:http";
import type { Connect } from "vite";

import type {
  HareruyaBuyCard,
  HareruyaBuyCatalogResponse,
  HareruyaBuyHistoryResponse,
} from "../shared/hareruyaBuyMode";
import { isOfficialBuyListVisible } from "../shared/hareruyaBuyListFilter";
import { getJstParts } from "./dailyRefreshSchedule";
import {
  listHareruyaPriceChanges,
  latestHareruyaPriceChange,
  loadHareruyaPriceHistoryStore,
} from "./hareruyaPriceHistory";
import {
  loadHareruyaCatalog,
  mapSeriesNameToCardSeries,
  type HareruyaCatalogProduct,
} from "./fetch/hareruyaCatalog";
import { sendJson } from "./http";

function jstDateKey(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return getJstParts(date).dateKey;
}

function toBuyCard(product: HareruyaCatalogProduct, todayKey: string): HareruyaBuyCard {
  const store = loadHareruyaPriceHistoryStore();
  const last = latestHareruyaPriceChange(store, product.id);
  const changedOnLastCheck = Boolean(store.lastCheckAt && last?.at === store.lastCheckAt);
  const changedToday = Boolean(last && jstDateKey(last.at) === todayKey);

  return {
    id: product.id,
    title: product.title,
    buyPrice: product.buy_price,
    sellPrice: product.sell_price,
    seriesName: product.series_name,
    setName: product.set_name,
    collectionNumber: product.collection_number,
    imageUrl: product.image_url,
    series: mapSeriesNameToCardSeries(product.series_name),
    officialBuyList: isOfficialBuyListVisible({
      buyPrice: product.buy_price,
      sellPrice: product.sell_price,
      seriesName: product.series_name,
    }),
    lastChangedAt: last?.at ?? null,
    lastChangeSlot: last?.slot ?? null,
    lastBuy: last?.buy ?? null,
    lastSell: last?.sell ?? null,
    prevBuy: last?.prevBuy ?? null,
    prevSell: last?.prevSell ?? null,
    changedOnLastCheck,
    changedToday,
  };
}

export async function buildHareruyaBuyCatalog(): Promise<HareruyaBuyCatalogResponse> {
  const products = await loadHareruyaCatalog();
  const store = loadHareruyaPriceHistoryStore();
  const todayKey = getJstParts(new Date()).dateKey;

  return {
    checkedAt: store.lastCheckAt,
    lastSlot: store.lastSlot,
    cards: products.map((product) => toBuyCard(product, todayKey)),
  };
}

export async function buildHareruyaBuyHistory(productId: number): Promise<HareruyaBuyHistoryResponse | null> {
  const products = await loadHareruyaCatalog();
  const product = products.find((entry) => entry.id === productId);
  if (!product) return null;

  return {
    id: product.id,
    title: product.title,
    imageUrl: product.image_url,
    setName: product.set_name,
    collectionNumber: product.collection_number,
    buyPrice: product.buy_price,
    sellPrice: product.sell_price,
    points: listHareruyaPriceChanges(loadHareruyaPriceHistoryStore(), product.id),
  };
}

export function createHareruyaBuyMiddleware(): Connect.NextHandleFunction {
  return async (req: IncomingMessage, res: ServerResponse, next: Connect.NextFunction) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const isBuyApi = url.pathname.startsWith("/api/hareruya-buy/");
    if (!isBuyApi) {
      next();
      return;
    }

    if (req.method !== "GET") {
      sendJson(res, 405, { error: "Method Not Allowed" });
      return;
    }

    try {
      if (url.pathname === "/api/hareruya-buy/catalog") {
        sendJson(res, 200, await buildHareruyaBuyCatalog());
        return;
      }

      const historyMatch = /^\/api\/hareruya-buy\/cards\/(\d+)\/history$/.exec(url.pathname);
      if (historyMatch) {
        const productId = Number(historyMatch[1]);
        const history = await buildHareruyaBuyHistory(productId);
        if (!history) {
          sendJson(res, 404, { error: "カードが見つかりません" });
          return;
        }
        sendJson(res, 200, history);
        return;
      }

      next();
    } catch (error) {
      const message = error instanceof Error ? error.message : "晴れる屋2の買取データの取得に失敗しました";
      sendJson(res, 500, { error: message });
    }
  };
}
