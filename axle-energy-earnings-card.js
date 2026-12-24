// Axle Energy Earnings Card v1.0.2
// Standalone Home Assistant custom card. No button-card or external dependencies.
(() => {
  "use strict";
  const CARD = "axle-energy-earnings-card";
  const EDITOR = CARD + "-editor";
  const DEFAULTS = {
    title: "Axle Energy",
    today_entity: "input_number.axle_event_revenue_today",
    monthly_entity: "input_number.axle_earning_month",
    history_entity: "input_text.axle_monthly_history",
    history_attribute: "",
    status_entity: "sensor.axle_vpp_axle_event_window_state",
    start_entity: "sensor.axle_vpp_axle_start_time",
    end_entity: "sensor.axle_vpp_axle_end_time",
  };
  const FIELDS = [
    ["today_entity", "Today's earnings (£)", ["sensor", "input_number"], true],
    ["monthly_entity", "Current month earnings (£)", ["sensor", "input_number"], true],
    ["history_entity", "Monthly earnings history", ["sensor", "input_text"], true],
    ["status_entity", "Axle event status", ["sensor", "input_select", "binary_sensor"], false],
    ["start_entity", "Next event start time", ["sensor", "input_datetime"], false],
    ["end_entity", "Event end time", ["sensor", "input_datetime"], false],
  ];
  const esc = value => String(value ?? "").replace(/[&<>"']/g, x =>
    ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[x]);
  const validMonth = s => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
  const finite = v => typeof v === "number" && Number.isFinite(v) && v >= 0;
  const parseMoney = raw => {
    if ((typeof raw !== "number" && typeof raw !== "string") || !String(raw).trim()) return NaN;
    const value = Number(raw);
    return finite(value) ? value : NaN;
  };
  const pounds = value => finite(value) ? "£" + value.toFixed(2) : "—";
  const formatter = (date, options, zone) => {
    try { return date.toLocaleString("en-GB", {...options, ...(zone ? {timeZone:zone} : {})}); }
    catch { return date.toLocaleString("en-GB", options); }
  };
  const localMonthKey = (date, zone) => {
    try {
      const parts = new Intl.DateTimeFormat("en-GB", {year:"numeric",month:"2-digit",...(zone ? {timeZone: zone} : {})}).formatToParts(date);
      return parts.find(p=>p.type==="year").value + "-" + parts.find(p=>p.type==="month").value;
    } catch {
      return date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0");
    }
  };
  const monthDate = key => {
    const [year,month] = key.split("-").map(Number);
    return new Date(Date.UTC(year, month-1, 1, 12));
  };
  const shiftMonth = (key, months) => {
    const date = monthDate(key);
    date.setUTCMonth(date.getUTCMonth()+months);
    return date.toISOString().slice(0,7);
  };
  const monthLabel = (key, type="short") => formatter(monthDate(key), {month:type}, "UTC");
  const monthFull = key => monthLabel(key) + " " + key.slice(0,4);
  const historyFrom = (entity, attribute) => {
    const raw = attribute ? entity?.attributes?.[attribute] : entity?.state;
    if (raw == null || raw === "" || ["unknown","unavailable","none"].includes(raw)) return null;
    let parsed;
    try { parsed = typeof raw === "string" ? JSON.parse(raw) : raw; } catch { return null; }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    // Reject malformed entries instead of silently undercounting lifetime earnings.
    if (!Object.entries(parsed).every(([key,val]) => validMonth(key) && finite(val))) return null;
    return parsed;
  };
  const derive = (states, config, now = new Date(), zone) => {
    const current = localMonthKey(now, zone);
    const today = parseMoney(states[config.today_entity]?.state);
    const monthly = parseMoney(states[config.monthly_entity]?.state);
    const archived = historyFrom(states[config.history_entity], config.history_attribute);
    const month = monthLabel(current,"long");
    const state = states[config.status_entity]?.state?.toLowerCase();
    const start = states[config.start_entity]?.state;
    const end = states[config.end_entity]?.state;
    const time = (raw, options) => {
      if (!raw || !/\d{4}-\d{2}-\d{2}/.test(raw)) return "";
      const date = new Date(raw);
      return Number.isNaN(date.getTime()) ? "" : formatter(date, options, zone);
    };
    let event = "Today’s earnings";
    if (["active","in_progress","on"].includes(state)) {
      const until = time(end,{hour:"2-digit",minute:"2-digit"});
      event = until ? "EVENT ACTIVE · ends " + until : "EVENT ACTIVE";
    } else if (state === "upcoming") {
      const when = time(start,{weekday:"short",hour:"2-digit",minute:"2-digit"});
      event = when ? "Next event " + when : "Event upcoming";
    }
    const result = {current,today,monthly,month,event,history:[],lifetime:NaN,best:null,average:NaN,notice:""};
    if (archived === null) {
      result.notice = "Monthly history unavailable. Select a history entity with valid JSON month totals.";
      return result;
    }
    const completed = Object.entries(archived).filter(([key])=>key<current).sort(([a],[b])=>a.localeCompare(b));
    // Preserve the original rule: exclude placeholder zero months before the first paid month.
    const first = completed.findIndex(([,value])=>value>0);
    const past = first < 0 ? [] : completed.slice(first);
    const all = [...past];
    if (finite(monthly)) all.push([current,monthly]);
    const historyIndex = new Map(all);
    const firstMonth = all[0]?.[0] || current;
    const startMonth = [firstMonth,shiftMonth(current,-11)].sort().at(-1);
    for (let key=startMonth; key<=current; key=shiftMonth(key,1)) {
      result.history.push({key, value:historyIndex.has(key) ? historyIndex.get(key) : null});
    }
    if (!finite(monthly)) result.notice = "Current month earnings unavailable; lifetime total is withheld.";
    else result.lifetime = all.reduce((sum,[,value])=>sum+value,0);
    result.best = all.length ? all.reduce((a,b)=>b[1]>a[1]?b:a) : null;
    result.average = past.length ? past.reduce((sum,[,value])=>sum+value,0)/past.length : NaN;
    return result;
  };
  function chart(data) {
    if (!data.history.length) return "";
    const {history,current,best} = data;
    const W=600,H=190,L=42,R=12,T=22,B=27,plotW=W-L-R,plotH=H-T-B;
    const maximum=Math.max(0,...history.map(p=>p.value??0));
    const step=Math.max(5,Math.ceil(maximum/4/5)*5);
    const yMax=Math.max(step,Math.ceil(maximum/step)*step);
    const ticks=Math.min(5,Math.round(yMax/step));
    const y=v=>T+(1-v/yMax)*plotH, bottom=y(0);
    const spacing=plotW/history.length,barWidth=Math.min(48,spacing*0.62);
    const grid=Array.from({length:ticks+1},(_,i)=>{
      const v=i*step, yy=y(v);
      const label=v>=1000 ? "£"+Number((v/1000).toFixed(1))+"k" : "£"+v;
      return `<line x1="${L}" x2="${W-R}" y1="${yy}" y2="${yy}" stroke="#fff" stroke-opacity="${i===0?.22:.08}" stroke-dasharray="${i===0?"0":"3 4"}"/><text x="${L-7}" y="${yy+4}" text-anchor="end" font-size="11" fill="#9aa0a6">${label}</text>`;
    }).join("");
    const bars=history.map((p,i)=>{
      const cx=L+spacing*(i+.5), isBest=best?.[0]===p.key;
      const yy=y(p.value??0), height=bottom-yy;
      const label=p.key.slice(0,4)!==current.slice(0,4) ? monthLabel(p.key)+" "+p.key.slice(2,4) : monthLabel(p.key);
      const amount=typeof p.value==="number" ? pounds(p.value) : "—";
      const mark=p.value===null ? `<text x="${cx}" y="${bottom-7}" text-anchor="middle" font-size="11" fill="#9aa0a6">—<title>${monthFull(p.key)}: no data</title></text>` :
      `<rect x="${cx-barWidth/2}" y="${yy}" width="${barWidth}" height="${height}" rx="4" fill="url(#axleMonthlyFill)" stroke="#ffb74d" stroke-opacity="${isBest?.95:.35}" stroke-width="${isBest?1.5:.8}"><title>${monthFull(p.key)}: ${amount}${p.key===current?" (estimate)":""}</title></rect><text x="${cx}" y="${yy-7}" text-anchor="middle" font-size="${history.length>9?10:12}" font-weight="700" fill="#ffb74d">${amount}</text>`;
      return mark+`<text x="${cx}" y="${H-9}" text-anchor="middle" font-size="11" fill="#c7b8d8">${label}</text>`;
    }).join("");
    return `<div class="chart-scroll"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Monthly earnings in pounds. Missing months shown with a dash."><defs><linearGradient id="axleMonthlyFill" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#ffb74d" stop-opacity=".95"/><stop offset="100%" stop-color="#ff9800" stop-opacity=".22"/></linearGradient></defs>${grid}${bars}</svg></div>`;
  }
  const STYLE = `
    :host{display:block;font-family:var(--primary-font-family,Roboto,Arial,sans-serif)}
    *{box-sizing:border-box}
    ha-card{background:radial-gradient(circle at top left,rgba(255,152,0,.18) 0%,rgba(20,26,46,.97) 36%,rgba(8,12,24,.99) 100%);border-radius:18px;padding:16px;border:1px solid rgba(255,152,0,.45);border-top:3px solid rgba(255,152,0,.65);box-shadow:0 0 18px rgba(255,152,0,.12);display:block;overflow:hidden;color:#efd1ae;container-type:inline-size}
    .header{display:flex;gap:8px;align-items:center;color:#ffb74d;margin-bottom:14px;font-size:23px;font-weight:800}
    .bolt{width:23px;height:23px;flex:none;fill:currentColor}
    .metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
    .metric{min-width:0}
    .metric+.metric{border-left:1px solid rgba(255,152,0,.25);padding-left:12px}
    .caption,.chart-title{font-size:12px;font-weight:600;color:#efd1ae}
    .amount{font-size:23px;font-weight:800;color:#ffb74d;margin-top:4px;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
    .detail{font-size:10px;color:#d8b78f;margin-top:5px}
    .divider{border-top:1px solid rgba(255,152,0,.18);margin:14px 0 12px}
    .divider.lower{margin:5px 0 10px}
    .chart-title{margin-bottom:5px}
    .chart-scroll{overflow-x:auto;overflow-y:hidden}
    .chart-scroll svg{display:block;width:100%;height:auto;max-height:200px;overflow:visible}
    .stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
    .stat{background:rgba(255,152,0,.05);border:1px solid rgba(255,152,0,.20);border-radius:10px;padding:9px 12px;min-width:0}
    .stat .caption{font-size:11px;font-weight:400}
    .stat .amount{font-size:21px}
    .footer{font-size:10px;text-align:center;color:#9aa0a6;margin-top:10px}
    .notice{border:1px solid rgba(255,152,0,.35);border-radius:8px;padding:8px;margin:8px 0;color:#efd1ae;font-size:12px}
    .metric-button{padding:0;border:0;text-align:left;background:none;display:block;color:inherit;font:inherit;width:100%;cursor:pointer}
    .metric-button:focus-visible{outline:2px solid #ffb74d;outline-offset:3px;border-radius:3px}
    @container(max-width:370px){.amount{font-size:clamp(16px,6cqw,23px)}.caption{font-size:11px}.metric+.metric{padding-left:8px}.metrics{gap:7px}.stat .amount{font-size:19px}.stat{padding:8px}.chart-scroll svg{min-width:300px;max-height:none}}
    @container(max-width:280px){.metrics{grid-template-columns:1fr}.metric+.metric{border-left:0;border-top:1px solid rgba(255,152,0,.22);padding:8px 0 0}.stats{grid-template-columns:1fr}}
  `;

function patchAxleMarkup(root, markup) {
  if (!root.__stableMarkupCache) {
    Object.defineProperty(root, '__stableMarkupCache', { value: { html: null }, configurable: true });
  }
  const cache = root.__stableMarkupCache;
  if (cache.html === markup) return;
  const template = document.createElement('template');
  template.innerHTML = markup;
  const sameKind = (a, b) => a && b && a.nodeType === b.nodeType &&
    (a.nodeType !== 1 || (a.localName === b.localName && a.namespaceURI === b.namespaceURI));
  function syncNode(current, desired) {
    if (current.nodeType !== 1) {
      if (current.nodeValue !== desired.nodeValue) current.nodeValue = desired.nodeValue;
      return;
    }
    for (const attr of Array.from(current.attributes)) {
      // Native details is user-controlled; HA custom elements may own extra attributes.
      if ((current.localName === 'details' && attr.name === 'open') ||
          (current.localName.includes('-') && !desired.hasAttributeNS(attr.namespaceURI, attr.localName))) continue;
      if (!desired.hasAttributeNS(attr.namespaceURI, attr.localName)) {
        current.removeAttributeNS(attr.namespaceURI, attr.localName);
      }
    }
    for (const attr of Array.from(desired.attributes)) {
      if (current.getAttributeNS(attr.namespaceURI, attr.localName) !== attr.value) {
        current.setAttributeNS(attr.namespaceURI, attr.name, attr.value);
      }
    }
    syncChildren(current, desired);
  }
  function syncChildren(current, desired) {
    const children = Array.from(desired.childNodes);
    let node = current.firstChild;
    for (const next of children) {
      if (sameKind(node, next)) {
        syncNode(node, next);
        node = node.nextSibling;
      } else {
        // Reuse a later matching node (for example an open Predbat details panel).
        let match = node;
        while (match && !sameKind(match, next)) match = match.nextSibling;
        if (match) {
          current.insertBefore(match, node);
          syncNode(match, next);
          node = match.nextSibling;
        } else {
          current.insertBefore(next.cloneNode(true), node);
        }
      }
    }
    while (node) {
      const following = node.nextSibling;
      node.remove();
      node = following;
    }
  }
  syncChildren(root, template.content);
  cache.html = markup;
}

  class AxleCard extends HTMLElement {
    constructor(){ super(); this.attachShadow({mode:"open"}); }
    static getConfigElement(){ return document.createElement(EDITOR); }
    static getStubConfig(hass){
      const config={type:"custom:"+CARD};
      for(const [key] of FIELDS) config[key]=hass?.states?.[DEFAULTS[key]] ? DEFAULTS[key] : "";
      return config;
    }
    setConfig(config){ this._config={...DEFAULTS,...config}; this.render(); }
    set hass(hass){ this._hass=hass; this.render(); }
    getCardSize(){return 5;}
    getGridOptions(){return {rows:5,columns:12,min_columns:6,min_rows:5};}
    connectedCallback(){this.render();}
    render(){
      if(!this._config || !this._hass) return;
      const data=derive(this._hass.states,this._config,new Date(),this._hass.config?.time_zone);
      const metric=(label,value,detail,entity)=> {
        const content=`<div class="caption">${esc(label)}</div><div class="amount">${pounds(value)}</div><div class="detail">${esc(detail)}</div>`;
        return `<div class="metric">${entity && this._hass.states[entity] ? `<button class="metric-button" data-entity="${esc(entity)}" aria-label="${esc(label)}: ${pounds(value)}. More information">${content}</button>`:content}</div>`;
      };
      const stat=(label,value)=>`<div class="stat"><div class="caption">${esc(label)}</div><div class="amount">${pounds(value)}</div></div>`;
      patchAxleMarkup(this.shadowRoot, `<style>${STYLE}</style><ha-card><div class="header"><svg class="bolt" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 21h-1l1-7H5l8-11h1l-1 7h6z"/></svg><span>${esc(this._config.title||DEFAULTS.title)}</span></div><div class="metrics">${metric("Today's Earnings",data.today,data.event,this._config.today_entity)}${metric("Monthly Earnings",data.monthly,data.month+" · Estimated",this._config.monthly_entity)}${metric("Lifetime Earnings",data.lifetime,"Includes current estimate")}</div><div class="divider"></div><div class="chart-title">Monthly Axle Earnings · Last 12 months</div>${data.notice?`<div class="notice" role="status">${esc(data.notice)}</div>`:""}${chart(data)}<div class="divider lower"></div><div class="stats">${stat("Best Month"+(data.best?" · "+monthFull(data.best[0])+(data.best[0]===data.current?" (est.)":""):""),data.best?.[1])}${stat("Average Completed Month",data.average)}</div><div class="footer">Recorded earnings · Estimates until reconciled · Referral excluded</div></ha-card>`);
      this.shadowRoot.querySelectorAll("button[data-entity]").forEach(button=>{button.onclick=()=>{
        this.dispatchEvent(new CustomEvent("hass-more-info",{detail:{entityId:button.dataset.entity},bubbles:true,composed:true}));
      };});
    }
  }
  class AxleEditor extends HTMLElement {
    constructor(){super();this.attachShadow({mode:"open"});this._search={};}
    setConfig(config){this._config={...DEFAULTS,...config};this.render();}
    set hass(hass){const changed=!this._hass || Object.keys(hass.states).length!==Object.keys(this._hass.states).length;this._hass=hass;if(changed || !this.shadowRoot.children.length)this.render();}
    connectedCallback(){this.render();}
    update(key,value){
      this._config={...this._config,[key]:value,type:"custom:"+CARD};
      this.dispatchEvent(new CustomEvent("config-changed",{detail:{config:{...this._config}},bubbles:true,composed:true}));
    }
    options(key,domains,search=""){
      const selected=this._config[key]||"", q=search.toLowerCase().trim();
      const entities=Object.entries(this._hass?.states||{}).filter(([id,e])=>domains.includes(id.split(".")[0]) && (!q||(id+" "+(e.attributes?.friendly_name||"")).toLowerCase().includes(q)));
      entities.sort(([a],[b])=>a.localeCompare(b));
      if(selected && !entities.some(([id])=>id===selected)) entities.unshift([selected,this._hass?.states[selected]]);
      return `<option value="" ${!selected?"selected":""}>Select an entity…</option>`+entities.map(([id,e])=>`<option value="${esc(id)}" ${id===selected?"selected":""}>${esc(e?.attributes?.friendly_name ? e.attributes.friendly_name+" ("+id+")" : id)}</option>`).join("");
    }
    render(){
      if(!this._config)return;
      const fields=FIELDS.map(([key,label,domains,required])=>`<div class="field"><label for="select-${key}">${esc(label)} ${required?"(required)":"(optional)"}</label><input aria-label="Search ${esc(label)}" data-search="${key}" placeholder="Search entity ID or friendly name" value="${esc(this._search[key]||"")}"><select id="select-${key}" data-key="${key}">${this.options(key,domains,this._search[key])}</select></div>`).join("");
      this.shadowRoot.innerHTML=`<style>:host{display:block;color:var(--primary-text-color);font-family:var(--primary-font-family,Roboto,sans-serif)}.field{display:grid;gap:6px;margin-bottom:14px}label{font-weight:600;font-size:14px}input,select{box-sizing:border-box;width:100%;min-width:0;background:var(--card-background-color,var(--primary-background-color,#fff));color:var(--primary-text-color,#222);border:1px solid var(--divider-color,#888);border-radius:6px;padding:10px;font:inherit}p{font-size:12px;color:var(--secondary-text-color);margin:0 0 14px}</style><div class="field"><label for="title">Card title</label><input id="title" data-text="title" value="${esc(this._config.title)}"></div><p>Search for a helper or sensor and choose it in the dropdown. All amounts must be in pounds, excluding referral rewards.</p>${fields}<div class="field"><label for="attr">History attribute (optional)</label><input id="attr" data-text="history_attribute" placeholder="Leave empty to use entity state" value="${esc(this._config.history_attribute)}"></div><p>History should be a JSON object with month keys (YYYY-MM) and numeric GBP totals, or a sensor attribute containing that object.</p>`;
      for(const elt of this.shadowRoot.querySelectorAll("[data-search]")) elt.addEventListener("input",()=>{
        const key=elt.dataset.search;this._search[key]=elt.value;
        const domains=FIELDS.find(f=>f[0]===key)[2];
        this.shadowRoot.querySelector("#select-"+key).innerHTML=this.options(key,domains,elt.value);
      });
      for(const elt of this.shadowRoot.querySelectorAll("select[data-key]")) elt.addEventListener("change",()=>this.update(elt.dataset.key,elt.value));
      for(const elt of this.shadowRoot.querySelectorAll("[data-text]")) elt.addEventListener("change",()=>this.update(elt.dataset.text,elt.value));
    }
  }
  if(!customElements.get(CARD))customElements.define(CARD,AxleCard);
  if(!customElements.get(EDITOR))customElements.define(EDITOR,AxleEditor);
  window.customCards=window.customCards||[];
  if(!window.customCards.some(c=>c.type===CARD))window.customCards.push({type:CARD,name:"Axle Energy Earnings Card",description:"Track Axle earnings from today to lifetime, with a monthly chart and performance summaries.",preview:true});
  // Expose pure functions only for the standalone Node test harness.
  if(typeof module!=="undefined" && module.exports)module.exports={derive,historyFrom,parseMoney,localMonthKey,chart};
})();

