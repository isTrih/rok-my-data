import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
const api = await import("data:text/javascript;base64," + Buffer.from(stripTypeScriptTypes(await readFile(new URL("../src/lib/api.ts", import.meta.url), "utf8"))).toString("base64"));

test("browser searches go directly to the public API with no token and retain leading zeroes", async t => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push(url);
    assert.equal(init.credentials,"omit");
    assert.deepEqual(init.headers, {"content-type":"application/json"});
    assert.deepEqual(JSON.parse(init.body), {project_id:2,activity_period_id:67,conditions:{key:"00123"},offset:0,limit:500});
    if (url.endsWith("koc/search")) return Response.json({ activity_period_id:67, settlements:[{content:{合计:"8500.00 "}}], special_handlings:[] });
    return Response.json({code:"not_found"}, {status:404});
  });
  const bill = await api.searchSettlement(67,"00123");
  assert.equal(bill.settlements[0].content.合计,"8500.00 ");
  assert.deepEqual((await api.searchByKey(67,"00123",2)).videos.data,[]);
  assert.deepEqual(calls,["koc","audit-extra"].map(p => "https://autoxingtu.api.ali.trih.top/api/v1/queries/v2/"+p+"/search"));
});

test("use author amounts, preserve the given total and omit all fee-inclusive variants", async () => {
  const { authorAmounts, money } = await import("data:text/javascript;base64," + Buffer.from(stripTypeScriptTypes(await readFile(new URL("../src/lib/settlement.ts", import.meta.url), "utf8"))).toString("base64"));
  const fields = { 合计:"8500.00 ", 直播激励:0,视频激励:0,权益奖金:0 };
  assert.deepEqual(authorAmounts(fields), {total:8500,items:[]});
  const normal = authorAmounts({ ...fields, 合计:"11100.00 ", 直播激励:7000, 视频激励:4100, "直播激励（含手续费）":7500 });
  assert.deepEqual(normal.items.map(i=>i.value), [4100,7000]);
  assert.equal(money(normal.total),"¥11,100.00");
  const net = authorAmounts({"合计（含手续费）":990, "合计（不含手续费）":900, "权益奖金":100, "视频激励（含手续费）":880,"视频激励（不含手续费）":800});
  assert.deepEqual(net,{total:900,items:[{name:"视频激励",value:800},{name:"权益奖金",value:100}]});
  assert.equal(authorAmounts({"合计（含手续费）":1200}).total,null);
});
