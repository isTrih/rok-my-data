import mapUrl from "../../public/samo/tamaris-map.webp";
import type { ReactNode } from "react";
import { formatAcu, formatDuration, formatInt } from "../lib/format";
import type { QueryResult } from "../lib/metrics";
import { PendingTabs } from "./PendingTabs";
import "./samo.css";

interface Props {
  form: ReactNode;
  error: string | null;
  result: QueryResult | null;
  empty: boolean;
}

export function SamoView({ form, error, result, empty }: Props) {
  return (
    <main className="samo-page">
      <header className="samo-hero">
        <img src={mapUrl} alt="" />
        <div className="samo-hero-title">
          <p>万龙觉醒</p>
          <h1>创作者数据查询</h1>
        </div>
      </header>
      <section className="samo-query" aria-label="活动查询">
        {form}
        {error && <p className="samo-error" role="alert">{error}</p>}
        {empty && <p className="samo-empty" role="status">该期未查到记录，请核对创作者UID和活动期次。</p>}
      </section>
      {result && <SamoResults result={result} />}
    </main>
  );
}

function SamoResults({ result }: { result: QueryResult }) {
  const { snapshot, pendingVideos, pendingLives } = result;
  const name = result.videos.find(video => video.author_name)?.author_name
    ?? result.lives.find(live => live.anchor_name)?.anchor_name;
  return (
    <section className="samo-results" aria-label="查询结果">
      <header>
        <h2>{name || "查询结果"}</h2>
        <p>{snapshot.period}</p>
      </header>
      {snapshot.hasVideo && <section>
        <h3>视频数据</h3>
        <dl>
          <div><dt>过审视频 / 投稿总数</dt><dd>{snapshot.passedVideoCount} / {result.videos.length}</dd></div>
          <div><dt>过审视频播放量</dt><dd>{formatInt(snapshot.playCount)}</dd></div>
        </dl>
      </section>}
      {snapshot.hasLive && <section>
        <h3>直播数据</h3>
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
