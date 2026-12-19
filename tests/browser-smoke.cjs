const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const path=require("node:path");
require("node:fs").mkdirSync(path.resolve(__dirname,"../docs"),{recursive:true});
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {}),headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try {
  const page=await browser.newPage({viewport:{width:820,height:1000},deviceScaleFactor:2});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.setContent('<html><head><style>body{font-family:Arial,sans-serif;background:#101522;color:#e7e7e7;padding:20px;margin:0}#card{width:650px;max-width:100%}#editor{--primary-text-color:#e7e7e7;--secondary-text-color:#bac3d1;--card-background-color:#1b2434;--divider-color:#47566c;background:#1b2434;padding:20px;width:550px;max-width:90%;border-radius:12px}</style></head><body><div id="card"></div><div id="editor"></div></body></html>');
  await page.addScriptTag({path:path.resolve(__dirname,"../axle-energy-earnings-card.js")});
  await page.evaluate(()=>{
   const now = new Date(), recent = n => {const date = new Date(now.getFullYear(),now.getMonth()+n,1);return date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0");};
   const history=Object.fromEntries([14.85,21.45,9.38,26.12,18.70,31.25].map((v,i)=>[recent(i-6),v]));
   const states={
     "input_number.axle_event_revenue_today":{state:"3.45",attributes:{friendly_name:"Axle Event Revenue Today"}},
     "input_number.axle_earning_month":{state:"22.60",attributes:{friendly_name:"Axle Earning Month"}},
     "input_text.axle_monthly_history":{state:JSON.stringify(history),attributes:{friendly_name:"Axle Monthly History"}},
     "sensor.axle_vpp_axle_event_window_state":{state:"idle",attributes:{friendly_name:"Axle Event Window State"}},
     "sensor.axle_vpp_axle_start_time":{state:"unknown",attributes:{friendly_name:"Axle Start Time"}},
     "sensor.axle_vpp_axle_end_time":{state:"unknown",attributes:{friendly_name:"Axle End Time"}},
     "sensor.other_revenue":{state:"1.20",attributes:{friendly_name:"Other revenue"}},
   };
   const el=document.createElement("axle-energy-earnings-card");
   const config=el.constructor.getStubConfig({states});
   el.setConfig(config);el.hass={states,config:{time_zone:"Europe/London"}};
   document.querySelector("#card").append(el);
   const editor=el.constructor.getConfigElement();editor.setConfig(config);editor.hass={states};document.querySelector("#editor").append(editor);
   editor.addEventListener("config-changed",e=>window.lastConfig=e.detail.config);
   el.addEventListener("hass-more-info",e=>window.moreInfo=e.detail.entityId);
  });
  const card=page.locator("axle-energy-earnings-card");
  assert.match(await card.locator("ha-card").innerText(),/£3\.45/);
  assert.match(await card.locator("ha-card").innerText(),/£144\.35/);
  await card.screenshot({path:path.resolve(__dirname,"../docs/card-preview.png")});
  await card.locator("button").first().click();assert.equal(await page.evaluate(()=>window.moreInfo),"input_number.axle_event_revenue_today");
  const editor=page.locator("axle-energy-earnings-card-editor");
  await editor.screenshot({path:path.resolve(__dirname,"../docs/editor-preview.png")});
  await editor.locator('[data-search="today_entity"]').fill("other revenue");
  assert.equal(await editor.locator('#select-today_entity option').count(),3);
  await editor.locator('#select-today_entity').selectOption("sensor.other_revenue");
  assert.equal(await page.evaluate(()=>window.lastConfig.today_entity),"sensor.other_revenue");
  await page.setViewportSize({width:390,height:800});
  await card.screenshot({path:path.resolve(__dirname,"../docs/mobile-preview.png")});
  const layout=await card.evaluate(el=>({card:el.shadowRoot.querySelector("ha-card").getBoundingClientRect().width,host:el.getBoundingClientRect().width}));
  assert.ok(layout.card<=layout.host+1);
  assert.deepEqual(errors,[]);
  console.log("Browser smoke tests passed (desktop, mobile, entity search/selection, more-info, no runtime errors).");
 } finally{await browser.close()}
})().catch(error=>{console.error(error);process.exit(1)});
