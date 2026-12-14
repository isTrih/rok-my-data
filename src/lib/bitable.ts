import tables from "../bitable.json";

// Feishu app_token identifies a Base. Access tokens stay on the server.
const overrides = import.meta.glob<Partial<typeof tables>>("../bitable.local.json", { eager: true, import: "default" });
const local = Object.values(overrides)[0];
const appToken = (tables.appToken.trim() || local?.appToken?.trim() || import.meta.env.VITE_BITABLE_APP_TOKEN || "").trim();
const confirmationTable = (local?.confirmationTable ?? tables.confirmationTable).trim();
const logTable = (local?.logTable ?? tables.logTable).trim();

function tableUrl(table: string, action: "status" | "query-log") {
  const endpoint = new URL("/public/bitable/" + encodeURIComponent(appToken) + "/" + action, "https://h3reader.ali.trih.top");
  endpoint.searchParams.set("table", table);
  return endpoint.href;
}

export function confirmationUrl() {
  if (!appToken || !confirmationTable || confirmationTable === logTable) {
    throw new Error("请检查前端确认表配置");
  }
  return tableUrl(confirmationTable, "status");
}

const logProjects = new Map([[1, "ROK"], [2, "SAMO"], [3, "Pgame"]]);

export function logSearch(projectId: number, activityPeriodId: number, key: string) {
  const project = logProjects.get(projectId);
  if (!Number.isSafeInteger(activityPeriodId) || activityPeriodId < 1) return;
  if (!project || !key.trim() || !appToken || !logTable || logTable === confirmationTable) return;
  // Only the receiving service can observe the connection's source address.
  void fetch(tableUrl(logTable, "query-log"), {
    method: "POST", headers: { "content-type": "application/json" }, keepalive: true,
    credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
    body: JSON.stringify({ 期次: String(activityPeriodId), 项目: project, 查询KEY: key.trim() }),
  }).then(response => {
    if (!response.ok) console.warn("查询日志未写入", response.status);
  }).catch(() => console.warn("查询日志上报失败"));
}
