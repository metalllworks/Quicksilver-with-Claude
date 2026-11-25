const show = s => {
  document.getElementById("st").className = "st" + (s.enabled && s.connected ? " on" : "");
  document.getElementById("txt").textContent = !s.enabled ? "Off" : s.connected ? "Claude is connected" : "Waiting for Claude Code";
  document.getElementById("fine").textContent = !s.enabled ? "Claude can't use this browser until you turn it back on."
    : s.connected ? "Claude can read pages, click, type and take screenshots in your tabs. Private windows stay hidden." + (s.lastTool ? " Last action: " + s.lastTool.replace("_", " ") + "." : "")
    : "Start Claude Code with the quicksilver server added, and it connects by itself.";
  const b = document.getElementById("btn");
  b.textContent = s.enabled ? "Turn off" : "Turn on";
  b.onclick = () => chrome.runtime.sendMessage({ set: !s.enabled }).then(show);
};
chrome.runtime.sendMessage({}).then(show);
