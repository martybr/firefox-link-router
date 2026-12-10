import { parseContainers, parseHosts } from "./links.js";
import { loadSettings, saveSettings } from "./storage.js";

const fields = { hosts: document.getElementById("hosts"), containers: document.getElementById("containers") };
const status = document.getElementById("status");

// What the fields showed when they were last filled from the saved lists: a field that differs has edits of yours.
const shown = { hosts: "", containers: "" };
let saving = false;

// The lists that changed elsewhere while their field has edits of yours.
const stale = new Set();

function show(key, list) {
  shown[key] = list.join("\n");
  fields[key].value = shown[key];
  stale.delete(key);
}

function warning() {
  if (!stale.size) {
    return "";
  }
  return `The allowed ${[...stale].join(" and ")} were changed elsewhere: saving here replaces them. ` +
    "Reload this page to see them.";
}

async function load() {
  const saved = await loadSettings();
  show("hosts", saved.hosts);
  show("containers", saved.containers);
  document.getElementById("available").textContent = await containerNames();
}

// The containers in Firefox, for the hint below the list. Containers can be switched off in Firefox: links with only
// a tab group still work then.
async function containerNames() {
  try {
    const names = (await browser.contextualIdentities.query({})).map((i) => i.name);
    return names.length ? `Your containers:\n${names.join("\n")}` : "Your containers: none";
  } catch {
    return "Containers are switched off in Firefox: only links with just a tab group open.";
  }
}

async function save() {
  const { hosts, invalid } = parseHosts(fields.hosts.value);
  if (invalid.length) {
    status.textContent = `Not saved: not a host name (use exact names such as github.com): ${invalid.join(", ")}`;
    return;
  }
  const containers = parseContainers(fields.containers.value);
  saving = true;
  try {
    await saveSettings({ hosts, containers });
    show("hosts", hosts);
    show("containers", containers);
    status.textContent = "Saved.";
  } catch (err) {
    status.textContent = `Not saved: ${err.message}`;
  } finally {
    saving = false;
  }
}

document.getElementById("save").addEventListener("click", save);

for (const field of Object.values(fields)) {
  field.addEventListener("input", () => {
    status.textContent = warning();
  });
}

// A list can change while this page is open (the button on the page of a link allows a container): show the new
// list, unless you are editing that field. Saving then would put the list of this page over the new one.
browser.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || saving) {
    return;
  }
  const before = warning();
  for (const key of Object.keys(fields)) {
    if (!changes[key]) {
      continue;
    }
    if (fields[key].value === shown[key]) {
      show(key, changes[key].newValue || []);
    } else {
      stale.add(key);
    }
  }
  if (warning() !== before) {
    status.textContent = warning();
  }
});

load().catch((err) => {
  status.textContent = `Could not load the options: ${err.message}`;
});
