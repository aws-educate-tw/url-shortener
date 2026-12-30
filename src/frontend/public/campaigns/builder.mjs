import { trackingLink } from "./links.mjs";

const get = id => document.getElementById(id);
const form = get("campaign-form");
const fields = ["source", "medium", "campaign", "term", "content"];
const submit = form.querySelector("button[type=submit]");
let result = "";

function preview() {
  result = "";
  get("status").textContent = "";
  get("tags").replaceChildren();
  const values = Object.fromEntries(fields.map(key => [key, get(key).value.trim()]));
  const raw = get("destination").value.trim();
  if (raw) {
    try {
      result = trackingLink(raw, values);
    } catch {
      get("status").textContent = "Use a full HTTP or HTTPS URL without a username or password.";
    }
  }
  for (const preset of get("presets").children) {
    const active = preset.dataset.source === values.source && preset.dataset.medium === values.medium;
    preset.setAttribute("aria-pressed", String(active));
  }
  get("result").textContent = result || "Your tagged link will appear here.";
  get("size").textContent = result ? result.length + " characters" : "";
  for (const [key, value] of Object.entries(values)) {
    if (!value) continue;
    const tag = document.createElement("span");
    tag.textContent = key + " · " + value;
    get("tags").append(tag);
  }
  submit.disabled = get("copy").disabled = !(result && values.source && values.medium && values.campaign);
}

async function copy(openLinks) {
  if (submit.disabled || !result) return;
  try {
    await navigator.clipboard.writeText(result);
    if (openLinks) location.assign("/dashboard/links");
    else get("status").textContent = "Link copied.";
  } catch {
    get("status").textContent = "Select the link preview and copy it manually.";
  }
}

form.addEventListener("input", preview);
get("copy").addEventListener("click", () => copy(false));
form.addEventListener("submit", event => {
  event.preventDefault();
  copy(true);
});
preview();
try {
  const response = await fetch("presets.json", { cache: "no-store" });
  for (const preset of await response.json()) {
    const choice = document.createElement("button");
    choice.type = "button";
    choice.textContent = preset.name;
    choice.dataset.source = preset.source;
    choice.dataset.medium = preset.medium;
    choice.addEventListener("click", () => {
      get("source").value = preset.source;
      get("medium").value = preset.medium;
      preview();
      get("campaign").focus();
    });
    get("presets").append(choice);
  }
  preview();
} catch {
  get("presets").textContent = "Presets unavailable. Enter your own values below.";
}
