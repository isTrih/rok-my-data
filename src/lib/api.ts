import type { ProjectPeriod, SearchResponse, KocResponse } from "./types";
import type { TataPools } from "./tata";

const queries = "https://autoxingtu.api.ali.trih.top/api/v1/queries";

/** ROK 查询的默认项目，塔塔调用时显式传入项目 3。 */
export const ROK_PROJECT_ID = 1;
export const PLAY_THRESHOLD = 100_000;
export const ACU_THRESHOLD = 10;

export async function request<T>(path: string, body?: unknown, missing?: T): Promise<T> {
  // Older embedded browsers may not implement AbortSignal.timeout.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  let response: Response;
  let payload: (T & { message?: string }) | null;
  try {
    response = await fetch(path, {
      signal: controller.signal,
      credentials: "omit",
      cache: body === undefined ? "no-cache" : "no-store",
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    payload = await response.json().catch(() => null);
  } finally {
    clearTimeout(timeout);
  }
  if (response.status === 404 && missing !== undefined && (payload as { code?: string } | null)?.code === "not_found") return missing;
  if (!response.ok || payload === null || (payload as { ok?: boolean }).ok === false) {
    throw new Error(payload?.message ?? `请求失败（${response.status}）`);
  }
  return payload;
}

/** 拉取并限定到指定项目的期次列表。 */
export async function fetchPeriods(projectId = ROK_PROJECT_ID): Promise<ProjectPeriod[]> {
  const list = await request<ProjectPeriod[]>(queries + "/public/projects");
  return list
    .filter(item => item.project_id === projectId)
    .sort((a, b) => b.activity_period_id - a.activity_period_id);
}

/** 按 key 精确查询该用户的全部视频 / 直播明细。 */
export async function searchByKey(activityPeriodId: number, key: string, projectId = ROK_PROJECT_ID) {
  const videos: NonNullable<SearchResponse["videos"]>["data"] = [];
  const lives: NonNullable<SearchResponse["live_sessions"]>["data"] = [];
  let first: SearchResponse | undefined;
  for (let offset = 0; ; offset += 500) {
    const page = await request<SearchResponse>(queries + "/v2/audit-extra/search", {
      activity_period_id: activityPeriodId,
      conditions: { key },
      limit: 500,
      offset,
      project_id: projectId,
    }, offset === 0 ? { ok: true } : undefined);
    first ??= page;
    videos.push(...(page.videos?.data ?? []));
    lives.push(...(page.live_sessions?.data ?? []));
    const total = Math.max(page.videos?.meta?.total ?? 0, page.live_sessions?.meta?.total ?? 0);
    if (offset + 500 >= total) break;
    if (!(page.videos?.data.length || page.live_sessions?.data.length)) throw new Error("数据分页不完整，请重试");
  }
  return { ...first, ok: true, videos: { data: videos, meta: { total: videos.length } }, live_sessions: { data: lives, meta: { total: lives.length } } };
}

export async function searchSettlement(act: number, key: string): Promise<KocResponse> {
  const data = await request<KocResponse>(queries + "/v2/koc/search", {
    project_id: 2, activity_period_id: act, conditions: { key }, limit: 500, offset: 0,
  }, { activity_period_id: act, settlements: [], special_handlings: [] });
  if (data.activity_period_id !== act || !Array.isArray(data.settlements) || !Array.isArray(data.special_handlings)) {
    throw new Error("结算数据格式异常");
  }
  // A synced placeholder row can contain just the creator name or blank columns.
  // A zero settlement is still a valid result.
  const meaningful = (content: Record<string, unknown>, special: boolean) =>
    Object.entries(content).some(([name, value]) =>
      name !== "作者名称" && value != null && String(value).trim() !== "" &&
      (!special || name === "折算pv" || Number(value) !== 0));
  return {
    ...data,
    settlements: data.settlements.filter(row => meaningful(row.content, false)),
    special_handlings: data.special_handlings.filter(row => meaningful(row.content, true)),
  };
}

export async function searchSamo(act: number, key: string) {
  const bill = await searchSettlement(act, key).catch(() => null);
  if (bill && (bill.settlements.length || bill.special_handlings.length)) {
    return { kind: "bill", bill } as const;
  }
  const audit = await searchByKey(act, key, 2);
  return { kind: "audit", audit, settlementFailed: bill === null } as const;
}

interface RokSummary {
  total_play_count: number;
  total_live_exposure_pv: number;
}

function periodSummary<T>(projectId: 1 | 3, activityPeriodId: number) {
  return request<T>(queries + "/public/summary", {
    project_id: projectId, activity_period_id: activityPeriodId,
  });
}

export async function fetchRokSummary(activityPeriodId: number) {
  const { summary } = await periodSummary<{ summary: RokSummary }>(ROK_PROJECT_ID, activityPeriodId);
  if (!Number.isFinite(summary?.total_play_count) || !Number.isFinite(summary?.total_live_exposure_pv)) {
    throw new Error("活动汇总格式异常");
  }
  return summary;
}

export async function fetchTataPools(activityPeriodId: number): Promise<TataPools> {
  const data = await periodSummary<TataPools | { summary: TataPools }>(3, activityPeriodId);
  const pools = "summary" in data ? data.summary : data;
  if (![pools?.strategy, pools?.creative, pools?.acu].every(pool =>
    Array.isArray(pool?.cutoffs) && pool.cutoffs.every(cutoff =>
      Number.isFinite(cutoff?.top) && (cutoff.value === null || Number.isFinite(cutoff.value))))
    || ![pools?.strategy, pools?.creative, pools?.live, pools?.eligibleLive].every(pool => Number.isFinite(pool?.total))) {
    throw new Error("活动汇总格式异常");
  }
  return pools;
}
