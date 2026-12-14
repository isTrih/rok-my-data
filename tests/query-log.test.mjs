import test from "node:test";
import assert from "node:assert/strict";
import onRequest from "../edge-functions/api/[[default]].js";

test("EdgeOne records only first-page searches for supported projects", async t => {
  const env = {};
  const rows = [];
  const post = t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.startsWith("https://autoxingtu.")) return new Response("ok");
    rows.push({ url, options });
    return new Response('{"code":0}');
  });
  async function search(project_id, offset = 0, withIp = true, table = "demo-table") {
    const request = new Request("https://example.org/api/query-log", {
      method: "POST", headers: { "content-type":"application/json", "x-forwarded-for": "192.0.2.2" },
      body: JSON.stringify({ app_token: "demo-base", table, project_id, activity_period_id: 61, conditions: { key: "00123" }, offset }),
    });
    if (withIp) request.eo = { clientIp: "2001:db8::1", geo: { countryName: "中国", regionName: "浙江", cityName: "杭州" } };
    const tasks = [];
    const result = await onRequest({ request, env, waitUntil: task => tasks.push(task) });
    assert.equal(result.status, 204);
    await Promise.all(tasks);
  }
  for (const id of [1, 2, 3, 4]) await search(id);
  await search(1, 500);
  await search(1, 0, true, "../other?table=wrong");
  t.mock.method(console, "warn", () => {});
  await search(3, 0, false);
  assert.deepEqual(rows.map(r => JSON.parse(r.options.body).项目), ["ROK", "SAMO", "Pgame"]);
  const { url, options } = rows[0];
  assert.equal(url, "https://h3reader.trih.top/public/bitable/demo-base?table=demo-table");
  assert.equal(options.method, "POST");
  assert.deepEqual(options.headers, { "Content-Type": "application/json" });
  const { 时间, ...data } = JSON.parse(options.body);
  assert.ok(Math.abs(Date.now() - 时间) < 10000);
  assert.deepEqual(data, { IP地址: "2001:db8::1", IP归属地: "中国 / 浙江 / 杭州", 查询KEY: "00123", 项目: "ROK" });
  post.mock.mockImplementationOnce(async () => { throw new Error("offline"); });
  await search(1);
});
