(function () {
  var LOGIN_URL = "https://yjhepqynnrtgapdgpnab.supabase.co/functions/v1/gpt-images/login";
  var FIELDS = ["client_id", "response_type", "redirect_uri", "code_challenge", "code_challenge_method", "state", "resource"];
  var query = new URLSearchParams(location.search);
  var form = document.getElementById("form");
  var message = document.getElementById("message");
  var destination = document.getElementById("destination");
  var submit = document.getElementById("submit");

  function allowed(address) {
    try {
      var url = new URL(address);
      if (url.protocol === "https:" && (url.host === "claude.ai" || url.host === "claude.com")) return url;
      if (url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1")) return url;
    } catch (error) { /* not an address */ }
    return null;
  }

  var target = allowed(query.get("redirect_uri") || "");
  if (!target || !query.get("code_challenge")) {
    message.textContent = "This page only works when you open it from Claude. In Claude, add the GPT Images connector and choose Connect.";
    return;
  }
  if (target.protocol === "https:") {
    destination.textContent = "You will be sent back to " + target.host + ".";
  } else {
    destination.classList.add("warning");
    destination.textContent = "You will be sent back to a program on this computer (" + target.host + "). Continue only if you just started this from Claude Code.";
  }
  destination.hidden = false;
  form.hidden = false;

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    message.textContent = "";
    submit.disabled = true;
    var body = { email: form.email.value, password: form.password.value };
    FIELDS.forEach(function (name) { body[name] = query.get(name) || ""; });
    fetch(LOGIN_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (response) {
        return response.json().then(function (data) {
          if (!response.ok) throw new Error(data.error || "Sign in failed. Try again.");
          if (!allowed(data.redirect)) throw new Error("Sign in failed. Start again from Claude.");
          location.replace(data.redirect);
        });
      })
      .catch(function (error) {
        message.textContent = error instanceof TypeError ? "Could not reach the server. Check your connection and try again." : error.message;
        submit.disabled = false;
      });
  });
})();
