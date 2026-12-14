import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
import { preview } from "vite";
import { mkdir, readFile } from "node:fs/promises";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
const server = await preview({ preview: { port: 4187, host: "127.0.0.1" } });
await mkdir("artifacts",{recursive:true});
const config = JSON.parse(await readFile(new URL("../src/bitable.json", import.meta.url), "utf8"));
const local = JSON.parse(await readFile(new URL("../src/bitable.local.json", import.meta.url), "utf8").catch(() => "{}"));
let browser;
try {
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge", headless: true });
  for (const width of [390, 1440, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 850 }, reducedMotion:"reduce", ...(width < 600 ? {isMobile:true, hasTouch:true, userAgent:"Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 MicroMessenger/8.0.50"} : {}) });
    page.setDefaultTimeout(5000);
    let confirmed = false, logs = 0, detailCalls = 0, fail = true;
    const actions = [];
    let requestApp;
    await page.route("**/*", route => {
      const req=route.request(), url = req.url();
      if (url.endsWith("/projects")) return route.fulfill({ json: [{ project_id: 2, activity_period_id: 67, period: "万龙11月18期" }] });
      if (new URL(url).pathname.endsWith("/query-log")) {
        const log = req.postDataJSON();
        assert.equal(log.项目, "SAMO");
        assert.ok(/^0000[1-4]$/.test(log.查询KEY));
        const destination = new URL(url);
        assert.equal(destination.origin, "https://h3reader.ali.trih.top");
        assert.equal(destination.searchParams.get("table"), local.logTable ?? config.logTable);
        requestApp = decodeURIComponent(destination.pathname.split("/")[3]);
        assert.ok(requestApp);
        logs++;
        return route.fulfill({status:204});
      }
      if (url.endsWith("/search")) {
        const {project_id,activity_period_id,conditions}=req.postDataJSON();
        assert.equal(project_id,2);assert.equal(activity_period_id,67);assert.ok(!req.headers().authorization);
        const live = conditions.key === "00001";
        const mixed = conditions.key === "00003";
        const adjusted = conditions.key === "00004";
        if (url.endsWith("/koc/search")) {
          const content = live ? { 作者名称:"测试创作者", 合计:"0.00 ", pv:22143, 直播场次:40,直播天数:26,平均ACU:17.96555886, "直播时长(h)":56.15861111 } : {作者名称:"万龙测试创作者", 合计:"8500.00 ", 投稿量:44, 播放量:345069, 条均:7842.477273};
          Object.assign(content,{直播激励:0,视频激励:0,权益奖金:0,"合计（含手续费）":9999});
          if (mixed) Object.assign(content,{合计:"11100.00 ",视频激励:4100,直播激励:7000,pv:213107,平均ACU:33.14591341,pv排名:"2",acu排名:"29"});
          if (adjusted) Object.assign(content,{合计:"721.07 ",视频激励:0,直播激励:721.07,pv:39743,平均ACU:24.28085157,投稿量:0,播放量:0,条均:0});
          return route.fulfill({json:{activity_period_id:67,settlements:[{koc_uid:"1", content}],special_handlings:(live || adjusted)?[{koc_uid:"1",content:{折算pv:0.4,直播备注:adjusted?"千川刷量":"低质量直播主要靠流量工具PV进行折算"}}]:[]}});
        }
        detailCalls++;
        return live ? route.fulfill({status:404,json:{code:"not_found"}}) : route.fulfill({json:{ok:true,videos:{data:[{author_name:"万龙测试创作者",audit_result:"审核通过",latest_metric:{play_count:123}}],meta:{total:1}}}});
      }
      if(!url.includes("/status?table=")) return route.continue();
      const destination = new URL(url);
      assert.equal(destination.origin, "https://h3reader.ali.trih.top");
      assert.match(destination.pathname, /^\/public\/bitable\/[^/]+\/status$/);
      assert.ok(destination.searchParams.get("table") === (local.confirmationTable ?? config.confirmationTable));
      assert.ok(decodeURIComponent(destination.pathname.split("/")[3]) === requestApp);
      const {action,UID,项目,期次}=req.postDataJSON();
      assert.equal(项目,"SAMO");assert.equal(期次,"67");assert.ok(!req.headers().authorization);
      actions.push(action);
      if(action==="confirm" && fail){fail=false;return route.fulfill({status:503,json:{}});}
      if(action==="confirm")confirmed=true;
      return route.fulfill({json:{data:{queried:true,confirmed:UID==="00001" && confirmed}}});
    });
    const click = name => page.getByRole("button", { name, exact: true }).click();
    const start = async uid => {
      await page.getByRole("textbox").fill(uid);
      await click("立即查询");
      await page.getByRole("heading",{name:"创作者结算单"}).waitFor();
    };
    await page.goto(server.resolvedUrls.local[0] + "q?period=2&act=67");
    await start("00001");
    await page.locator(".bill-total").getByText("¥0.00").waitFor();
    await page.getByText("特殊处理").waitFor();
    assert.equal(await page.locator(".bill-lines dd").count(),0);
    assert.equal(await page.getByText("¥9,999.00").count(),0);
    await page.getByRole("button",{name:"确认数据"}).waitFor();
    assert.equal(detailCalls,0);
    await page.screenshot({path:"artifacts/bill-live-"+width+".png",fullPage:true});
    await page.locator("summary").click();
    await page.getByText("本期暂无作品审核明细").waitFor();
    await page.locator("summary").click();
    await click("确认数据");await page.screenshot({path:"artifacts/confirm-"+width+".png"});await click("返回核对");assert.deepEqual(actions,["query"]);
    await click("确认数据");await click("确认提交");await click("重新同步");
    await click("确认数据");await click("确认提交");await page.getByText("✓ 已确认").waitFor();
    await page.reload();await start("00001");await page.getByText("✓ 已确认").waitFor();
    confirmed=false;
    await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
    await page.getByRole("button",{name:"确认数据"}).waitFor();
    await page.locator(".bill-nav button").click(); await start("00002");
    await page.getByText("¥8,500.00").waitFor();
    await page.getByRole("button",{name:"确认数据"}).waitFor();
    assert.equal(await page.getByText("特殊处理").count(),0);
    await page.screenshot({path:"artifacts/bill-video-"+width+".png",fullPage:true});
    await page.locator("summary").click();await page.getByText("视频数据",{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    assert.equal(await page.locator(".bill-lines dd").count(),0);
    await page.locator(".bill-nav button").click();await start("00003");
    await page.getByText("¥11,100.00").waitFor();
    await page.getByRole("button",{name:"确认数据"}).waitFor();
    assert.deepEqual(await page.locator(".bill-lines dd").allTextContents(),["¥4,100.00","¥7,000.00"]);
    await page.screenshot({path:"artifacts/bill-mixed-"+width+".png",fullPage:true});
    await page.locator("summary").click();
    await page.getByText("直播 ACU 排名").waitFor();
    await page.getByText("视频数据",{exact:true}).waitFor();
    await page.screenshot({path:"artifacts/bill-details-"+width+".png",fullPage:true});
    await page.locator(".bill-nav button").click();await start("00004");
    await page.getByText("千川刷量").waitFor();
    await page.getByRole("button",{name:"确认数据"}).waitFor();
    assert.deepEqual(await page.locator(".bill-lines dd").allTextContents(),["¥721.07"]);
    await page.screenshot({path:"artifacts/bill-adjusted-"+width+".png",fullPage:true});
    assert.equal(logs,5);assert.equal(detailCalls,3);
    await page.close();console.log("Receipt, details, confirmation passed at",width);
  }
} finally { await browser?.close(); await server.close(); }
