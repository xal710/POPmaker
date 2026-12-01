import { useCallback, useEffect, useState } from "react";
import type { HareruyaBuyCatalogResponse } from "../../shared/hareruyaBuyMode";
import { readApiJson } from "../utils/apiJson";

const CATALOG_URL = "/api/hareruya-buy/catalog";

export function useHareruyaBuyCatalog(enabled: boolean) {
  const [data, setData] = useState<HareruyaBuyCatalogResponse | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(CATALOG_URL, { cache: "no-store" });
      const json = await readApiJson<HareruyaBuyCatalogResponse & { error?: string }>(response);
      if (!response.ok) {
        throw new Error(json.error || "晴れる屋2の一覧を取得できませんでした");
      }
      setData(json);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "晴れる屋2の一覧を取得できませんでした");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void load();
  }, [enabled, load]);

  return { data, loading, error, reload: load };
}
