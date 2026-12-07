// The page Firefox opens for an ext+linkrouter: link: it checks the link, opens its URL in the container and the
// tab group and closes itself. Anything that isn't allowed stays on this page with the reason.
import { DEFAULTS, isAllowed, linkFromHash } from "./links.js";

const message = document.getElementById("message");
const target = document.getElementById("target");
const allow = document.getElementById("allow");

document.getElementById("options").addEventListener("click", () => browser.runtime.openOptionsPage());

function stop(text) {
  message.textContent = text;
}

async function settings() {
  const saved = await browser.storage.local.get(DEFAULTS);
  return { hosts: saved.hosts || [], containers: saved.containers || [] };
}

// The tab group with this title: the one in the window of this page when there are several. Titles are compared
// without spaces around them, like the title in the link.
async function findGroup(title, windowId) {
  const groups = (await browser.tabGroups.query({})).filter((g) => (g.title || "").trim() === title);
  return groups.find((g) => g.windowId === windowId) || groups[0];
}

async function newGroup(tab, title) {
  const groupId = await browser.tabs.group({ tabIds: [tab.id], createProperties: { windowId: tab.windowId } });
  await browser.tabGroups.update(groupId, { title });
  return groupId;
}

// Puts the new tab in the group; when the group was closed in the meantime, in a new group with that title.
// Returns the id of the group.
async function addToGroup(tab, group, title) {
  if (group) {
    try {
      await browser.tabs.group({ groupId: group.id, tabIds: [tab.id] });
      await browser.windows.update(group.windowId, { focused: true });
      return group.id;
    } catch {
      // the group is gone: make a new one below
    }
  }
  return newGroup(tab, title);
}

// This page is done: back to the page that had the link when there is one (a link clicked on a web page loads this
// page in that tab), else close the tab (a link from outside Firefox gets a tab of its own).
async function leave(self) {
  if (history.length > 1) {
    history.back();
  } else if (self) {
    await browser.tabs.remove(self.id);
  }
}

async function openIn(identity, link) {
  const self = await browser.tabs.getCurrent();
  const props = { url: link.url, active: true };
  if (identity) {
    props.cookieStoreId = identity.cookieStoreId;
  }
  const group = link.group ? await findGroup(link.group, self?.windowId) : undefined;
  if (group) {
    props.windowId = group.windowId;
  }
  const tab = await browser.tabs.create(props);
  if (link.group) {
    try {
      const groupId = await addToGroup(tab, group, link.group);
      // Firefox reports no error for every case where it doesn't group a tab: check where the tab ended up.
      const placed = await browser.tabs.get(tab.id);
      if (placed.groupId !== groupId) {
        throw new Error(`Firefox put the tab in ${placed.groupId === -1 ? "no group" : `group ${placed.groupId}`}, ` +
          `not in group ${groupId} (${group ? "the existing group" : "a new group"})`);
      }
    } catch (err) {
      stop(`Opened, but not in the tab group "${link.group}": ${err.message}`);
      return;
    }
  }
  await leave(self);
}

async function allowAndOpen(identity, link) {
  allow.disabled = true;
  try {
    // Read the list again: it may have changed on the options page or in another tab since this page loaded.
    const { containers } = await settings();
    if (!containers.includes(identity.name)) {
      await browser.storage.local.set({ containers: [...containers, identity.name] });
    }
    await openIn(identity, link);
  } catch (err) {
    stop(`Not opened: ${err.message}`);
  }
}

async function main() {
  // A web page could load this page in a frame and trick you into clicking the button: only work as a page.
  if (window.top !== window) {
    stop("Not opened: this page does not work inside a frame.");
    return;
  }
  let link;
  try {
    link = linkFromHash(location.hash);
  } catch (err) {
    stop(`Not opened: ${err.message}.`);
    return;
  }
  const where = [link.container && `the container "${link.container}"`, link.group && `the tab group "${link.group}"`];
  target.textContent = `${link.url} in ${where.filter(Boolean).join(" and ")}`;

  const allowed = await settings();
  if (!isAllowed(link.host, allowed.hosts, true)) {
    stop(`Not opened: ${link.host} is not an allowed host. Add it under Options if you trust links to it.`);
    return;
  }
  if (!link.container) {
    await openIn(null, link);
    return;
  }
  let identities;
  try {
    identities = await browser.contextualIdentities.query({});
  } catch {
    stop(`Not opened: containers are switched off in Firefox, so there is no container "${link.container}".`);
    return;
  }
  const identity = identities.find((i) => i.name === link.container);
  if (!identity) {
    const names = identities.map((i) => `"${i.name}"`).join(", ");
    stop(`Not opened: there is no container "${link.container}". Containers: ${names || "none"}.`);
    return;
  }
  if (!isAllowed(identity.name, allowed.containers)) {
    stop(`Links may not open in the container "${identity.name}" yet.`);
    allow.textContent = `Allow "${identity.name}" and open`;
    allow.hidden = false;
    allow.addEventListener("click", () => allowAndOpen(identity, link), { once: true });
    return;
  }
  await openIn(identity, link);
}

main().catch((err) => stop(`Not opened: ${err.message}`));
