import { SamoView, type SamoBill } from "./components/SamoView";
import { logSearch } from "./lib/bitable";
import { Unavailable } from "./components/Unavailable";
import type { Project } from "./lib/projects";
import { activityFromSearch } from "./lib/projects";
import type { TataPools } from "./lib/tata";
import { TataEmpty, TataResultView } from "./components/TataResultView";
import { useCallback, useEffect, useRef, useState } from "react";
import { ACU_THRESHOLD, PLAY_THRESHOLD, fetchPeriods, fetchRokSummary, fetchTataPools, searchByKey, searchSamo } from "./lib/api";
import { buildResult, type QueryResult, type QuerySnapshot } from "./lib/metrics";
import { celebrate, diffSnapshot, type TrackedMetric } from "./lib/celebrate";
import { loadCreators, loadForm, loadSnapshot, saveCreator, saveForm, saveSnapshot, type SavedCreator } from "./lib/storage";
import type { ProjectPeriod } from "./lib/types";
import { HeroBanner, Panel } from "./components/Frame";
import { SearchForm } from "./components/SearchForm";
import { EmptyState } from "./components/EmptyState";
import { TataSearchForm } from "./components/TataSearchForm";
import { TataLoading } from "./components/TataLoading";
import { TataNotice } from "./components/TataNotice";
import { TataWatermark } from "./components/TataWatermark";
import { TataSupport } from "./components/TataSupport";
import { loadPeriods, savePeriods, loadTataQuery, saveTataQuery } from "./lib/storage";
import { ResultView, type PoolTotals } from "./components/ResultView";

type Phase = "idle" | "empty" | "result";

export function QueryPage({ project }: { project: Project }) {
  const isTata = project.slug === "tata";
  const isSamo = project.slug === "samo";
  const [periods, setPeriods] = useState<ProjectPeriod[]>(() => loadPeriods(project.id));
  const [activityPeriodId, setActivityPeriodId] = useState<number | null>(null);
  const [keyword, setKeyword] = useState("");
  const [savedCreators, setSavedCreators] = useState<SavedCreator[]>(() => loadCreators(project.id));
  const [loading, setLoading] = useState(false);
  const [loadingStage, setLoadingStage] = useState("查询创作成果");
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [result, setResult] = useState<QueryResult | null>(null);
  const [bill, setBill] = useState<SamoBill | null>(null);
  const [previous, setPrevious] = useState<QuerySnapshot | null>(null);
  const [grown, setGrown] = useState<TrackedMetric[]>([]);
  const [pools, setPools] = useState<PoolTotals>({ playPool: null, livePvPool: null });
  const restored = useRef(false);
  const [tataPools, setTataPools] = useState<TataPools | null>(null);
  const [poolError, setPoolError] = useState(false);
  const [periodsLoading, setPeriodsLoading] = useState(true);
  const [invalidLink, setInvalidLink] = useState(false);
  const Form = isTata ? TataSearchForm : SearchForm;

  useEffect(() => {
    let active = true;
    const linkedPeriod = activityFromSearch(window.location.search);
    fetchPeriods(project.id)
      .then(list => {
        if (!active) return;
        if (linkedPeriod === null || !list.some(item => item.activity_period_id === linkedPeriod)) {
          setInvalidLink(true);
          return;
        }
        setPeriods(list);
        savePeriods(list, project.id);
        setActivityPeriodId(linkedPeriod);
        const cached = loadForm(project.id);
        if (cached) {
          setKeyword(cached.key);
          if (isTata) {
            const query = loadTataQuery(cached.key, linkedPeriod);
            if (query) {
              const restoredResult = buildResult(query.response, { key: query.key, activityPeriodId: query.activityPeriodId, period: query.period });
              restoredResult.snapshot.updatedAt = query.updatedAt;
              setResult(restoredResult);
              setTataPools(query.pools);
              setPhase(restoredResult.empty ? "empty" : "result");
            }
          }
        }
        restored.current = true;
      })
      .catch(() => { if (active) setInvalidLink(true); })
      .finally(() => { if (active) setPeriodsLoading(false); });
    return () => { active = false; };
  }, [project.id, isTata]);

  useEffect(() => {
    if (restored.current) saveForm({ key: keyword, activityPeriodId }, project.id);
  }, [keyword, activityPeriodId]);

  const runQuery = useCallback(async () => {
    const key = keyword.trim();
    if (!key || activityPeriodId === null || loading) return;

    setLoading(true);
    setBill(null);
    logSearch(project.id, activityPeriodId, key);
    setLoadingStage("查询创作成果");
    if (!isTata) { setResult(null); setPhase("idle"); }
    setError(null);
    setGrown([]);
    setTataPools(null);
    setPoolError(false);
    setPools({ playPool: null, livePvPool: null });

    try {
      const period = periods.find(item => item.activity_period_id === activityPeriodId)?.period ?? "";
      if (isSamo) {
        const context = { key, activityPeriodId, period };
        const match = await searchSamo(activityPeriodId, key);
        let name: unknown;
        if (match.kind === "bill") {
          setBill({ ...context, data: match.bill });
          name = match.bill.settlements[0]?.content["作者名称"] ?? match.bill.special_handlings[0]?.content["作者名称"];
        } else {
          const audit = buildResult(match.audit, context);
          if (audit.empty) {
            if (match.settlementFailed) throw new Error("结算信息暂时无法读取，请稍后重试。");
            setPhase("empty");
            return;
          }
          if (match.settlementFailed) setError("结算信息暂时无法读取，以下为作品审核数据。");
          setResult(audit);
          name = audit.videos.find(v => v.author_name)?.author_name ?? audit.lives.find(l => l.anchor_name)?.anchor_name;
        }
        if (typeof name === "string" && name.trim()) setSavedCreators(saveCreator({ name, key }, 2));
        setPhase("result");
        return;
      }
      const response = await searchByKey(activityPeriodId, key, project.id);
      const next = buildResult(response, { key, activityPeriodId, period });

      if (next.empty) {
        if (isTata) saveTataQuery({ key, activityPeriodId, period, response, pools: null, updatedAt: Date.now() });
        setResult(null);
        setPhase("empty");
        return;
      }

      const creatorName = next.videos.map(video => video.author_name).find(name => name?.trim())
        ?? next.lives.map(live => live.anchor_name).find(name => name?.trim());
      if (creatorName) setSavedCreators(saveCreator({ name: creatorName, key }, project.id));

      // 首次查询没有缓存，按全 0 处理，因此任何数据都会触发增长反馈。
      const cachedSnapshot = loadSnapshot(key, activityPeriodId, project.id);
      const grownFields = diffSnapshot(next.snapshot, cachedSnapshot);

      setPrevious(cachedSnapshot);
      setResult(next);
      setPhase("result");
      setGrown(grownFields);
      saveSnapshot(next.snapshot, project.id);
      celebrate(grownFields.length);

      if (isTata) {
        setLoadingStage("汇总活动占比");
        const cachedQuery = { key, activityPeriodId, period, response, pools: null, updatedAt: next.snapshot.updatedAt };
        saveTataQuery(cachedQuery);
        try {
          const totals = await fetchTataPools(activityPeriodId);
          setTataPools(totals);
          saveTataQuery({ ...cachedQuery, pools: totals });
        } catch { setPoolError(true); }
        return;
      }
      const needPlayPool = next.snapshot.playCount > 0 && next.snapshot.playCount < PLAY_THRESHOLD;
      const needPvPool = next.snapshot.weightedAcu > 0 && next.snapshot.weightedAcu < ACU_THRESHOLD;

      if (needPlayPool || needPvPool) {
        const summary = await fetchRokSummary(activityPeriodId).catch(() => null);
        setPools({
          playPool: needPlayPool ? summary?.total_play_count ?? null : null,
          livePvPool: needPvPool ? summary?.total_live_exposure_pv ?? null : null,
        });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "查询失败，请稍后重试");
    } finally {
      setLoading(false);
    }
  }, [keyword, activityPeriodId, loading, periods, project.id, isTata, isSamo]);

  if (invalidLink) return <Unavailable />;
  if (periodsLoading) return <main className="project-home" role="status" aria-label="正在验证链接" />;

  const form = (
    <Form
      value={keyword}
      savedCreators={savedCreators}
      periods={periods}
      periodsLoading={periodsLoading}
      credentialLabel={isSamo ? "创作者UID" : isTata ? "创作者 ID" : "创作营密钥"}
      showFieldLabels={isSamo}
      activityPeriodId={activityPeriodId}
      loading={loading}
      onValueChange={value => {
        if (isSamo) { setResult(null); setError(null); setPhase("idle"); }
        setKeyword(value);
      }}
      onPeriodChange={id => {
        setActivityPeriodId(id); setResult(null); setBill(null); setPhase("idle"); setTataPools(null); setError(null);
        const url = new URL(window.location.href);
        url.searchParams.set("act", String(id));
        window.history.replaceState(null, "", url);
      }}
      onSubmit={runQuery}
    />
  );
  if (isSamo) return <SamoView form={form} error={error} bill={bill} result={result} onBack={() => { setBill(null); setPhase("idle"); }} empty={phase === "empty" && !loading && !error} />;

  return (
    <main className={`mx-auto w-full max-w-3xl px-3 py-5 sm:px-5 sm:py-8 ${isTata ? "tata-page" : ""}`}>
      {isTata && result ? <TataWatermark name={result.videos.find(row => row.author_name)?.author_name ?? result.lives.find(row => row.anchor_name)?.anchor_name} /> : null}
      {isTata && loading ? <TataLoading stage={loadingStage} /> : null}
      <div className={`space-y-4 ${isTata ? "tata-content" : ""}`}>
        <Panel className={`space-y-4 ${isTata ? "tata-search-panel" : ""}`}>
          {isTata ? <h1 className="sr-only">塔塔冒险队激励计划 · 活动查询</h1> : <HeroBanner />}
          {!isTata ? <header className="text-center">
            <h1 className="font-display text-3xl tracking-wide text-brand sm:text-4xl">
              万国觉醒执政官创作营
            </h1>
          </header> : null}
          {form}
          {error ? (
            <p role="alert" className="rounded-lg bg-rose-500/10 px-3 py-2 text-sm text-rose-700">
              {error}
            </p>
          ) : null}
        </Panel>
        {isTata ? <TataSupport /> : null}

        {phase === "idle" && !isTata ? <EmptyState searched={false} /> : null}
        {phase === "empty" ? (isTata ? <TataEmpty searched /> : <EmptyState searched={true} />) : null}
        {phase === "result" && result ? (
          isTata ? <TataResultView key={result.snapshot.updatedAt} result={result} pools={tataPools} poolError={poolError} loading={loading} /> : <ResultView result={result} previous={previous} grown={grown} pools={pools} />
        ) : null}
        {isTata ? <TataNotice /> : null}
      </div>
    </main>
  );
}
