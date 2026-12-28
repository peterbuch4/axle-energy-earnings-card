# Axle Energy Earnings Card

A standalone Home Assistant dashboard card for tracking Axle Energy event earnings. Built around an amber and dark-navy design, with a rolling monthly earnings chart and automatically calculated performance summaries.

A standalone [interactive preview](preview.html) is included. Download the HTML file and open it in a browser to see example data, resize it for mobile, and try the editor.

*Illustrative data only. This card is an independent community project, not affiliated with or endorsed by Axle Energy.*

## Screenshots

Illustrative desktop and mobile-style previews using fictional earnings and the card’s actual monthly chart calculations.

### Desktop view

![Axle Energy Earnings Card showing daily, monthly and lifetime earnings, the monthly bar chart, best month and average completed month](docs/card-preview.png)

### Compact view

![Compact Axle Energy Earnings Card preview](https://raw.githubusercontent.com/peterbuch4/axle-energy-earnings-card/main/docs/mobile-preview.png)

## Features

- Today's earnings, alongside optional upcoming or active event information.
- Current month's estimated earnings and lifetime tracked earnings.
- Monthly bar chart covering up to the last 12 calendar months.
- Best tracked month (including the current estimate) and average completed month.
- Searchable entity selectors in the visual card editor.
- Standalone JavaScript: no button-card or other frontend plugin needed.
- Responsive layout and clear handling of unavailable or missing data.

## Before installing

This is a display card, not an Axle integration. It does not connect to Axle's servers, calculate event rewards from electricity prices, participate in events, charge or discharge batteries, or automatically record payments.

You need three data sources:

| Source | What it should contain |
| --- | --- |
| Today's earnings | A sensor or number helper holding the total event reward for today, in GBP |
| Current month | A sensor or number helper holding month-to-date Axle earnings, in GBP |
| Completed months | An input text helper or sensor attribute containing a JSON object of month keys and amounts |

Optional: sensors for event status, start and end time. You can leave these blank if your integration does not supply them.

Exclude referral payments and unrelated export revenue from all three sources. Reconcile estimates against your Axle account. See the [step-by-step setup guide](examples/README.md) if you do not yet have financial entities.

## Install via Home Assistant Marketplace (HACS custom repository)

[![Open your Home Assistant instance and open a repository in the Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=peterbuch4&repository=axle-energy-earnings-card&category=plugin)

Use the Marketplace button above or follow the manual custom-repository steps below.

1. In Home Assistant, open HACS and select the custom repositories menu.
2. Add `https://github.com/peterbuch4/axle-energy-earnings-card` as a **Dashboard** repository.
3. Download the card and refresh your dashboard/browser.
4. Edit a dashboard, choose **Add card** and search for **Axle Energy Earnings Card**.
5. Select your earnings and history entities using the visual editor.

Installation through Marketplace as a custom Dashboard repository has been tested successfully on the author's live Home Assistant installation. It is not part of the default HACS catalogue. Do not install both a manual resource and a HACS resource.

## Manual installation

Download [axle-energy-earnings-card.js](axle-energy-earnings-card.js), copy it to `/config/www/` and add `/local/axle-energy-earnings-card.js` under Settings → Dashboards → Resources as a JavaScript module. Refresh Home Assistant and add the card via the dashboard editor.

Example YAML (replace all entities with your own):

```yaml
type: custom:axle-energy-earnings-card
title: Axle Energy
today_entity: input_number.axle_event_revenue_today
monthly_entity: input_number.axle_earning_month
history_entity: input_text.axle_monthly_history
status_entity: sensor.axle_vpp_axle_event_window_state
start_entity: sensor.axle_vpp_axle_start_time
end_entity: sensor.axle_vpp_axle_end_time
```

For a sensor attribute rather than a JSON entity state, add `history_attribute: monthly_earnings` (replace with your actual attribute name). For unavailable optional event entities, select the blank option or set the relevant configuration key to `""`.

### Visual editor

Type part of an entity name or ID into a search field, then select the actual entity from its dropdown. The search text itself does not assign an entity. For long-term history, the optional attribute field is recommended.

## Calculations

- The current month is taken from Home Assistant's configured time zone.
- Current-month and future-dated archive entries are ignored so that earnings are never double-counted.
- Lifetime earnings = sum of archived completed months + current estimated month. It reflects tracked months only, not necessarily all payments ever received.
- Best month = highest value among tracked months, including the current estimate.
- Average completed month = average of recorded completed months after excluding leading placeholder zero months before the first paid month.
- The chart displays the most recent 12 calendar months (or fewer if tracking began within that period). Gaps are shown as dashes; unknown months are not silently counted as zero. Archive genuine zero-earning months explicitly.
- Invalid or missing history is flagged; lifetime totals are withheld when the current-month value is unavailable.

## Troubleshooting

- Card not found: verify the JavaScript resource, refresh the browser and avoid loading duplicate copies.
- Dashes in the earnings fields: confirm the selected entities exist and contain numeric amounts in GBP (not pence).
- Monthly history unavailable: confirm the entity state or configured attribute contains a valid JSON object such as `{"2026-10":18.50,"2026-11":24.75}`. Keys must be YYYY-MM and values must be non-negative numbers, not strings.
- Unexpected totals: check that each completed month is archived once, the current month is not included twice, and referrals or grid export revenue are excluded.

## Testing and status

Version 1.0.1 — UK HACS catalogue metadata update. On 19 December 2026, the author installed the card through Marketplace as a custom Dashboard repository, confirmed that the six existing entities were automatically selected in the visual editor, checked the earnings calculations and verified the saved dashboard card in desktop Safari. Automated calculation and rendering tests also passed. The standalone preview uses simulated Home Assistant data. On 20 December 2026, the author also confirmed the card displays correctly on Mac and iPhone and checked live monthly and lifetime totals. Manual installation and other Home Assistant configurations have not yet been tested on a live installation.

Run the dependency-free tests with Node.js:

```sh
node tests/calculations.test.cjs
node tests/render.test.cjs
```

The optional browser smoke test uses Playwright and Chromium. After installing Playwright and its browser, run `node tests/browser-smoke.cjs`. It writes illustrative screenshots into the `docs/` directory.

## ☕ Support this project

If you find this card useful and would like to support future development, you are welcome to buy me a coffee. All contributions are entirely optional and the card will always remain free.

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/peterbuch4)

MIT licence. See [LICENSE](LICENSE).
