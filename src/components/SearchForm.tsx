import clsx from "clsx";
import type { SavedCreator } from "../lib/storage";
import type { ProjectPeriod } from "../lib/types";

/** ROK 和 SAMO 仅展示链接指定的活动期次。 */
export function SearchForm({
  value,
  savedCreators,
  periods,
  credentialLabel = "创作营密钥",
  submitLabel = "立即查询",
  showFieldLabels = false,
  activityPeriodId,
  loading,
  onValueChange,
  onSubmit,
}: {
  value: string;
  savedCreators: SavedCreator[];
  periods: ProjectPeriod[];
  periodsLoading?: boolean;
  credentialLabel?: string;
  submitLabel?: string;
  showFieldLabels?: boolean;
  activityPeriodId: number | null;
  loading: boolean;
  onValueChange: (next: string) => void;
  onSubmit: () => void;
}) {
  const currentPeriod = periods.find(item => item.activity_period_id === activityPeriodId);
  return (
    <form
      className="space-y-2.5"
      onSubmit={event => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <p className={clsx("text-sm text-ink-soft", !showFieldLabels && "text-center")}>
        活动期次 <strong className="ml-1 font-semibold text-brand">{currentPeriod?.period}</strong>
      </p>
      {savedCreators.length > 0 ? (
        <label className="block space-y-1 text-sm text-ink-soft">
          <span>选择历史查询姓名</span>
          <select
            disabled={loading}
            value={savedCreators.some(creator => creator.key === value) ? value : ""}
            onChange={event => onValueChange(event.target.value)}
            className="w-full rounded-lg border border-brand/25 bg-white/80 px-3 py-2.5 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <option value="">手动输入新的{credentialLabel}</option>
            {savedCreators.map(creator => (
              <option key={creator.key} value={creator.key}>
                {creator.name}
                {savedCreators.some(other => other.key !== creator.key && other.name === creator.name)
                  ? `（${creator.key.slice(-4)}）`
                  : ""}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1">
          <span className={showFieldLabels ? "samo-field-label" : "sr-only"}>{credentialLabel}</span>
          {!showFieldLabels && <span aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-soft">
            🔑
          </span>}
          <input
            disabled={loading}
            value={value}
            onChange={event => onValueChange(event.target.value)}
            placeholder={`请输入${credentialLabel}`}
            autoComplete="on"
            enterKeyHint="search"
            className="w-full rounded-lg border border-brand/25 bg-white/80 py-2.5 pr-3 pl-9 text-sm text-ink placeholder:text-ink-soft/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          />
        </label>

        <button
          type="submit"
          aria-busy={loading}
          disabled={loading || value.trim().length === 0 || activityPeriodId === null}
          className={clsx(
            "rounded-lg bg-brand px-6 py-2.5 text-sm font-semibold text-parchment transition",
            "enabled:hover:bg-brand/90 enabled:active:scale-[0.98] disabled:opacity-45",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
          )}
        >
          {loading ? "查询中…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
