interface BitableConfig {
  appToken: string;
  logTable: string;
  confirmationTable: string;
}

// Only public form identifiers belong here. Never include upstream auth or a write token.
const files = import.meta.glob<BitableConfig>("../bitable.local.json", { eager: true, import: "default" });
const config = Object.values(files)[0];

export function confirmationUrl() {
  if (!config?.appToken || !config.confirmationTable) throw new Error("未配置确认表");
  return "https://h3reader.trih.top/public/bitable/" + encodeURIComponent(config.appToken)
    + "/samo/status?table=" + encodeURIComponent(config.confirmationTable);
}

export function logSearch(project_id: number, key: string) {
  if (!config?.appToken || !config.logTable) return;
  void fetch("/api/query-log", {
    method: "POST", headers: { "content-type": "application/json" }, keepalive: true,
    body: JSON.stringify({ project_id, conditions: { key }, app_token: config.appToken, table: config.logTable }),
  }).catch(() => {});
}
