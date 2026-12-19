/* Quicksilver with Claude: connects to the bridge Claude Code runs on this computer and carries out its browser tool calls. */
const VERSION = "1.0.3";
const URL_WS = "ws://127.0.0.1:47823";
let ws = null, enabled = true, connected = false, retry = null, lastTool = "", opened = 0;

// DONT FUCKING DELETE THIS
// DONT FUCKING DELETE THIS
// DONT FUCKING DELETE THIS
const orangeOk = fetch(chrome.runtime.getURL("orange.png")).then(r => r.ok).catch(() => false);
// DONT FUCKING DELETE THIS
// DONT FUCKING DELETE THIS
// DONT FUCKING DELETE THIS

const badge = () => {
  chrome.browserAction.setBadgeText({ text: connected && enabled ? "ON" : "" });
  chrome.browserAction.setBadgeBackgroundColor({ color: "#d9773b" });
};

async function connect() {
  clearTimeout(retry); retry = null;
  if (!enabled || ws || !(await orangeOk)) return;
  try { ws = new WebSocket(URL_WS); opened = Date.now(); } catch (e) { ws = null; return later(); }
  ws.onopen = () => { connected = true; badge(); ws.send(JSON.stringify({ hello: VERSION })); };
  ws.onclose = () => { ws = null; connected = false; badge(); later(); };
  ws.onerror = () => {};
  ws.onmessage = async ev => {
    let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    if (!enabled) return reply(m.id, null, "Claude is turned off in Quicksilver (Quicksilver with Claude button).");
    lastTool = m.tool;
    try { reply(m.id, await (TOOLS[m.tool] || (() => { throw new Error("Unknown tool " + m.tool); }))(m.args || {})); }
    catch (e) { reply(m.id, null, String(e && e.message || e)); }
  };
}
const later = () => { if (enabled && !retry) retry = setTimeout(connect, 3000); };
// A connection stuck opening, or a socket that closed without telling us, is dropped and tried again.
setInterval(() => {
  if (!enabled) return;
  if (ws && (ws.readyState >= 2 || (ws.readyState === 0 && Date.now() - opened > 6000))) {
    const old = ws; ws = null; connected = false; old.onclose = null; try { old.close(); } catch (e) {} badge();
  }
  if (!ws) connect();
}, 3000);
const reply = (id, result, error) => ws && ws.readyState === 1 && ws.send(JSON.stringify(error ? { id, error } : { id, result }));

/* ---- tabs ---- */
const info = t => ({ id: t.id, title: t.title, url: t.url, active: t.active, windowId: t.windowId, loading: t.status === "loading" });
async function tabOf(a) {
  if (a.tabId != null) {
    const t = await chrome.tabs.get(a.tabId).catch(() => null);
    if (!t) throw new Error("No tab with id " + a.tabId + ". Use tabs_list.");
    return t;
  }
  const t = (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0] || (await chrome.tabs.query({ active: true }))[0];
  if (!t) throw new Error("No open tab. Use tab_open.");
  return t;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function settle(id, ms = 20000) {
  await sleep(300);
  for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) {
    const t = await chrome.tabs.get(id).catch(() => null);
    if (!t || t.status !== "loading") return t;
  }
  return chrome.tabs.get(id);
}
const fixUrl = u => /^[a-z][a-z0-9+.-]*:\/\//i.test(u) || /^(about|data|file|quicksilver|chrome-extension):/i.test(u) ? u
  : /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])(:\d+)?(\/|$)/i.test(u) ? "http://" + u
  : /^[^\s]+\.[^\s]+$/.test(u) || /^[^\s/]+:\d+(\/|$)/.test(u) ? "https://" + u : "https://duckduckgo.com/?q=" + encodeURIComponent(u);

/* ---- in the page ---- */
async function inPage(tab, op, a, main) {
  const r = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: page, args: [op, a], world: main ? "MAIN" : "ISOLATED" });
  const v = r && r[0] && r[0].result;
  if (v && v.__error) throw new Error(v.__error);
  return v;
}

/* Runs inside the page. Must stay self-contained: it is sent as source text. */
function page(op, a) {
  const vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
  const name = el => (el.getAttribute("aria-label") || el.getAttribute("alt") || el.getAttribute("title") || el.getAttribute("placeholder") || el.innerText || el.value || el.name || "").replace(/\s+/g, " ").trim().slice(0, 120);
  const role = el => el.getAttribute("role") || ({ A: "link", BUTTON: "button", SELECT: "combobox", TEXTAREA: "textbox", H1: "heading", H2: "heading", H3: "heading", H4: "heading" }[el.tagName])
    || (el.tagName === "INPUT" ? ({ checkbox: "checkbox", radio: "radio", submit: "button", button: "button", range: "slider" }[el.type] || "textbox") : el.isContentEditable ? "textbox" : "clickable");
  const SEL = "a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[role=tab],[role=menuitem],[role=checkbox],[role=option],[onclick],[contenteditable=''],[contenteditable=true],[tabindex]:not([tabindex='-1']),h1,h2,h3,h4";
  const deep = (sel, root = document, out = []) => { for (const el of root.querySelectorAll("*")) { if (el.matches(sel)) out.push(el); if (el.shadowRoot) deep(sel, el.shadowRoot, out); } return out; };
  const focused = () => { let el = document.activeElement; while (el && el.shadowRoot && el.shadowRoot.activeElement) el = el.shadowRoot.activeElement; return el; };
  const atPoint = (x, y) => { let el = document.elementFromPoint(x, y); while (el && el.shadowRoot) { const inner = el.shadowRoot.elementFromPoint(x, y); if (!inner || inner === el) break; el = inner; } return el; };
  const byRef = ref => { const el = deep(`[data-qsc-ref="${String(ref).replace(/^ref_/, "")}"]`)[0]; if (!el) throw new Error(`No element ${ref} on this page now. Use read_page or find again.`); return el; };
  const tag = () => { let n = +(document.documentElement.dataset.qscNext || 0); const out = [];
    for (const el of deep(SEL)) { if (!vis(el)) continue; if (!el.dataset.qscRef) el.dataset.qscRef = ++n; out.push(el); }
    document.documentElement.dataset.qscNext = n; return out; };
  const line = el => { const r = role(el), v = el.tagName === "INPUT" && el.type !== "submit" && el.type !== "button" ? ` value="${(el.type === "password" ? "•••" : el.value).slice(0, 60)}"` : "";
    return `${r === "heading" ? el.tagName.toLowerCase() : `[ref_${el.dataset.qscRef}] ${r}`} "${name(el)}"${v}${el.checked ? " checked" : ""}${el.disabled ? " disabled" : ""}`; };
  const fire = (el, x, y) => { const o = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, view: window };
    el.dispatchEvent(new PointerEvent("pointerdown", o)); el.dispatchEvent(new MouseEvent("mousedown", o)); if (el.focus) el.focus({ preventScroll: true });
    el.dispatchEvent(new PointerEvent("pointerup", o)); el.dispatchEvent(new MouseEvent("mouseup", o)); if (el.click) el.click(); else el.dispatchEvent(new MouseEvent("click", o)); };
  try {
    if (op === "text") {
      const root = document.querySelector("main,article,[role=main]") || document.body;
      let t = root.innerText; if (root !== document.body && t.length < 400) t = document.body.innerText;
      return `${document.title}\n${location.href}\n---\n${t.replace(/\n{3,}/g, "\n\n")}`.slice(0, a.max || 50000);
    }
    if (op === "read") return `${document.title}\n${location.href}\n---\n` + tag().map(line).join("\n").slice(0, a.max || 50000) + (scrollY + innerHeight < document.documentElement.scrollHeight - 4 ? "\n(more below: scroll)" : "");
    if (op === "find") { const q = a.query.toLowerCase(); const hits = tag().filter(el => line(el).toLowerCase().includes(q)).slice(0, 25).map(line); return hits.length ? hits.join("\n") : `Nothing on the page matches "${a.query}".`; }
    if (op === "click") {
      let el, x = a.x, y = a.y;
      if (a.ref) { el = byRef(a.ref); el.scrollIntoView({ block: "center", inline: "center" }); const r = el.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
      else { el = atPoint(x, y); if (!el) throw new Error(`Nothing at ${x},${y}.`); }
      fire(el, x, y); return `Clicked ${role(el)} "${name(el)}".`;
    }
    if (op === "type") {
      const el = a.ref ? byRef(a.ref) : focused();
      if (!el || el === document.body) throw new Error("Nothing is focused. Pass a ref, or click a field first.");
      if (a.ref) { el.scrollIntoView({ block: "center" }); el.focus(); }
      if (!document.execCommand("insertText", false, a.text)) {
        const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        const set = Object.getOwnPropertyDescriptor(proto, "value").set; set.call(el, (el.value || "") + a.text);
        el.dispatchEvent(new InputEvent("input", { bubbles: true, data: a.text, inputType: "insertText" }));
      }
      el.dispatchEvent(new Event("change", { bubbles: true })); return `Typed into ${role(el)} "${name(el)}".`;
    }
    if (op === "key") {
      const el = focused() || document.body, k = a.key;
      const code = { Enter: 13, Tab: 9, Escape: 27, Backspace: 8, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[k] || (k.length === 1 ? k.toUpperCase().charCodeAt(0) : 0);
      const o = { key: k, code: k.length === 1 ? "Key" + k.toUpperCase() : k, keyCode: code, which: code, bubbles: true, cancelable: true, composed: true };
      const go = el.dispatchEvent(new KeyboardEvent("keydown", o)); if (k.length === 1 || k === "Enter") el.dispatchEvent(new KeyboardEvent("keypress", o));
      if (go) {
        if (k === "Enter" && el.form && el.tagName === "INPUT") el.form.requestSubmit ? el.form.requestSubmit() : el.form.submit();
        else if (k === "Backspace") document.execCommand("delete");
        else if (k.length === 1) document.execCommand("insertText", false, k);
        else if (k === "Tab") { const f = [...document.querySelectorAll("a[href],button,input,select,textarea,[tabindex]:not([tabindex='-1'])")].filter(vis); const i = f.indexOf(el); (f[i + 1] || f[0])?.focus(); }
      }
      el.dispatchEvent(new KeyboardEvent("keyup", o)); return `Pressed ${k}.`;
    }
    if (op === "scroll") {
      if (a.ref) { byRef(a.ref).scrollIntoView({ block: "center" }); return "Scrolled it into view."; }
      scrollBy(0, (a.direction === "up" ? -1 : 1) * (a.amount || 1) * innerHeight * 0.85); return `At ${Math.round(scrollY)} of ${document.documentElement.scrollHeight - innerHeight}px.`;
    }
    if (op === "size") return { width: innerWidth, height: innerHeight };
    if (op === "back") { history.back(); return ""; }
    if (op === "forward") { history.forward(); return ""; }
    if (op === "js") { const v = (0, eval)(a.code); return v === undefined ? "undefined" : JSON.parse(JSON.stringify(v === null ? null : v)); }
  } catch (e) { return { __error: String(e && e.message || e) }; }
}

const TOOLS = {
  tabs_list: async () => (await chrome.tabs.query({})).map(info),
  tab_open: async a => info(await settle((await chrome.tabs.create({ url: a.url ? fixUrl(a.url) : undefined, active: true })).id)),
  tab_select: async a => { const t = await tabOf(a); await chrome.tabs.update(t.id, { active: true }); return info(await chrome.tabs.get(t.id)); },
  tab_close: async a => { const t = await tabOf(a); await chrome.tabs.remove(t.id); return "Closed."; },
  navigate: async a => {
    const t = await tabOf(a), u = (a.url || "").trim();
    if (u === "back" || u === "forward") await inPage(t, u, {});
    else if (u === "reload") await chrome.tabs.reload(t.id);
    else await chrome.tabs.update(t.id, { url: fixUrl(u) });
    return info(await settle(t.id));
  },
  get_page_text: async a => inPage(await tabOf(a), "text", { max: a.max_chars }),
  read_page: async a => inPage(await tabOf(a), "read", { max: a.max_chars }),
  find: async a => inPage(await tabOf(a), "find", a),
  click: async a => { if (!a.ref && (a.x == null || a.y == null)) throw new Error("Give a ref, or both x and y."); const t = await tabOf(a); const r = await inPage(t, "click", a); await settle(t.id, 5000); return r; },
  type: async a => inPage(await tabOf(a), "type", a),
  key: async a => { const t = await tabOf(a); const r = await inPage(t, "key", a); if (a.key === "Enter") await settle(t.id, 8000); return r; },
  scroll: async a => inPage(await tabOf(a), "scroll", a),
  screenshot: async a => {
    const t = await tabOf(a);
    if (!t.active) { await chrome.tabs.update(t.id, { active: true }); await sleep(400); }
    const size = await inPage(t, "size", {}).catch(() => ({}));
    return { image: await chrome.tabs.captureVisibleTab(), ...size };
  },
  javascript: async a => inPage(await tabOf(a), "js", a, true),
};

/* ---- popup ---- */
chrome.runtime.onMessage.addListener((m, _s, send) => {
  if (m.set !== undefined) { enabled = !!m.set; chrome.storage.local.set({ enabled }); if (enabled) connect(); else if (ws) ws.close(); badge(); }
  send({ enabled, connected, lastTool, orange: true });
  return true;
});

chrome.storage.local.get({ enabled: true }).then(s => { enabled = s.enabled !== false; badge(); connect(); });
