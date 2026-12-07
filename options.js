import { DEFAULTS, parseList } from "./links.js";

const hosts = document.getElementById("hosts");
const containers = document.getElementById("containers");
const status = document.getElementById("status");

async function load() {
  const saved = await browser.storage.local.get(DEFAULTS);
  hosts.value = (saved.hosts || []).join("\n");
  containers.value = (saved.containers || []).join("\n");
  document.getElementById("available").textContent = await containerNames();
}

// The containers in Firefox, for the hint below the list. Containers can be switched off in Firefox: links with only
// a tab group still work then.
async function containerNames() {
  try {
    const names = (await browser.contextualIdentities.query({})).map((i) => i.name);
    return `Your containers: ${names.length ? names.join(", ") : "none"}`;
  } catch {
    return "Containers are switched off in Firefox: only links with just a tab group open.";
  }
}

document.getElementById("save").addEventListener("click", async () => {
  const value = { hosts: parseList(hosts.value, true), containers: parseList(containers.value) };
  await browser.storage.local.set(value);
  hosts.value = value.hosts.join("\n");
  containers.value = value.containers.join("\n");
  status.textContent = "Saved.";
});

load().catch((err) => {
  status.textContent = `Could not load the options: ${err.message}`;
});
