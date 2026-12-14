import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
const { isDataConfirmationMonth } = await import("data:text/javascript;base64," + Buffer.from(stripTypeScriptTypes(await readFile(new URL("../src/lib/samoPeriod.ts", import.meta.url), "utf8"))).toString("base64"));

test("SAMO data confirmation is limited to the next Beijing calendar month", () => {
  for (const period of ["万龙12月19期","十二月第十九期","2026年12月","26年１２月"]) {
    assert.equal(isDataConfirmationMonth(period, Date.parse("2026-12-31T15:59:59Z")), false);
    assert.equal(isDataConfirmationMonth(period, Date.parse("2026-12-31T16:00:00Z")), true);
    assert.equal(isDataConfirmationMonth(period, Date.parse("2027-01-31T15:59:59Z")), true);
    assert.equal(isDataConfirmationMonth(period, Date.parse("2027-01-31T16:00:00Z")), false);
  }
  for (const period of ["未指定","0月","13月","2025年12月","2027年12月"]) {
    assert.equal(isDataConfirmationMonth(period, Date.parse("2027-01-05")), false);
  }
  assert.equal(isDataConfirmationMonth("万龙11月18期", Date.parse("2026-12-14")), true);
  assert.equal(isDataConfirmationMonth("万龙01月", Date.parse("2027-02-28")), true);
});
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

test("SAMO uses only anonymous v2 queries, distinguishes empty bills from outages and preserves audit-only creators", async t => {
  const base = "https://autoxingtu.api.ali.trih.top/api/v1/queries/v2/";
  const empty = {activity_period_id:67, settlements:[], special_handlings:[]};
  const scenarios = [
    [empty, false],
    [{...empty, settlements:[{content:{作者名称:"测试", 合计:" "}}], special_handlings:[{content:{视频低关联:0}}]}, false],
    [new Response('{"code":"not_found"}',{status:404}), false],
    [new Response("offline",{status:503}), true],
    [{...empty, activity_period_id:68}, true],
    [new TypeError("network error"), true],
  ];
  const calls = [];
  let reply;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push({url,init});
    if (url === base + "koc/search") {
      if (reply instanceof Error) throw reply;
      return reply instanceof Response ? reply : Response.json(reply);
    }
    return Response.json({live_sessions:{data:[{live_room_id:"42"}]}});
  });
  for (const [payload, failed] of scenarios) {
    reply = payload;
    calls.length = 0;
    const result = await api.searchSamo(67,"00123");
    assert.equal(result.kind,"audit");
    assert.equal(result.settlementFailed,failed);
    assert.equal(result.audit.live_sessions.data[0].live_room_id,"42");
    assert.deepEqual(calls.map(c => c.url), [base+"koc/search",base+"audit-extra/search"]);
    for (const {init} of calls) {
      assert.deepEqual(JSON.parse(init.body),{project_id:2,activity_period_id:67,conditions:{key:"00123"},limit:500,offset:0});
      assert.deepEqual(init.headers,{"content-type":"application/json"});
      assert.equal(init.credentials,"omit");
    }
  }
  for (const fields of [{settlements:[{content:{合计:0}}]}, {special_handlings:[{content:{折算pv:0}}]}]) {
    calls.length = 0;
    reply = {...empty,...fields};
    assert.equal((await api.searchSamo(67,"00123")).kind,"bill");
    assert.equal(calls.length,1);
  }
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
