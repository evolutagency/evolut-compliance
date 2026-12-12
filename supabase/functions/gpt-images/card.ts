// The picture card Claude shows in the chat (an MCP Apps view). Plain HTML, no
// build step. It receives the tool result over postMessage and displays it.
export const CARD_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>GPT image</title>
<style>
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 12px; font: 14px/1.45 system-ui, sans-serif; color: light-dark(#1b1a17, #f3eee5); background: transparent; }
  #status { padding: 28px 12px; text-align: center; opacity: .75; }
  figure { margin: 0; }
  img { display: block; width: auto; max-width: 100%; max-height: 560px; margin: 0 auto; border-radius: 10px; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 12px; flex-wrap: wrap; }
  .meta { font-size: 12px; opacity: .7; }
  button { font: inherit; font-weight: 600; min-height: 40px; padding: 0 16px; border: 0; border-radius: 8px; background: #1f4e46; color: #fff; cursor: pointer; }
  button:focus-visible { outline: 2px solid #b5781f; outline-offset: 2px; }
  [hidden] { display: none !important; }
</style>
</head>
<body>
<div id="status" role="status">GPT is making your image...</div>
<figure id="card" hidden>
  <img id="image" alt="">
  <div class="row"><span class="meta" id="meta"></span><button id="download" type="button">Download</button></div>
</figure>
<script>
(function () {
  var host = window.parent, nextId = 1, waiting = {}, downloadUrl = "";
  var status = document.getElementById("status"), card = document.getElementById("card");
  var image = document.getElementById("image"), meta = document.getElementById("meta");
  function post(message) { message.jsonrpc = "2.0"; host.postMessage(message, "*"); }
  function request(method, params) {
    var id = nextId++;
    return new Promise(function (resolve, reject) {
      waiting[id] = { resolve: resolve, reject: reject };
      post({ id: id, method: method, params: params });
    });
  }
  function resize() {
    var el = document.documentElement;
    post({ method: "ui/notifications/size-changed", params: { width: el.clientWidth, height: Math.ceil(document.body.getBoundingClientRect().height) } });
  }
  function say(text) { status.textContent = text; status.hidden = false; card.hidden = true; resize(); }
  function show(result) {
    var data = result && result.structuredContent;
    if (!data || !data.imageUrl) {
      var first = result && result.content && result.content[0];
      say((first && first.text) || "The image could not be made.");
      return;
    }
    downloadUrl = data.downloadUrl || data.imageUrl;
    image.onload = function () { status.hidden = true; card.hidden = false; resize(); };
    image.onerror = function () { say("The image was made but could not be loaded here."); };
    image.alt = data.prompt || "Image made by GPT";
    meta.textContent = [data.model, data.size, data.quality].filter(Boolean).join(" | ");
    image.src = data.imageUrl;
  }
  window.addEventListener("message", function (event) {
    if (event.source !== host) return;
    var message = event.data;
    if (!message || message.jsonrpc !== "2.0") return;
    if (!message.method && waiting[message.id]) {
      var entry = waiting[message.id];
      delete waiting[message.id];
      if (message.error) entry.reject(message.error); else entry.resolve(message.result);
      return;
    }
    if (message.method === "ui/notifications/tool-result") show(message.params);
    else if (message.method === "ui/notifications/tool-cancelled") say("Cancelled.");
    else if (message.method === "ping" || message.method === "ui/resource-teardown") post({ id: message.id, result: {} });
    else if (message.method && message.id !== undefined) post({ id: message.id, error: { code: -32601, message: "Method not found" } });
  });
  document.getElementById("download").addEventListener("click", function () {
    request("ui/open-link", { url: downloadUrl }).catch(function () { window.open(downloadUrl, "_blank", "noopener"); });
  });
  var info = { name: "gpt-images-card", version: "1.0.0" };
  request("ui/initialize", { protocolVersion: "2026-01-26", appInfo: info, clientInfo: info, appCapabilities: { availableDisplayModes: ["inline"] } })
    .then(function () { post({ method: "ui/notifications/initialized", params: {} }); resize(); })
    .catch(function () { say("This card could not connect to Claude."); });
  if (window.ResizeObserver) new ResizeObserver(resize).observe(document.body);
})();
</script>
</body>
</html>`;
