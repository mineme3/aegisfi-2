import { clampTrustScore, getTrustScoreMeta } from "@/lib/trust-score";
import { cn } from "@/lib/utils";

interface HealthBarProps {
  value: number;
  label?: string;
  showValue?: boolean;
  className?: string;
}

interface TrustScoreMeterProps {
  score: number;
  label?: string;
  showReadout?: boolean;
  showLegend?: boolean;
  className?: string;
}

/**
 * Shared 10-segment trust score meter aligned with AegisFi's unified scale:
 * segments 0–3 (0–39 High Risk / Red), 4–6 (40–69 Caution / Amber), 7–9 (70–100 Safe / Emerald).
 */
const TrustScoreMeter = ({
  score,
  label,
  showReadout = true,
  showLegend = true,
  className,
}: TrustScoreMeterProps) => {
  const meta = getTrustScoreMeta(score);

  return (
    <div className={cn("w-full min-w-0 space-y-2", className)}>
      {(label || showReadout) && (
        <div className="flex items-center justify-between gap-2 text-xs">
          {label ? (
            <span className="font-medium text-[#94A3B8]">{label}</span>
          ) : (
            <span />
          )}
          {showReadout && (
            <span
              className={cn(
                "font-mono text-xs font-semibold tabular-nums",
                meta.textClass,
              )}
            >
              {meta.label} · {meta.score}/100
            </span>
          )}
        </div>
      )}

      <div
        className="grid w-full grid-cols-10 gap-1"
        role="meter"
        aria-valuenow={meta.score}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? "Trust Score"}
      >
        {Array.from({ length: 10 }, (_, idx) => {
          const bandStart = idx * 10;
          const active = meta.score > 0 && meta.score >= bandStart;
          const segmentColor =
            idx < 4
              ? "bg-[#F05252]"
              : idx < 7
                ? "bg-amber-400"
                : "bg-[#00C995]";

          return (
            <div
              key={bandStart}
              className={cn(
                "h-1.5 rounded-full transition-colors",
                active ? segmentColor : "bg-[#252E38]",
              )}
            />
          );
        })}
      </div>

      {showLegend && (
        <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-[#94A3B8]">
          <span>0–39 High Risk</span>
          <span>40–69 Caution</span>
          <span>70–100 Safe</span>
        </div>
      )}
    </div>
  );
};

const HealthBar = ({
  value,
  label = "Health Factor",
  showValue = true,
  className,
}: HealthBarProps) => {
  const clamped = clampTrustScore(value);
  const meta = getTrustScoreMeta(clamped);

  return (
    <div className={cn("flex w-full min-w-0 flex-col gap-2", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#94A3B8]">{label}</span>
        {showValue && (
          <span
            className={cn(
              "font-mono text-xs font-semibold tabular-nums",
              meta.textClass,
            )}
          >
            {clamped}/100
          </span>
        )}
      </div>
      <div className="relative h-2 w-full overflow-hidden rounded-full bg-[#172028]">
        <div
          className={cn(
            "h-full rounded-full transition-all duration-300",
            meta.barClass,
          )}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
};

export type { HealthBarProps, TrustScoreMeterProps };
export { HealthBar, TrustScoreMeter };
