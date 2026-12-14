import { fetchTataPools } from "../../server/tata.js";
import { logQuery } from "../../server/query-log.js";

const UPSTREAM = "https://autoxingtu.api.ali.trih.top";

const ROUTES = new Map([
  ["/api/v1/queries/projects", "GET"],
  ["/api/tata/pools", "POST"],
  ["/api/query-log", "POST"],
  ["/api/v1/queries/v2/audit-extra/video-play/author-total-below", "POST"],
  ["/api/v1/queries/v2/audit-extra/live-pv/weighted-acu-below", "POST"],
]);

function jsonError(message, status) {
  return new Response(JSON.stringify({ message }), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export default async function onRequest(context) {
  const { request, env } = context;
  const path = new URL(request.url).pathname;
  const method = ROUTES.get(path);

  if (!method) return jsonError("接口不存在", 404);
  if (request.method !== method) return jsonError("请求方式不支持", 405);
  if (path === "/api/query-log") {
    if (context.waitUntil && request.headers.get("content-type")?.startsWith("application/json")) {
      context.waitUntil(logQuery(request.eo, await request.text(), env));
    }
    return new Response(null, {status: 204, headers: {"cache-control":"no-store"}});
  }
  if (!env.auth) return jsonError("服务端认证未配置", 500);

  try {
    if (path === "/api/tata/pools") {
      let body;
      try { body = await request.json(); } catch { return jsonError("请求格式错误", 400); }
      const id = body?.activity_period_id;
      if (!Number.isSafeInteger(id) || id <= 0) return jsonError("期数无效", 400);
      const pools = await fetchTataPools(id, async upstreamPath => {
        const response = await fetch(`${UPSTREAM}${upstreamPath}`, {
          headers: { Authorization: `Bearer ${env.auth}` },
        });
        if (!response.ok) throw new Error("活动汇总暂时不可用");
        const data = await response.json();
        if (data?.ok === false) throw new Error("活动汇总暂时不可用");
        return data;
      });
      return new Response(JSON.stringify(pools), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
    }
    const headers = {};
    if (method === "POST") headers["content-type"] = "application/json";
    // 上游认证头在部署时由 Makers 的 auth 环境变量提供。
    headers.Authorization = `Bearer ${env.auth}`;
    const body = method === "POST" ? await request.text() : undefined;

    const response = await fetch(`${UPSTREAM}${path}`, {
      method,
      headers,
      body,
    });

    return new Response(response.body, {
      status: response.status,
      headers: {
        "content-type": response.headers.get("content-type") ?? "application/json; charset=utf-8",
        "cache-control": "no-store",
      },
    });
  } catch {
    return jsonError("上游服务暂时不可用", 502);
  }
}
