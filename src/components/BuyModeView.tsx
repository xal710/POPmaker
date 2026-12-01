import { useEffect, useMemo, useState } from "react";
import { SERIES_OPTIONS } from "../../shared/series";
import type { HareruyaBuyCard } from "../../shared/hareruyaBuyMode";
import { useCardSearch } from "../hooks/useCardSearch";
import { useHareruyaBuyCatalog } from "../hooks/useHareruyaBuyCatalog";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { SearchBar } from "./SearchBar";
import { BuyPriceHistoryModal } from "./BuyPriceHistoryModal";
import { resolveCardImageProxyUrl } from "../utils/cardImageStore";
import { formatYen } from "../utils/format";
import { SERIES_LABELS } from "../utils/series";
import {
  applyBuyModeFilters,
  DEFAULT_BUY_MODE_FILTER,
  DEFAULT_BUY_SORT,
  formatCheckLabel,
  formatPriceTransition,
  isBuyPriceInputInvalid,
  listBuyRarities,
  sortBuyCards,
  splitBuyTileName,
  toBuySearchItem,
  type BuyChangeFilter,
  type BuyModeFilterState,
  type BuySortKey,
} from "../utils/buyMode";

const PAGE_SIZE = 100;
const SEARCH_DEBOUNCE_MS = 300;

const CHANGE_OPTIONS: { value: BuyChangeFilter; label: string }[] = [
  { value: "all", label: "すべて" },
  { value: "latest", label: "直近の確認で変化" },
  { value: "today", label: "今日変化" },
];

const SORT_OPTIONS: { key: BuySortKey; label: string }[] = [
  { key: "buy", label: "買取" },
  { key: "sell", label: "販売" },
  { key: "changed", label: "変化日時" },
];

export function BuyModeView() {
  const { data, loading, error, reload } = useHareruyaBuyCatalog(true);
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);
  const [filter, setFilter] = useState<BuyModeFilterState>(DEFAULT_BUY_MODE_FILTER);
  const [sort, setSort] = useState(DEFAULT_BUY_SORT);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<HareruyaBuyCard | null>(null);

  const cards = data?.cards ?? [];
  const rarityOptions = useMemo(() => listBuyRarities(cards), [cards]);
  const filteredCards = useMemo(() => applyBuyModeFilters(cards, filter), [cards, filter]);
  const searchItems = useMemo(() => filteredCards.map(toBuySearchItem), [filteredCards]);
  const { results, suggestions, isSearching, resultCount, isSearchPending } = useCardSearch(
    searchItems,
    debouncedQuery,
  );

  const cardById = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards]);
  const searchedCards = useMemo(() => {
    if (!isSearching) return filteredCards;
    return results.flatMap((item) => {
      const card = cardById.get(item.id);
      return card ? [card] : [];
    });
  }, [isSearching, filteredCards, results, cardById]);
  const sortedCards = useMemo(() => sortBuyCards(searchedCards, sort), [searchedCards, sort]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery, filter, sort]);

  const totalPages = Math.max(1, Math.ceil(sortedCards.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageCards = sortedCards.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const rangeStart = sortedCards.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(currentPage * PAGE_SIZE, sortedCards.length);
  const priceInputInvalid = isBuyPriceInputInvalid(filter);

  const handleChangeFilter = (value: BuyChangeFilter) => {
    setFilter((current) => ({ ...current, change: value }));
    if (value !== "all") {
      setSort({ key: "changed", direction: "desc" });
    }
  };

  const handleSort = (key: BuySortKey) => {
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === "desc" ? "asc" : "desc" }
        : { key, direction: key === "changed" ? "desc" : "desc" },
    );
  };

  return (
    <div className="buy-mode">
      <p className="buy-mode__note">
        晴れる屋2のカードだけを検索します。金額の変化は毎日12:00と18:00に確認し、変わったときだけ記録します。
        {data?.checkedAt ? (
          <>
            {" "}
            最終確認は {formatCheckLabel(data.checkedAt, data.lastSlot)} です。
          </>
        ) : (
          <> 最初の確認では基準を作るだけで、変化の一覧は次の回から出ます。</>
        )}
      </p>

      {error && (
        <div className="alert alert--error" role="alert">
          {error}
        </div>
      )}

      {loading && cards.length === 0 ? (
        <div className="loading-state">
          <div className="loading-spinner" aria-hidden="true" />
          <p>晴れる屋2の一覧を読み込んでいます...</p>
        </div>
      ) : (
        <>
          <SearchBar
            query={query}
            onQueryChange={setQuery}
            suggestions={suggestions}
            isSearching={isSearching || query.trim() !== debouncedQuery.trim()}
            isSearchPending={isSearchPending || query.trim() !== debouncedQuery.trim()}
            resultCount={resultCount}
            totalCount={filteredCards.length}
            onSelectItem={(item) => {
              const card = cardById.get(item.id);
              if (card) setSelected(card);
            }}
            suggestionMeta={(item) =>
              `買取 ${formatYen(item.hareruya2)} / 販売 ${formatYen(item.hareruyaSellPrice ?? 0)}`
            }
          />

          <section className="buy-mode__filters" aria-label="買取モードの絞り込み">
            <div className="filter-panel__header">
              <p className="filter-panel__result">
                表示 <strong>{sortedCards.length.toLocaleString("ja-JP")}</strong> 件
                <span className="buy-mode__result-total">
                  {" "}
                  / {cards.length.toLocaleString("ja-JP")} 件
                </span>
              </p>
              <div className="buy-mode__filter-actions">
                <button type="button" className="btn btn--secondary btn--compact" onClick={() => void reload()} disabled={loading}>
                  {loading ? "読込中..." : "一覧を再読込"}
                </button>
                <button
                  type="button"
                  className="btn btn--secondary btn--compact"
                  onClick={() => {
                    setFilter(DEFAULT_BUY_MODE_FILTER);
                    setSort(DEFAULT_BUY_SORT);
                  }}
                >
                  条件をクリア
                </button>
              </div>
            </div>

            <div className="buy-mode__filter-block">
              <p className="filter-panel__title">金額の変化</p>
              <div className="series-filter__buttons">
                {CHANGE_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`series-filter__btn${filter.change === option.value ? " series-filter__btn--active" : ""}`}
                    onClick={() => handleChangeFilter(option.value)}
                    aria-pressed={filter.change === option.value}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="buy-mode__filter-block">
              <p className="filter-panel__title">金額がちょうどこの円</p>
              <div className="buy-mode__exact">
                <label className="price-filter__field">
                  買取金額
                  <input
                    inputMode="numeric"
                    value={filter.buyExact}
                    placeholder="例: 1000"
                    onChange={(event) => setFilter((current) => ({ ...current, buyExact: event.target.value }))}
                  />
                </label>
                <label className="price-filter__field">
                  販売金額
                  <input
                    inputMode="numeric"
                    value={filter.sellExact}
                    placeholder="例: 5000"
                    onChange={(event) => setFilter((current) => ({ ...current, sellExact: event.target.value }))}
                  />
                </label>
              </div>
              {priceInputInvalid && (
                <p className="price-filter__hint">金額は半角数字で入力してください。</p>
              )}
            </div>

            <div className="buy-mode__filter-block">
              <p className="filter-panel__title">金額帯</p>
              <div className="price-filter__ranges">
                <div className="price-filter__range">
                  <p className="price-filter__range-label">買取金額</p>
                  <div className="price-filter__range-inputs">
                    <label className="price-filter__field">
                      下限
                      <input
                        inputMode="numeric"
                        value={filter.buyMin}
                        placeholder="例: 1000"
                        onChange={(event) => setFilter((current) => ({ ...current, buyMin: event.target.value }))}
                      />
                    </label>
                    <label className="price-filter__field">
                      上限
                      <input
                        inputMode="numeric"
                        value={filter.buyMax}
                        placeholder="例: 5000"
                        onChange={(event) => setFilter((current) => ({ ...current, buyMax: event.target.value }))}
                      />
                    </label>
                  </div>
                </div>
                <div className="price-filter__range">
                  <p className="price-filter__range-label">販売金額</p>
                  <div className="price-filter__range-inputs">
                    <label className="price-filter__field">
                      下限
                      <input
                        inputMode="numeric"
                        value={filter.sellMin}
                        placeholder="例: 1000"
                        onChange={(event) => setFilter((current) => ({ ...current, sellMin: event.target.value }))}
                      />
                    </label>
                    <label className="price-filter__field">
                      上限
                      <input
                        inputMode="numeric"
                        value={filter.sellMax}
                        placeholder="例: 10000"
                        onChange={(event) => setFilter((current) => ({ ...current, sellMax: event.target.value }))}
                      />
                    </label>
                  </div>
                </div>
              </div>
              <p className="price-filter__hint">空欄は制限なしです。下限以上、上限以下のカードを出します。</p>
            </div>

            <div className="buy-mode__filter-block">
              <p className="filter-panel__title">シリーズ</p>
              <div className="series-filter__buttons" role="group" aria-label="シリーズ">
                <button
                  type="button"
                  className={`series-filter__btn${filter.series.length === 0 ? " series-filter__btn--active" : ""}`}
                  onClick={() => setFilter((current) => ({ ...current, series: [] }))}
                  aria-pressed={filter.series.length === 0}
                >
                  すべて
                </button>
                {SERIES_OPTIONS.map((series) => {
                  const selected = filter.series.includes(series);
                  return (
                    <button
                      key={series}
                      type="button"
                      className={`series-filter__btn${selected ? " series-filter__btn--active" : ""}`}
                      onClick={() =>
                        setFilter((current) => ({
                          ...current,
                          series: current.series.includes(series)
                            ? current.series.filter((item) => item !== series)
                            : [...current.series, series],
                        }))
                      }
                      aria-pressed={selected}
                    >
                      {SERIES_LABELS[series]}
                    </button>
                  );
                })}
              </div>
              <p className="price-filter__hint">複数選べます。すべてを押すと解除します。</p>
            </div>

            <div className="buy-mode__filter-block">
              <p className="filter-panel__title">レアリティ</p>
              <div className="series-filter__buttons" role="group" aria-label="レアリティ">
                <button
                  type="button"
                  className={`series-filter__btn${filter.rarity === "all" ? " series-filter__btn--active" : ""}`}
                  onClick={() => setFilter((current) => ({ ...current, rarity: "all" }))}
                  aria-pressed={filter.rarity === "all"}
                >
                  すべて
                </button>
                {rarityOptions.map((rarity) => (
                  <button
                    key={rarity}
                    type="button"
                    className={`series-filter__btn${filter.rarity === rarity ? " series-filter__btn--active" : ""}`}
                    onClick={() => setFilter((current) => ({ ...current, rarity }))}
                    aria-pressed={filter.rarity === rarity}
                  >
                    {rarity}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {sortedCards.length === 0 ? (
            <div className="empty-state">
              <p>
                {isSearching
                  ? `「${query}」に一致するカードが見つかりません`
                  : filter.change !== "all" && !data?.checkedAt
                    ? "金額の変化は、次の12:00または18:00の確認から一覧に出ます"
                    : "条件に一致するカードがありません"}
              </p>
            </div>
          ) : (
            <section className="buy-list" aria-label="晴れる屋2のカード一覧">
              <div className="buy-list__header">
                <span>カード</span>
                <div className="comparison-list__sort" role="group" aria-label="並べ替え">
                  {SORT_OPTIONS.map((option) => {
                    const active = sort.key === option.key;
                    const arrow = active ? (sort.direction === "desc" ? " ↓" : " ↑") : "";
                    return (
                      <button
                        key={option.key}
                        type="button"
                        className={`comparison-list__sort-btn${active ? " comparison-list__sort-btn--active" : ""}`}
                        onClick={() => handleSort(option.key)}
                        aria-pressed={active}
                      >
                        {option.label}
                        {arrow}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="buy-list__body">
                {pageCards.map((card) => (
                  <BuyTile key={card.id} card={card} onSelect={setSelected} />
                ))}
              </div>
              {totalPages > 1 && (
                <nav className="comparison-list__pagination" aria-label="ページ送り">
                  <p className="comparison-list__page-info">
                    {rangeStart.toLocaleString("ja-JP")}〜{rangeEnd.toLocaleString("ja-JP")}件
                    <span className="comparison-list__page-total">
                      {" "}
                      / 全{sortedCards.length.toLocaleString("ja-JP")}件
                    </span>
                  </p>
                  <div className="comparison-list__page-controls">
                    <button
                      type="button"
                      className="btn btn--secondary btn--compact"
                      onClick={() => {
                        setPage((current) => Math.max(1, current - 1));
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      disabled={currentPage <= 1}
                    >
                      前へ
                    </button>
                    <span className="comparison-list__page-current">
                      {currentPage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      className="btn btn--secondary btn--compact"
                      onClick={() => {
                        setPage((current) => Math.min(totalPages, current + 1));
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      disabled={currentPage >= totalPages}
                    >
                      次へ
                    </button>
                  </div>
                </nav>
              )}
            </section>
          )}
        </>
      )}

      <BuyPriceHistoryModal card={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

function BuyTile({ card, onSelect }: { card: HareruyaBuyCard; onSelect: (card: HareruyaBuyCard) => void }) {
  const [imageFailed, setImageFailed] = useState(false);
  const label = splitBuyTileName(card.title);
  const imageSrc = imageFailed ? null : resolveCardImageProxyUrl(card.imageUrl);
  const hasChange =
    card.prevBuy !== null &&
    card.prevSell !== null &&
    card.lastBuy !== null &&
    card.lastSell !== null &&
    card.lastChangedAt !== null;

  return (
    <button type="button" className="buy-tile" onClick={() => onSelect(card)}>
      <span className="buy-tile__image-wrap">
        {imageSrc ? (
          <img
            className="buy-tile__image"
            src={imageSrc}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <span className="buy-tile__image-empty">画像なし</span>
        )}
      </span>
      <span className="buy-tile__name">{label.name}</span>
      {label.pack && <span className="buy-tile__pack">{label.pack}</span>}
      <span className="buy-tile__price">
        <span className="buy-tile__yen">{formatYen(card.buyPrice)}</span>
        <span className="buy-tile__yen-label">買取</span>
      </span>
      <span className="buy-tile__sell">販売 {formatYen(card.sellPrice)}</span>
      {hasChange && card.lastChangedAt && card.prevBuy !== null && card.lastBuy !== null && card.prevSell !== null && card.lastSell !== null && (
        <span className={`buy-tile__change${card.changedOnLastCheck ? " buy-tile__change--latest" : ""}`}>
          {formatCheckLabel(card.lastChangedAt, card.lastChangeSlot)}
          <span>買取 {formatPriceTransition(card.prevBuy, card.lastBuy)}</span>
          <span>販売 {formatPriceTransition(card.prevSell, card.lastSell)}</span>
        </span>
      )}
    </button>
  );
}
