import type { QuerySnapshot } from "./metrics";
import type { ProjectPeriod, SearchResponse } from "./types";
import type { TataPools } from "./tata";

const FORM_KEY = "rok-my-data/form";
const SNAPSHOT_KEY = "rok-my-data/snapshot";
const CREATORS_KEY = "rok-my-data/creators";
const TATA_RESULTS_KEY = "tata-my-data/results";
const TATA_RESULT_TTL_MS = 3 * 60 * 1000;

const scoped = (key: string, projectId: number) => projectId === 1 ? key : `${key}/project-${projectId}`;

export interface FormCache {
  key: string;
  activityPeriodId: number | null;
}

export interface SavedCreator {
  name: string;
  key: string;
}

function read<T>(storageKey: string): T | null {
  try {
    const raw = localStorage.getItem(storageKey);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(storageKey: string, value: unknown) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(value));
  } catch {
    /* 隐私模式下忽略写入失败 */
  }
}

export const loadForm = (projectId = 1) => read<FormCache>(scoped(FORM_KEY, projectId));
export const saveForm = (value: FormCache, projectId = 1) => write(scoped(FORM_KEY, projectId), value);

export const loadPeriods = (projectId: number) => {
  const saved = read<ProjectPeriod[]>(scoped("rok-my-data/periods", projectId));
  return Array.isArray(saved) ? saved.filter(item => item.project_id === projectId && Number.isSafeInteger(item.activity_period_id)) : [];
};
export const savePeriods = (periods: ProjectPeriod[], projectId: number) => write(scoped("rok-my-data/periods", projectId), periods);

export interface TataQueryCache {
  key: string;
  activityPeriodId: number;
  period: string;
  response: SearchResponse;
  pools: TataPools | null;
  updatedAt: number;
}
export function loadTataQuery(key: string, activityPeriodId: number): TataQueryCache | null {
  const all = read<TataQueryCache[]>(TATA_RESULTS_KEY);
  if (!Array.isArray(all)) return null;
  const latest = all[0];
  const now = Date.now();
  if (
    !latest ||
    !Number.isFinite(latest.updatedAt) ||
    latest.updatedAt > now ||
    now - latest.updatedAt >= TATA_RESULT_TTL_MS ||
    !Array.isArray(latest.response?.videos?.data) ||
    !Array.isArray(latest.response?.live_sessions?.data)
  ) {
    if (all.length) write(TATA_RESULTS_KEY, []);
    return null;
  }
  // 收缩旧版本的多条记录，即使这次打开的期次与最新记录不同。
  if (all.length > 1) write(TATA_RESULTS_KEY, [latest]);
  return latest.key === key && latest.activityPeriodId === activityPeriodId ? latest : null;
}
export function saveTataQuery(value: TataQueryCache) {
  const now = Date.now();
  if (now - value.updatedAt >= TATA_RESULT_TTL_MS) return;
  const saved = read<TataQueryCache[]>(TATA_RESULTS_KEY);
  const latest = Array.isArray(saved) ? saved[0] : undefined;
  // 其他标签页的旧查询可能晚一步完成活动汇总。
  if (latest && latest.updatedAt <= now && latest.updatedAt > value.updatedAt) return;
  write(TATA_RESULTS_KEY, [value]);
}

/** 成功查到的创作者按 key 去重，最近查询的排在前面。 */
export function loadCreators(projectId = 1): SavedCreator[] {
  const saved = read<unknown>(scoped(CREATORS_KEY, projectId));
  if (!Array.isArray(saved)) return [];
  return saved.filter(
    (item): item is SavedCreator =>
      typeof item === "object" &&
      item !== null &&
      typeof item.name === "string" &&
      item.name.trim().length > 0 &&
      typeof item.key === "string" &&
      item.key.trim().length > 0,
  );
}

export function saveCreator(creator: SavedCreator, projectId = 1): SavedCreator[] {
  const name = creator.name.trim();
  const key = creator.key.trim();
  if (!name || !key) return loadCreators(projectId);
  const saved = [{ name, key }, ...loadCreators(projectId).filter(item => item.key !== key)];
  write(scoped(CREATORS_KEY, projectId), saved);
  return saved;
}

/** 快照按 key + 期次分别缓存，便于跨期对比。 */
const snapshotId = (key: string, activityPeriodId: number) => `${activityPeriodId}::${key}`;

export function loadSnapshot(key: string, activityPeriodId: number, projectId = 1): QuerySnapshot | null {
  const all = read<Record<string, QuerySnapshot>>(scoped(SNAPSHOT_KEY, projectId)) ?? {};
  return all[snapshotId(key, activityPeriodId)] ?? null;
}

export function saveSnapshot(snapshot: QuerySnapshot, projectId = 1) {
  const all = read<Record<string, QuerySnapshot>>(scoped(SNAPSHOT_KEY, projectId)) ?? {};
  all[snapshotId(snapshot.key, snapshot.activityPeriodId)] = snapshot;
  write(scoped(SNAPSHOT_KEY, projectId), all);
}
