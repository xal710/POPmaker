import { useEffect, useState } from "react";
import type { HareruyaBuyCard, HareruyaBuyHistoryResponse } from "../../shared/hareruyaBuyMode";
import { useCardImage } from "../hooks/useCardImage";
import { readApiJson } from "../utils/apiJson";
import { resolveCardImageProxyUrl } from "../utils/cardImageStore";
import { formatYen } from "../utils/format";
import { cardSubtitle, formatCheckAxis, formatCheckLabel, formatPriceTransition } from "../utils/buyMode";

interface BuyPriceHistoryModalProps {
  card: HareruyaBuyCard | null;
  onClose: () => void;
}

export function BuyPriceHistoryModal({ card, onClose }: BuyPriceHistoryModalProps) {
  const image = useCardImage(card?.title ?? null, { priority: "high" });
  const [history, setHistory] = useState<HareruyaBuyHistoryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!card) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [card, onClose]);

  useEffect(() => {
    if (!card) {
      setHistory(null);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setHistory(null);

    void (async () => {
      try {
        const response = await fetch(`/api/hareruya-buy/cards/${card.id}/history`, { cache: "no-store" });
        const json = await readApiJson<HareruyaBuyHistoryResponse & { error?: string }>(response);
        if (!response.ok) {
          throw new Error(json.error || "推移を取得できませんでした");
        }
        if (!cancelled) setHistory(json);
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : "推移を取得できませんでした");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [card]);

  if (!card) return null;

  const points = history?.points ?? [];
  const subtitle = cardSubtitle(card);
  const resolvedUrl = image.state.status === "success" ? image.state.data.imageUrl : null;
  const imageSrc = resolveCardImageProxyUrl(resolvedUrl);

  return (
    <div className="modal-overlay" onClick={onClose} role="presentation">
      <div
        className="modal modal--buy"
        role="dialog"
        aria-modal="true"
        aria-labelledby="buy-history-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal__header">
          <h2 id="buy-history-title">金額の推移</h2>
          <button type="button" className="modal__close" onClick={onClose} aria-label="閉じる">
            ×
          </button>
        </div>
        <div className="modal__content buy-history">
          <div className="buy-history__card">
            {imageSrc && (
              <img
                className="buy-history__image"
                src={imageSrc}
                alt=""
                onError={(event) => {
                  event.currentTarget.style.display = "none";
                }}
              />
            )}
            <div>
              <p className="buy-history__name">{card.title}</p>
              {subtitle && <p className="buy-history__subtitle">{subtitle}</p>}
              <p className="buy-history__current">
                買取 <strong>{formatYen(card.buyPrice)}</strong>
                <span className="buy-history__current-gap">販売</span>
                <strong>{formatYen(card.sellPrice)}</strong>
              </p>
            </div>
          </div>

          {loading && <p className="buy-history__status">推移を読み込んでいます...</p>}
          {error && (
            <p className="buy-history__status buy-history__status--error" role="alert">
              {error}
            </p>
          )}

          {!loading && !error && points.length === 0 && (
            <p className="buy-history__status">
              このカードの金額変化はまだ記録されていません。毎日12:00と18:00の確認で、変わったときだけ残ります。
            </p>
          )}

          {!loading && !error && points.length > 0 && (
            <>
              <PriceHistoryChart points={points} />
              <div className="buy-history__table-wrap">
                <table className="buy-history__table">
                  <thead>
                    <tr>
                      <th>確認</th>
                      <th>買取</th>
                      <th>販売</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...points].reverse().map((point, index) => (
                      <tr key={`${point.at}-${point.slot}-${index}`}>
                        <td>{formatCheckLabel(point.at, point.slot)}</td>
                        <td>{formatPriceTransition(point.prevBuy, point.buy)}</td>
                        <td>{formatPriceTransition(point.prevSell, point.sell)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function PriceHistoryChart({ points }: { points: HareruyaBuyHistoryResponse["points"] }) {
  const width = 640;
  const height = 220;
  const pad = { top: 16, right: 16, bottom: 36, left: 72 };
  const values = points.flatMap((point) => [point.buy, point.sell]);
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min = Math.max(0, min - 1);
    max += 1;
  }

  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const xAt = (index: number) =>
    points.length === 1 ? pad.left + innerW / 2 : pad.left + (index / (points.length - 1)) * innerW;
  const yAt = (value: number) => pad.top + ((max - value) / (max - min)) * innerH;
  const line = (pick: (point: (typeof points)[number]) => number) =>
    points
      .map((point, index) => `${index === 0 ? "M" : "L"}${xAt(index).toFixed(1)},${yAt(pick(point)).toFixed(1)}`)
      .join(" ");

  const first = points[0];
  const last = points[points.length - 1];

  return (
    <figure className="buy-history__figure">
      <figcaption className="buy-history__legend">
        <span className="buy-history__legend-item buy-history__legend-item--buy">買取</span>
        <span className="buy-history__legend-item buy-history__legend-item--sell">販売</span>
      </figcaption>
      <svg
        className="buy-history__chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="買取金額と販売金額の推移"
      >
        <line
          x1={pad.left}
          y1={yAt(max)}
          x2={width - pad.right}
          y2={yAt(max)}
          className="buy-history__grid"
        />
        <line
          x1={pad.left}
          y1={yAt(min)}
          x2={width - pad.right}
          y2={yAt(min)}
          className="buy-history__grid"
        />
        <text x={pad.left - 8} y={yAt(max) + 4} className="buy-history__axis" textAnchor="end">
          {formatYen(max)}
        </text>
        <text x={pad.left - 8} y={yAt(min) + 4} className="buy-history__axis" textAnchor="end">
          {formatYen(min)}
        </text>
        <path d={line((point) => point.sell)} className="buy-history__line buy-history__line--sell" />
        <path d={line((point) => point.buy)} className="buy-history__line buy-history__line--buy" />
        {points.map((point, index) => (
          <g key={`${point.at}-${index}`}>
            <circle cx={xAt(index)} cy={yAt(point.sell)} r="3.5" className="buy-history__dot buy-history__dot--sell" />
            <circle cx={xAt(index)} cy={yAt(point.buy)} r="3.5" className="buy-history__dot buy-history__dot--buy" />
          </g>
        ))}
        {first && (
          <text x={xAt(0)} y={height - 10} className="buy-history__axis" textAnchor="start">
            {formatCheckAxis(first.at)}
          </text>
        )}
        {last && points.length > 1 && (
          <text x={xAt(points.length - 1)} y={height - 10} className="buy-history__axis" textAnchor="end">
            {formatCheckAxis(last.at)}
          </text>
        )}
      </svg>
    </figure>
  );
}
