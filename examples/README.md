# Creating Axle earnings helpers in Home Assistant

The card reads financial data you already track. The examples below are deliberately independent of any particular Axle integration version: they do not assume that an event state, estimated reward, or payment entity is available.

If you already have daily/monthly totals and a history helper, skip directly to the card's visual editor and select those entities.

## 1. Create daily and monthly financial helpers

Open **Settings → Devices & services → Helpers → Create helper → Number**. Create two helpers:

| Name | Minimum | Maximum | Step | Unit |
| --- | ---: | ---: | ---: | --- |
| Axle Event Revenue Today | 0 | 10000 | 0.01 | £ |
| Axle Earning Month | 0 | 10000 | 0.01 | £ |

The suggested limits are examples; increase them if needed. Set the initial values using the actual totals in your Axle account, not the values in these examples. Check the resulting entity IDs in Developer Tools → States.

If your own integration already provides suitable numeric sensors for today's total and current month-to-date total, use those instead. An individual event reward is not necessarily a daily or monthly total.

## 2. Create a history data source

Short-term option: create a **Text** helper called Axle Monthly History, set maximum length to 255, then enter a JSON object of archived monthly **earnings in pounds** using Developer Tools → Actions → input_text.set_value. For new tracking with no completed months use `{}`.

Example action (replace the entity ID and totals):

```yaml
action: input_text.set_value
target:
  entity_id: input_text.axle_monthly_history
data:
  value: '{"2026-10":18.50,"2026-11":24.75}'
```

The 255-character Home Assistant state limit means text helpers will eventually run out of space. Do not discard old months to fit, because doing so would reduce the card's lifetime and average calculations. Switch to a sensor attribute before this happens.

Long-term option: use the template sensor below in your configuration. This keeps the full archive in a sensor attribute instead of the entity state. Replace the sample totals with your real data and maintain your history at each month-end. If you already have a `template:` section or included template file, merge only the sensor list into it; do not create a duplicate top-level key.

```yaml
template:
  - sensor:
      - name: Axle Monthly Earnings Archive
        unique_id: axle_monthly_earnings_archive
        state: "ready"
        attributes:
          monthly_earnings: >
            {{ {
              "2026-10": 18.50,
              "2026-11": 24.75
            } }}
```

Check your configuration and reload template entities (or restart Home Assistant if needed). Confirm the attribute is present in Developer Tools → States. Choose the archive sensor in the card's editor and enter `monthly_earnings` in History attribute.

## 3. Maintain the totals

- For each day, set the daily helper to the actual or estimated rewards earned that day, including all events. Reset it at the beginning of a new day.
- Update the current month helper with the full month's running total, not just the latest event. Never add the same event twice.
- At the end of a month, record the reconciled completed-month total in the archive under that month key, before resetting the monthly helper to reflect the new month.
- Keep genuine zero-earnings months as explicit zero entries. Do not put future months in the archive or put referral payments in the totals.

You can automate these steps once you know the integration's exact reward entities and reset semantics; the card does not write to these helpers. A universally safe event-to-reward automation cannot be supplied without knowing which sources you use and how their rewards are calculated. If payouts arrive after month-end, update the archived month once the actual figure is known.

## 4. Add the card

Use the visual editor to select your three financial entities and any available event status/start/end sensors.

Example for the long-term archive sensor:

```yaml
type: custom:axle-energy-earnings-card
today_entity: input_number.axle_event_revenue_today
monthly_entity: input_number.axle_earning_month
history_entity: sensor.axle_monthly_earnings_archive
history_attribute: monthly_earnings
status_entity: ""
start_entity: ""
end_entity: ""
```

The examples are illustrative setup configurations; verify the values and entity IDs in your own Home Assistant installation before relying on the totals.
