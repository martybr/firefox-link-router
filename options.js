import { parseHosts, parseList } from "./links.js";
import { loadSettings, saveSettings } from "./storage.js";

const fields = { hosts: document.getElementById("hosts"), containers: document.getElementById("containers") };
const status = document.getElementById("status");

// What the fields showed when they were last filled from the saved lists: a field that differs has edits of yours.
const shown = { hosts: "", containers: "" };
let saving = false;

function show(key, list) {
  shown[key] = list.join("\n");
  fields[key].value = shown[key];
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
    return `Your containers: ${names.length ? names.join(", ") : "none"}`;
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
  const containers = parseList(fields.containers.value);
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
    status.textContent = "";
  });
}

// A list can change while this page is open (the button on the page of a link allows a container): show the new
// list, unless you are editing that field. Saving then would put the list of this page over the new one.
browser.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || saving) {
    return;
  }
  for (const key of Object.keys(fields)) {
    if (!changes[key]) {
      continue;
    }
    if (fields[key].value === shown[key]) {
      show(key, changes[key].newValue || []);
    } else {
      status.textContent = `The allowed ${key} were changed elsewhere: saving here replaces them. ` +
        "Reload this page to see them.";
    }
  }
});

load().catch((err) => {
  status.textContent = `Could not load the options: ${err.message}`;
});
