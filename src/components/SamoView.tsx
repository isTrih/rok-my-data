import mapUrl from "../../public/samo/tamaris-map.webp";
import { useState, type ReactNode } from "react";
import { formatAcu, formatDuration, formatInt } from "../lib/format";
import { buildResult, type QueryResult } from "../lib/metrics";
import { authorAmounts, money, numeric } from "../lib/settlement";
import { searchByKey } from "../lib/api";
import type { KocResponse, KocRow } from "../lib/types";
import { PendingTabs } from "./PendingTabs";
import { SamoConfirmation } from "./SamoConfirmation";
import { Landscape, Laurel, Mark } from "./SamoArt";
import "./samo.css";

export interface SamoBill {
  key: string;
  activityPeriodId: number;
  period: string;
  data: KocResponse;
}
interface Props {
  form: ReactNode;
  error: string | null;
  bill: SamoBill | null;
  result: QueryResult | null;
  empty: boolean;
  onBack: () => void;
}

function Compass() {
  return <svg aria-hidden="true" className="samo-compass" viewBox="0 0 100 100" fill="none" stroke="currentColor">
    <circle cx="50" cy="50" r="36" /><circle cx="50" cy="50" r="31" strokeDasharray="1 3" />
    {[0, 90, 180, 270].map(angle => <g key={angle} transform={'rotate(' + angle + ' 50 50)'}>
      <path d="M50 4 58 42 50 50 42 42Z" fill="#fdf9ed" /><path d="M50 4 58 42 50 50Z" fill="currentColor"/>
      <path d="m59 41 15-15-7 16Z" fill="currentColor" />
    </g>)}
    <circle cx="50" cy="50" r="6" fill="#fdf9ed"/><circle cx="50" cy="50" r="2" fill="currentColor"/>
  </svg>;
}

export function SamoView({ form, error, bill, result, empty, onBack }: Props) {
  return <main className={bill || result ? "samo-page has-results" : "samo-page"}>
    {bill ? <Receipt bill={bill} onBack={onBack}/> : <>
      <header className="samo-hero">
        <img src={mapUrl} alt="" />
        <div className="samo-hero-title"><p>万龙觉醒</p><h1>创作者数据查询</h1></div>
        <Compass />
      </header>
      <section className="samo-query" aria-label="活动查询">
        {form}
        {error && <p className="samo-error" role="alert">{error === "Failed to fetch" ? "查询服务连接失败，请稍后重试。" : error}</p>}
        {empty && <p className="samo-empty" role="status">该期未查到记录，请核对创作者UID和活动期次。</p>}
      </section>
      {result && <SamoResults result={result}/>}
      {result && !error && <SamoConfirmation snapshot={result.snapshot} kind="data" subject="作品审核数据" />}
    </>}
  </main>;
}

function text(value: unknown): string {
  if (value == null) return "";
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join("、");
  if (typeof value === "object") return Object.entries(value).filter(([key]) => !/手续费|服务费|<x>/i.test(key)).map(([key,v]) => key + " " + text(v)).join(" · ");
  return String(value).trim();
}
function Special({ rows }: { rows: KocRow[] }) {
  const entries = rows.flatMap(row => Object.entries(row.content).filter(([label,v]) =>
    text(v) && !/手续费|服务费|<x>|^作者名称$/i.test(label) && (numeric(v) !== 0 || label === "折算pv")
  ));
  if (!entries.length) return null;
  return <aside className="bill-special">
    <h3><Mark name="alert"/>特殊处理</h3>
    <dl>{entries.map(([label,value],i) => <div key={i}><dt>{fieldNames[label] ?? label}</dt><dd>{text(value)}</dd></div>)}</dl>
  </aside>;
}
const fieldNames: Record<string,string> = {
  投稿量: "视频投稿量", 播放量: "视频播放量", 条均: "条均播放量",
  pv: "直播场观 PV", 平均ACU: "平均在线人数 ACU", "直播时长(h)": "直播时长（小时）",
  acu排名: "直播 ACU 排名", pv排名: "场观 PV 排名", 折算pv: "直播 PV 折算", 视频低关联: "低关联视频数",
};
const groups = [
  ["视频", ["投稿量","播放量","条均"]],
  ["直播", ["直播场次","直播天数","直播时长(h)","平均ACU","pv","场均场观","acu排名","pv排名"]],
] as const;
function Metrics({ row }: { row: KocRow }) {
  return <>{groups.map(([title, labels]) => {
    const fields = labels.filter(label => numeric(row.content[label]) != null);
    if (!fields.some(label => numeric(row.content[label]))) return null;
    return <section className="bill-metrics" key={title}><h3><Mark name={title === "直播" ? "live" : "video"}/>{title}结算数据</h3><dl>
      {fields.map(label => <div key={label}><dt>{fieldNames[label] ?? label}</dt>
        <dd>{numeric(row.content[label])!.toLocaleString("zh-CN",{maximumFractionDigits:2})}</dd></div>)}
    </dl></section>;
  })}</>;
}

function rewardType(name: string) {
  return name.startsWith("直播") ? "live" : name.startsWith("视频") ? "video" : "rights";
}

function Rewards({ total, items }: ReturnType<typeof authorAmounts>) {
  if (!items.length) return null;
  const sum = items.reduce((s, item) => s + (item.value ?? 0), 0);
  const showRatio = items.length > 1 && total !== null && Math.abs(sum - total) < .005
    && items.every(item => (item.value ?? 0) > 0);
  return <div className="bill-rewards">
    {showRatio && <div className="bill-split" aria-hidden="true">
      {items.map(item => <i key={item.name} className={rewardType(item.name)} style={{ flexGrow: item.value! }}/>)}
    </div>}
    <dl className="bill-lines">
      {items.map(item => <div key={item.name} className={rewardType(item.name)}>
        <dt><Mark name={rewardType(item.name)}/>{item.name}</dt><dd>{money(item.value)}</dd>
      </div>)}
    </dl>
  </div>;
}

function Receipt({ bill, onBack }: { bill: SamoBill; onBack: () => void }) {
  const { settlements, special_handlings } = bill.data;
  const [details,setDetails] = useState<QueryResult | null>(null);
  const [loading,setLoading] = useState(false);
  const [failed,setFailed] = useState(false);
  async function load() {
    if (details || loading) return;
    setLoading(true); setFailed(false);
    try {
      const data = await searchByKey(bill.activityPeriodId, bill.key, 2);
      setDetails(buildResult(data, { key:bill.key, activityPeriodId:bill.activityPeriodId, period:bill.period }));
    } catch { setFailed(true); } finally { setLoading(false); }
  }
  const extras = special_handlings.filter(row => !settlements.some(item => item.koc_uid === row.koc_uid));
  return <>
    <div className="bill-nav"><button onClick={onBack}><Mark name="arrow"/>重新查询</button><strong>万龙觉醒</strong></div>
    <article className="bill">
      <header className="bill-head">
        <Landscape/><Compass/><h1>{settlements.length ? "创作者结算单" : "创作者数据单"}</h1><p>{bill.period}</p>
      </header>
      <div className="bill-main">
        {settlements.map((row, i) => {
          const info = row.content;
          const rewards = authorAmounts(info);
          return <section className="bill-account" key={i}>
            <div className="bill-id"><strong><Mark name="user"/>{text(info["作者名称"]) || "创作者"}</strong><span>UID　{bill.key}</span></div>
            <div className="bill-total"><Laurel/><div><p>本期奖金合计</p><strong>{money(rewards.total)}</strong></div><Laurel/></div>
            <Special rows={special_handlings.filter(s => s.koc_uid === row.koc_uid)} />
            <Rewards {...rewards}/>
          </section>;
        })}
        {!settlements.length && <div className="bill-id"><strong><Mark name="user"/>{text(extras[0]?.content["作者名称"]) || "创作者"}</strong><span>UID　{bill.key}</span></div>}
        <Special rows={extras}/>
        <details className="bill-details" onToggle={e => { if (e.currentTarget.open) void load(); }}>
          <summary><Mark name="scroll"/>视频与直播详情<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.6"/></svg></summary>
          {settlements.map((row,i) => <div key={i}>
            {settlements.length > 1 && <strong>{text(row.content["作者名称"])}</strong>}
            <Metrics row={row}/>
          </div>)}
          {loading && <p role="status">正在读取审核明细…</p>}
          {failed && <button onClick={() => void load()}>明细暂不可用，点击重试</button>}
          {details && (details.empty ? <p>本期暂无作品审核明细</p> : <SamoResults result={details} embedded/>)}
        </details>
        <SamoConfirmation snapshot={bill} kind={settlements.length ? "bonus" : "data"} subject={settlements.length ? "奖金" : "特殊处理记录"}/>
      </div>
    </article>
  </>;
}

function SamoResults({ result, embedded = false }: { result: QueryResult; embedded?: boolean }) {
  const { snapshot, pendingVideos, pendingLives } = result;
  const name = result.videos.find(video => video.author_name)?.author_name
    ?? result.lives.find(live => live.anchor_name)?.anchor_name;
  return (
    <section className="samo-results" aria-label="查询结果">
      {!embedded && <header>
        <h2>{name || "查询结果"}</h2>
        <p>{snapshot.period}</p>
      </header>}
      {snapshot.hasVideo && <section>
        <h3><Mark name="video"/>视频数据</h3>
        <dl>
          <div><dt>过审视频 / 投稿总数</dt><dd>{snapshot.passedVideoCount} / {result.videos.length}</dd></div>
          <div><dt>过审视频播放量</dt><dd>{formatInt(snapshot.playCount)}</dd></div>
        </dl>
      </section>}
      {snapshot.hasLive && <section>
        <h3><Mark name="live"/>直播数据</h3>
        <dl>
          <div><dt>过审直播 / 总场次</dt><dd>{snapshot.passedLiveCount} / {result.lives.length}</dd></div>
          <div><dt>过审直播场观</dt><dd>{formatInt(snapshot.livePv)}</dd></div>
          <div><dt>过审直播时长</dt><dd>{formatDuration(snapshot.passedLiveDuration)}</dd></div>
          <div><dt>加权 ACU</dt><dd>{formatAcu(snapshot.weightedAcu)}</dd></div>
        </dl>
      </section>}
      <PendingTabs videos={pendingVideos} lives={pendingLives} />

    </section>
  );
}
