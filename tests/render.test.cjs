const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch({
    ...(process.env.CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH }
      : {}),
  });
  try {
    const page = await browser.newPage({ timezoneId: "Europe/London" });
    await page.setContent("<!doctype html><html><body></body></html>");
    await page.addScriptTag({ path: path.resolve(__dirname, "../axle-energy-earnings-card.js") });
    const result = await page.evaluate(() => {
      const Card = customElements.get("axle-energy-earnings-card");
      const el = document.createElement("axle-energy-earnings-card");
      document.body.append(el);
      const cfg = {
        type: "custom:axle-energy-earnings-card",
        title: "<script>alert(1)</script>",
        today_entity: "sensor.today",
        monthly_entity: "sensor.month",
        history_entity: "input_text.history",
      };
      const hass = {
        states: {
          "sensor.today": { state: "2.35" },
          "sensor.month": { state: "12.25" },
          "input_text.history": { state: '{"2026-01":15}' },
        },
        config: { time_zone: "Europe/London" },
      };
      el.setConfig(cfg);
      el.hass = hass;
      const root = el.shadowRoot;
      const initialHTML = root.innerHTML;
      const literalTitle = root.querySelector(".header span").textContent;
      const hasInjectedScript = !!root.querySelector("script");
      const originalCard = root.querySelector("ha-card");
      const originalStyle = root.querySelector("style");
      const originalButton = root.querySelector('[data-entity="sensor.today"]');
      const originalChart = root.querySelector(".chart-scroll svg");
      originalButton.focus();
      el.hass = { ...hass, states: { ...hass.states, "sensor.today": { state: "3.45" } } };
      const updatedHTML = root.innerHTML;
      const stableCard = root.querySelector("ha-card") === originalCard;
      const stableStyle = root.querySelector("style") === originalStyle;
      const stableButton = root.querySelector('[data-entity="sensor.today"]') === originalButton;
      const stableChart = !!originalChart && root.querySelector(".chart-scroll svg") === originalChart;
      const keptFocus = root.activeElement === originalButton;
      let moreInfoEntity;
      el.addEventListener("hass-more-info", event => { moreInfoEntity = event.detail.entityId; });
      originalButton.click();

      // An unchanged state update must not replace the DOM either.
      const observer = new MutationObserver(() => {});
      observer.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
      el.hass = { ...hass, states: { ...hass.states, "sensor.today": { state: "3.45" } } };
      const unchangedMutations = observer.takeRecords().length;
      observer.disconnect();

      el.hass = { states: {}, config: {} };
      const unavailableHTML = root.innerHTML;
      el.hass = hass;
      const recoveredHTML = root.innerHTML;

      const editor = Card.getConfigElement();
      document.body.append(editor);
      editor.setConfig(cfg);
      editor.hass = {
        states: {
          "sensor.today": { state: "2.35", attributes: { friendly_name: "<img onerror=alert(1)>" } },
          "sensor.other": { state: "9", attributes: { friendly_name: "Other earnings" } },
        },
      };
      const editorHTML = editor.shadowRoot.innerHTML;
      return {
        initialHTML, literalTitle, hasInjectedScript, updatedHTML, stableCard, stableStyle,
        stableButton, stableChart, keptFocus, moreInfoEntity, unchangedMutations,
        unavailableHTML, recoveredHTML, editorHTML,
        hasInjectedImage: !!editor.shadowRoot.querySelector("img"),
        searchMatch: editor.options("today_entity", ["sensor"], "other"),
        searchMiss: editor.options("today_entity", ["sensor"], "missing"),
      };
    });
    assert.ok(result.initialHTML.includes("£2.35"));
    assert.ok(result.initialHTML.includes("£12.25"));
    assert.ok(result.initialHTML.includes("Monthly Axle Earnings"));
    assert.equal(result.literalTitle, "<script>alert(1)</script>");
    assert.equal(result.hasInjectedScript, false);
    assert.ok(result.updatedHTML.includes("£3.45"));
    assert.ok(!result.updatedHTML.includes("£2.35"));
    assert.equal(result.stableCard, true, "Live updates must preserve the card DOM");
    assert.equal(result.stableStyle, true);
    assert.equal(result.stableButton, true);
    assert.equal(result.stableChart, true);
    assert.equal(result.keptFocus, true);
    assert.equal(result.moreInfoEntity, "sensor.today");
    assert.equal(result.unchangedMutations, 0);
    assert.ok(result.unavailableHTML.includes("Monthly history unavailable"));
    assert.ok(result.unavailableHTML.includes("—"));
    assert.ok(result.recoveredHTML.includes("£2.35"));
    assert.ok(result.editorHTML.includes("sensor.today"));
    assert.ok(result.editorHTML.includes("sensor.other"));
    assert.equal(result.hasInjectedImage, false);
    assert.ok(result.searchMatch.includes("sensor.other"));
    assert.ok(!result.searchMiss.includes("sensor.other"));
    console.log("Card rendering, live DOM updates, configuration, unavailable-data and escaping tests passed.");
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
