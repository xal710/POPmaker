import {
  formatBuyListDateMmDd,
  HARERUYA_BUY_LIST_PAGES,
} from "../../shared/hareruyaBuyListPages";
import { formatDateTime } from "../utils/format";

export type AppView = "tool" | "buy" | "popPlacement" | "tweetHistory" | "admin";

interface HeaderProps {
  itemCount: number;
  lastFetchedAt: Date | null;
  loading: boolean;
  refreshing: boolean;
  progressMessage?: string | null;
  onRefresh: () => void;
  isFiltered?: boolean;
  dataDate?: string | null;
  updatedAt?: string | null;
  dataSource?: "excel" | "json" | "web";
  hareruyaBuyListUpdatedAt?: Partial<Record<string, string>>;
  view?: AppView;
  onNavigate?: (view: AppView) => void;
  canUsePopPlacement?: boolean;
  showPopPlacementNav?: boolean;
  showTweetHistoryNav?: boolean;
  showExcelExport?: boolean;
  onExportExcel?: () => void;
  exportingExcel?: boolean;
  isAdministrator?: boolean;
  onOpenAdmin?: () => void;
  onLogout?: () => void;
  internalComparisonMode?: boolean;
  showCardrushSellStats?: boolean;
  cardrushSellProcessed?: number;
  cardrushSellTotal?: number;
  cardrushSellWithPrice?: number;
}

function formatDataDate(value: string | null | undefined): string {
  if (!value) return "—";
  if (value.length === 8) {
    return `${value.slice(0, 4)}/${value.slice(4, 6)}/${value.slice(6, 8)}`;
  }
  return value;
}

function formatServerUpdatedDate(
  updatedAt: string | null | undefined,
  dataDate: string | null | undefined,
): string {
  if (updatedAt) {
    const date = new Date(updatedAt);
    if (!Number.isNaN(date.getTime())) {
      return formatDateTime(date);
    }
  }

  return formatDataDate(dataDate);
}

function updatedDateHint(source: HeaderProps["dataSource"]): string {
  if (source === "excel") {
    return "Excelの価格シート名に含まれる日付（例: 20260616_晴れる屋）";
  }
  return "サーバー上の比較データが最後に更新された日時（「最新価格を取得」成功時）";
}

function getHeaderTitle(view: AppView): string {
  if (view === "admin") return "管理者ツール";
  if (view === "buy") return "買取モード";
  if (view === "popPlacement") return "POP配置登録";
  if (view === "tweetHistory") return "POP投稿履歴";
  return "買取価格比較 POP作成ツール";
}

function getHeaderEyebrow(view: AppView): string {
  if (view === "buy") return "晴れる屋2";
  return "晴れる屋2 × カードラッシュ";
}

export function Header({
  itemCount,
  lastFetchedAt,
  loading,
  refreshing,
  progressMessage,
  onRefresh,
  isFiltered = false,
  dataDate,
  updatedAt,
  dataSource,
  hareruyaBuyListUpdatedAt,
  view = "tool",
  onNavigate,
  canUsePopPlacement = false,
  showPopPlacementNav = canUsePopPlacement,
  showTweetHistoryNav = true,
  showExcelExport = false,
  onExportExcel,
  exportingExcel = false,
  isAdministrator = false,
  onOpenAdmin,
  onLogout,
  internalComparisonMode = false,
  showCardrushSellStats = false,
  cardrushSellProcessed = 0,
  cardrushSellTotal = 0,
  cardrushSellWithPrice = 0,
}: HeaderProps) {
  const busy = loading || refreshing;
  const isToolView = view === "tool";
  const isAdminView = view === "admin";

  return (
    <header className="app-header">
      <div className="app-header__top">
        <div>
          <p className="app-header__eyebrow">{getHeaderEyebrow(view)}</p>
          <h1 className="app-header__title">{getHeaderTitle(view)}</h1>
        </div>
        <div className="app-header__actions">
          {isAdministrator && onOpenAdmin && isToolView && (
            <button
              type="button"
              className="btn btn--secondary"
              onClick={onOpenAdmin}
              disabled={busy}
            >
              管理者ツール
            </button>
          )}
          {onNavigate && isToolView && (
            <>
              <button type="button" className="btn btn--secondary" onClick={() => onNavigate("buy")}>
                買取モード
              </button>
              {showPopPlacementNav && (
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => onNavigate("popPlacement")}
                  disabled={busy}
                >
                  POP配置
                </button>
              )}
              {onLogout && (
                <button type="button" className="btn btn--logout" onClick={onLogout}>
                  ログアウト
                </button>
              )}
              {showTweetHistoryNav && (
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => onNavigate("tweetHistory")}
                  disabled={busy}
                >
                  ツイート履歴
                </button>
              )}
              {showExcelExport && onExportExcel && (
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={onExportExcel}
                  disabled={busy || exportingExcel}
                >
                  {exportingExcel ? "エクスポート中..." : "Excelエクスポート"}
                </button>
              )}
            </>
          )}
          {onNavigate && !isToolView && (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => onNavigate("tool")}
            >
              {isAdminView ? "POP作成ツールに戻る" : "POP作成ツール"}
            </button>
          )}
          {isToolView && (
            <button
              type="button"
              className="btn btn--primary"
              onClick={onRefresh}
              disabled={busy}
            >
              {refreshing ? "更新中..." : "最新価格を取得"}
            </button>
          )}
        </div>
      </div>

      {isToolView && (
        <>
          {progressMessage && (
            <p className="app-header__progress" role="status">
              {progressMessage}
            </p>
          )}

          <div className="app-header__meta">
            <span className="meta-pill">
              {isFiltered ? "検索結果" : "件数"}: <strong>{itemCount.toLocaleString("ja-JP")}</strong> 件
            </span>
            {internalComparisonMode ? (
              <span className="meta-pill meta-pill--internal" title="取得データ全件を表示中">
                表示: <strong>内部データ比較</strong>
              </span>
            ) : (
              <span className="meta-pill meta-pill--buylist" title="晴れる屋2公式買取リストと同じ条件">
                表示: <strong>買取リスト</strong>
              </span>
            )}
            <span className="meta-pill" title={updatedDateHint(dataSource)}>
              更新日: <strong>{formatServerUpdatedDate(updatedAt, dataDate)}</strong>
            </span>
            <span className="meta-pill" title="この端末が比較データを読み込んだ日時">
              読込: <strong>{lastFetchedAt ? formatDateTime(lastFetchedAt) : "—"}</strong>
            </span>
            {showCardrushSellStats && cardrushSellTotal > 0 && (
              <span
                className="meta-pill meta-pill--trade"
                title="カードラッシュ販売価格の取得状況（比較済みカードが対象）"
              >
                CR販売:{" "}
                <strong>
                  価格あり {cardrushSellWithPrice.toLocaleString("ja-JP")}/
                  {cardrushSellTotal.toLocaleString("ja-JP")}
                </strong>
                件
                {cardrushSellProcessed < cardrushSellTotal && (
                  <span className="meta-pill__sub">
                    （取得済 {cardrushSellProcessed.toLocaleString("ja-JP")}件）
                  </span>
                )}
              </span>
            )}
          </div>

          <div className="app-header__buylist-dates" aria-label="晴れる屋2 買取表の更新日">
            {HARERUYA_BUY_LIST_PAGES.map((page) => (
              <span
                key={page.slug}
                className="buylist-date-pill"
                title={`${page.title}（晴れる屋2 買取表）`}
              >
                <span className="buylist-date-pill__label">{page.label}</span>
                <span className="buylist-date-pill__value">
                  {formatBuyListDateMmDd(hareruyaBuyListUpdatedAt?.[page.slug])}
                </span>
              </span>
            ))}
          </div>
        </>
      )}
    </header>
  );
}
