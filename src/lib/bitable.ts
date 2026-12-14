import tables from "../bitable.json";

// Feishu app_token identifies a Base. Access tokens stay on the server.
const overrides = import.meta.glob<Partial<typeof tables>>("../bitable.local.json", { eager: true, import: "default" });
const local = Object.values(overrides)[0];
const appToken = (tables.appToken.trim() || local?.appToken?.trim() || import.meta.env.VITE_BITABLE_APP_TOKEN || "").trim();
const confirmationTable = (local?.confirmationTable ?? tables.confirmationTable).trim();
const logTable = (local?.logTable ?? tables.logTable).trim();

export function confirmationUrl() {
  if (!appToken || !confirmationTable || confirmationTable === logTable) {
    throw new Error("请检查前端确认表配置");
  }
  const endpoint = new URL("/public/bitable/" + encodeURIComponent(appToken) + "/samo/status", "https://h3reader.trih.top");
  endpoint.searchParams.set("table", confirmationTable);
  return endpoint.href;
}

export function logSearch(project_id: number, key: string) {
  if (!appToken || !logTable || logTable === confirmationTable) return;
  void fetch("/api/query-log", {
    method: "POST", headers: { "content-type": "application/json" }, keepalive: true,
    body: JSON.stringify({ project_id, conditions: { key }, app_token: appToken, table: logTable }),
  }).catch(() => {});
}
