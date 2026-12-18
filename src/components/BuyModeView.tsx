import { useEffect, useId, useMemo, useRef, useState } from "react";
import { SERIES_OPTIONS } from "../../shared/series";
import type { HareruyaBuyCard } from "../../shared/hareruyaBuyMode";
import { useCardSearch } from "../hooks/useCardSearch";
import { useHareruyaBuyCatalog } from "../hooks/useHareruyaBuyCatalog";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { SearchBar } from "./SearchBar";
import { BuyPriceHistoryModal } from "./BuyPriceHistoryModal";
import { useCardImage } from "../hooks/useCardImage";
import { resolveCardImageProxyUrl } from "../utils/cardImageStore";
import { formatYen } from "../utils/format";
import { SERIES_LABELS } from "../utils/series";
import {
  applyBuyModeFilters,
  BUY_QUICK_FILTERS,
  countActiveBuyFilters,
  matchesBuySpecialFilter,
  DEFAULT_BUY_MODE_FILTER,
  DEFAULT_BUY_SORT,
  isBuyPriceInputInvalid,
  listBuyRarities,
  sortBuyCards,
  splitBuyTileName,
  toBuySearchItem,
  type BuyChangeFilter,
  type BuyModeFilterState,
  type BuySortKey,
  type BuySpecialFilterId,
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
  { key: "type", label: "種類" },
];

export function BuyModeView() {
  const { data, loading, error, reload } = useHareruyaBuyCatalog(true);
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);
  const [filter, setFilter] = useState<BuyModeFilterState>(DEFAULT_BUY_MODE_FILTER);
  const [specialFilter, setSpecialFilter] = useState<BuySpecialFilterId | null>(null);
  const [sort, setSort] = useState(DEFAULT_BUY_SORT);
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selected, setSelected] = useState<HareruyaBuyCard | null>(null);
  const filtersPanelId = useId();
  const cardListRef = useRef<HTMLDivElement>(null);

  const scrollToCardList = () => {
    cardListRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  const cards = data?.cards ?? [];
  const rarityOptions = useMemo(() => listBuyRarities(cards), [cards]);
  const filteredCards = useMemo(() => {
    const conventional = applyBuyModeFilters(cards, filter);
    if (!specialFilter) return conventional;
    return conventional.filter((card) => matchesBuySpecialFilter(card, specialFilter));
  }, [cards, filter, specialFilter]);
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
  }, [debouncedQuery, filter, sort, specialFilter]);

  const totalPages = Math.max(1, Math.ceil(sortedCards.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageCards = sortedCards.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const rangeStart = sortedCards.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(currentPage * PAGE_SIZE, sortedCards.length);
  const priceInputInvalid = isBuyPriceInputInvalid(filter);
  const activeFilterCount = countActiveBuyFilters(filter);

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
        : { key, direction: key === "type" ? "asc" : "desc" },
    );
  };

  return (
    <div className="buy-mode">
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
            suggestionMeta={(item) => `買取 ${formatYen(item.hareruya2)}`}
          />

          <section className="filter-section" aria-label="買取モードの絞り込み">
            <div className="buy-mode__filter-toolbar">
              <p className="filter-panel__result">
                表示 <strong>{sortedCards.length.toLocaleString("ja-JP")}</strong> 件
                <span className="buy-mode__result-total">
                  {" "}
                  / {cards.length.toLocaleString("ja-JP")} 件
                </span>
              </p>
              <div className="buy-mode__filter-actions">
                <button
                  type="button"
                  className="btn btn--secondary btn--compact buy-mode__reload"
                  onClick={() => void reload()}
                  disabled={loading}
                  aria-busy={loading}
                >
                  <span className={loading ? undefined : "is-shown"} aria-hidden={loading}>
                    一覧を再読込
                  </span>
                  <span className={loading ? "is-shown" : undefined} aria-hidden={!loading}>
                    読込中...
                  </span>
                </button>
                <button
                  type="button"
                  className="btn btn--secondary btn--compact"
                  onClick={() => {
                    setFilter(DEFAULT_BUY_MODE_FILTER);
                    setSpecialFilter(null);
                    setSort(DEFAULT_BUY_SORT);
                  }}
                >
                  条件をクリア
                </button>
              </div>
            </div>

            <div className="buy-mode__quick" role="group" aria-label="簡易絞り込み">
              {BUY_QUICK_FILTERS.map((preset) => {
                const selected = specialFilter === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`series-filter__btn${selected ? " series-filter__btn--active" : ""}`}
                    aria-pressed={selected}
                    onClick={() => setSpecialFilter(selected ? null : preset.id)}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              className={`filter-section__toggle${filtersOpen ? " filter-section__toggle--open" : ""}${
                activeFilterCount > 0 ? " filter-section__toggle--active" : ""
              }`}
              onClick={() => setFiltersOpen((open) => !open)}
              aria-expanded={filtersOpen}
              aria-controls={filtersPanelId}
            >
              <span className="filter-section__toggle-label">
                絞り込み
                {activeFilterCount > 0 && (
                  <span className="filter-section__badge">{activeFilterCount}</span>
                )}
              </span>
              <span className="filter-section__toggle-meta">
                {filtersOpen ? "閉じる" : "表示"}
                <span className="filter-section__chevron" aria-hidden="true" />
              </span>
            </button>

            {filtersOpen && (
            <div className="filter-panel" id={filtersPanelId}>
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
              {priceInputInvalid && (
                <p className="price-filter__hint">金額は半角数字で入力してください。</p>
              )}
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
                  className={`series-filter__btn${filter.rarity.length === 0 ? " series-filter__btn--active" : ""}`}
                  onClick={() => setFilter((current) => ({ ...current, rarity: [] }))}
                  aria-pressed={filter.rarity.length === 0}
                >
                  すべて
                </button>
                {rarityOptions.map((rarity) => {
                  const selected = filter.rarity.includes(rarity);
                  return (
                    <button
                      key={rarity}
                      type="button"
                      className={`series-filter__btn${selected ? " series-filter__btn--active" : ""}`}
                      onClick={() =>
                        setFilter((current) => ({
                          ...current,
                          rarity: current.rarity.includes(rarity)
                            ? current.rarity.filter((item) => item !== rarity)
                            : [...current.rarity, rarity],
                        }))
                      }
                      aria-pressed={selected}
                    >
                      {rarity}
                    </button>
                  );
                })}
              </div>
              <p className="price-filter__hint">複数選べます。すべてを押すと解除します。</p>
            </div>
            </div>
            )}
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
              <div className="buy-list__header" ref={cardListRef}>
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
                        scrollToCardList();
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
                        scrollToCardList();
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
  const image = useCardImage(card.title);
  const label = splitBuyTileName(card.title);
  const resolvedUrl = image.state.status === "success" ? image.state.data.imageUrl : null;
  const imageSrc = resolvedUrl ? resolveCardImageProxyUrl(resolvedUrl) : null;
  const imagePending = image.state.status === "loading" || image.state.status === "idle";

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
          />
        ) : imagePending ? null : (
          <span className="buy-tile__image-empty">画像なし</span>
        )}
      </span>
      <span className="buy-tile__name">{label.name}</span>
      {label.pack && <span className="buy-tile__pack">{label.pack}</span>}
      <span className="buy-tile__price">
        <span className="buy-tile__yen">{formatYen(card.buyPrice)}</span>
      </span>
    </button>
  );
}
