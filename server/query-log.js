// project_id comes from the page's period parameter, not the activity ID (act).
const projects = new Map([[1, "ROK"], [2, "SAMO"], [3, "Pgame"]]);

export async function logQuery(eo, body) {
  let query;
  try { query = JSON.parse(body); } catch { return; }
  const token = query?.app_token;
  const table = query?.table;
  const valid = value => typeof value === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(value);
  if (!valid(token) || !valid(table)) return;
  const logUrl = `https://h3reader.trih.top/public/bitable/${token}?table=${table}`;
  const project = projects.get(query?.project_id);
  const key = query?.conditions?.key;
  if (!project || (query.offset ?? 0) !== 0 || typeof key !== "string" || !key.trim()) return;
  if (!eo?.clientIp) {
    console.warn("Query log skipped: EdgeOne client IP unavailable");
    return;
  }
  const geo = eo.geo ?? {};
  const parts = [geo.countryName || geo.countryCodeAlpha2, geo.regionName, geo.cityName];
  const row = {
    时间: Date.now(),
    IP地址: eo.clientIp,
    IP归属地: [...new Set(parts.filter(part => part && part !== "-"))].join(" / ") || "未知",
    查询KEY: key.trim(),
    项目: project,
  };
  try {
    const response = await fetch(
      logUrl,
      {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(row),
      },
    );
    const data = response.ok ? await response.json().catch(() => null) : null;
    if (!response.ok || data?.ok === false || data?.success === false || (data?.code != null && Number(data.code) !== 0)) {
      console.warn("Query log rejected", response.status);
    }
  } catch {
    // Never expose the table URL, creator key or IP in runtime logs.
    console.warn("Query log request failed");
  }
}
