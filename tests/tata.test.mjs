import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
async function loadTs(path) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const outputText = stripTypeScriptTypes(source);
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
}

test("public period list revalidates and scopes by project without credentials", async t => {
  const { fetchPeriods } = await loadTs("../src/lib/api.ts");
  const rows = [1, 2, 3, 3].map((project_id, i) => ({project_id, activity_period_id:60+i, period:"P"+i}));
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url,"https://autoxingtu.api.ali.trih.top/api/v1/queries/public/projects");
    assert.equal(init.method,"GET");
    assert.equal(init.credentials,"omit");
    assert.equal(init.cache,"no-cache");
    assert.equal(init.headers,undefined);
    return Response.json(rows);
  });
  assert.deepEqual(await fetchPeriods(3), [rows[3],rows[2]]);
});

test("one public summary per project, no author key or audit filters", async t => {
  const { fetchRokSummary, fetchTataPools } = await loadTs("../src/lib/api.ts");
  const rok = { total_play_count:1499144, total_live_exposure_pv:55132 };
  const pool = { total:123, participants:1, cutoffs:[{top:3,value:123}] };
  const tata = {strategy:pool, creative:pool, acu:pool, live:{total:10}, eligibleLive:{total:0,participants:0}};
  const requests = [];
  const replies = [{summary:rok}, tata, {summary:tata}, {summary:{}}, {}];
  t.mock.method(globalThis,"fetch",async (url,init) => {
    assert.equal(url,"https://autoxingtu.api.ali.trih.top/api/v1/queries/public/summary");
    assert.equal(init.method,"POST");
    assert.equal(init.credentials,"omit");
    assert.deepEqual(init.headers,{"content-type":"application/json"});
    requests.push(JSON.parse(init.body));
    return Response.json(replies.shift());
  });
  assert.deepEqual(await fetchRokSummary(68),rok);
  assert.deepEqual(await fetchTataPools(61),tata);
  assert.deepEqual(requests,[{project_id:1,activity_period_id:68},{project_id:3,activity_period_id:61}]);
  assert.deepEqual(await fetchTataPools(61),tata);
  await assert.rejects(fetchTataPools(61),/格式异常/);
  await assert.rejects(fetchRokSummary(68),/格式异常/);
});

test("creator search paginates video and live lists independently and sends the selected project", async () => {
  const { searchByKey } = await loadTs("../src/lib/api.ts");
  const original = globalThis.fetch;
  const bodies = [];
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(init.body); bodies.push(body);
    return new Response(JSON.stringify({ ok: true, videos: { data: body.offset === 0 ? Array.from({ length: 500 }, (_, i) => ({ video_id: String(i) })) : [{ video_id: "500" }], meta: { total: 501 } }, live_sessions: { data: body.offset === 0 ? [{ live_room_id: "a" }] : [], meta: { total: 1 } } }));
  };
  try {
    const result = await searchByKey(30, "test-only", 3);
    assert.equal(result.videos.data.length, 501);
    assert.equal(result.live_sessions.data.length, 1);
    assert.deepEqual(bodies.map(body => body.project_id), [3, 3]);
    assert.deepEqual(bodies.map(body => body.limit), [500, 500]);
  } finally { globalThis.fetch = original; }
});

test("ROK and Tata form, creators and snapshots are isolated while old ROK keys remain valid", async () => {
  const storage = await loadTs("../src/lib/storage.ts");
  const data = new Map();
  globalThis.localStorage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  storage.saveForm({ key: "rok", activityPeriodId: 1 });
  storage.saveForm({ key: "tata", activityPeriodId: 30 }, 3);
  storage.saveCreator({ name: "R", key: "rok" });
  storage.saveCreator({ name: "T", key: "tata" }, 3);
  assert.equal(storage.loadForm().key, "rok");
  assert.equal(storage.loadForm(3).key, "tata");
  assert.equal(storage.loadCreators()[0].name, "R");
  assert.equal(storage.loadCreators(3)[0].name, "T");
  assert.equal(data.has("rok-my-data/form"), true);
  storage.saveSnapshot({ key: "same", activityPeriodId: 30, playCount: 100 }, 1);
  storage.saveSnapshot({ key: "same", activityPeriodId: 30, playCount: 200 }, 3);
  assert.equal(storage.loadSnapshot("same", 30, 1).playCount, 100);
  assert.equal(storage.loadSnapshot("same", 30, 3).playCount, 200);
});

test("effective live days sum passed sessions and include exactly one hour", async () => {
  const { aggregateLiveDays } = await loadTs("../src/lib/metrics.ts");
  const two = [{ start_time: "2026-10-01T10:00:00", live_duration_seconds: 1800 }, { start_time: "2026-10-01T11:00:00", live_duration_seconds: 1800 }];
  assert.equal(aggregateLiveDays([two[0], {...two[1],live_duration_seconds:1799}]).get("2026-10-01").valid, false);
  assert.equal(aggregateLiveDays(two).get("2026-10-01").valid, true);
  assert.equal(aggregateLiveDays([...two, { start_time: "2026-10-01T12:00:00", live_duration_seconds: 1 }]).get("2026-10-01").valid, true);
});

test("missing ACU is excluded from weighted denominator and route resolution is exact", async () => {
  const { weightedAcu } = await loadTs("../src/lib/metrics.ts");
  assert.equal(weightedAcu([{ acu: null, live_duration_seconds: 3600 }, { acu: 10, live_duration_seconds: 3600 }, { acu: 30, live_duration_seconds: 7200 }]), 70 / 3);
  const { resolveProject } = await loadTs("../src/lib/projects.ts");
  assert.equal(resolveProject("/tata/", "?act=61").id, 3);
  assert.equal(resolveProject("/q", "?period=3&act=61").id, 3);
  assert.equal(resolveProject("/q", "?period=1&act=10").id, 1);
  assert.equal(resolveProject("/rok"), null);
  assert.equal(resolveProject("/unknown"), null);
  assert.equal(resolveProject("/", "?period=3&act=61").id, 3);
  assert.equal(resolveProject("/", "?period=1&act=10").id, 1);
  assert.equal(resolveProject("/"), null);
  assert.equal(resolveProject("/", "?period=unknown"), null);
  assert.equal(resolveProject("/rok", "?period=3&act=61"), null);
  for (const search of ["", "?act=61", "?period=3", "?period=3&act=no", "?period=3&act=61&act=10", "?period=3&period=1&act=61", "?period=03&act=61"]) assert.equal(resolveProject("/q", search), null);
  assert.equal(resolveProject("/tata", "?period=1&act=61"), null);
});

test("act links accept only positive safe integer IDs", async () => {
  const { activityFromSearch } = await loadTs("../src/lib/projects.ts");
  assert.equal(activityFromSearch("?act=61"), 61);
  for (const value of ["", "?act=abc", "?act=1.5", "?act=-1", "?act=0", "?act=61x", "?act=9007199254740992"]) assert.equal(activityFromSearch(value), null);
});

test("Tata restores only the latest matching result for less than three minutes", async t => {
  const storage = await loadTs("../src/lib/storage.ts");
  const data = new Map();
  globalThis.localStorage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const now = 1_800_000_000_000;
  const clock = t.mock.method(Date, "now", () => now);
  const response = { videos: { data: [] }, live_sessions: { data: [] } };
  const old = { key: "id", activityPeriodId: 60, response, pools: null, updatedAt: now - 1 };
  const latest = { ...old, activityPeriodId: 61, updatedAt: now };
  data.set("tata-my-data/results", JSON.stringify([latest, old]));
  assert.equal(storage.loadTataQuery("id", 60), null);
  assert.deepEqual(JSON.parse(data.get("tata-my-data/results")), [latest]);

  storage.saveTataQuery({ ...latest, key: "new-id" });
  storage.saveTataQuery(old);
  assert.equal(storage.loadTataQuery("id", 61), null);
  clock.mock.mockImplementation(() => now + 179_999);
  assert.equal(storage.loadTataQuery("new-id", 61)?.activityPeriodId, 61);
  clock.mock.mockImplementation(() => now + 180_000);
  assert.equal(storage.loadTataQuery("new-id", 61), null);
  assert.deepEqual(JSON.parse(data.get("tata-my-data/results")), []);
  storage.savePeriods([{ project_id: 3, activity_period_id: 61 }], 3);
  assert.equal(storage.loadPeriods(3)[0].activity_period_id, 61);
  assert.equal(storage.loadPeriods(1).length, 0);
});

