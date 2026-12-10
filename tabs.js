// Opening the URL of a link in a container and a tab group, and leaving the handler page. Uses the browser APIs;
// tests/tabs.test.js runs it with a stand-in for them.

// The tab group with this title: the one in the given window when there are several. Titles are compared without
// spaces around them, like the title in the link.
export async function findGroup(title, windowId) {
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
  if (!group) {
    return newGroup(tab, title);
  }
  try {
    await browser.tabs.group({ groupId: group.id, tabIds: [tab.id] });
  } catch {
    // the group is gone
    return newGroup(tab, title);
  }
  try {
    await browser.windows.update(group.windowId, { focused: true });
  } catch {
    // the tab is in its group: a window that can't be focused changes nothing about that
  }
  return group.id;
}

// Opens the URL of the link in a new tab: in the container (identity) when there is one, and in the tab group of
// the link when it names one. windowId is the window of the handler page. Returns why the tab is not in the tab
// group when that failed (the tab is open then), else nothing.
export async function openLink(identity, link, windowId, locks = globalThis.navigator?.locks) {
  const props = { url: link.url, active: true };
  if (identity) {
    props.cookieStoreId = identity.cookieStoreId;
  }
  if (!link.group) {
    await browser.tabs.create(props);
    return undefined;
  }
  // One link at a time per title: links that open together would each find no group and make their own.
  return oneAtATime(locks, `group:${link.group}`, () => openInGroup(props, link.group, windowId));
}

// A lock that can't be taken must not keep the link from opening: the work then runs without it.
async function oneAtATime(locks, name, work) {
  let started = false;
  const run = () => {
    started = true;
    return work();
  };
  if (!locks) {
    return run();
  }
  try {
    return await locks.request(name, run);
  } catch (err) {
    if (started) {
      throw err;
    }
    return run();
  }
}

async function openInGroup(props, title, windowId) {
  const group = await findGroup(title, windowId);
  if (group) {
    props.windowId = group.windowId;
  }
  const tab = await browser.tabs.create(props);
  try {
    const groupId = await addToGroup(tab, group, title);
    // Firefox reports no error for every case where it doesn't group a tab: check where the tab ended up.
    const placed = await browser.tabs.get(tab.id);
    if (placed.groupId !== groupId) {
      return `Firefox put the tab in ${placed.groupId === -1 ? "no group" : `group ${placed.groupId}`}, ` +
        `not in group ${groupId} (${group ? "the existing group" : "a new group"})`;
    }
  } catch (err) {
    return err.message;
  }
  return undefined;
}

// The handler page is done: back to the page that had the link when the tab has one (hasHistory), else close the
// tab (a link from outside Firefox, or one opened in a new tab, gets a tab of its own).
export async function leave(self, hasHistory, back) {
  if (hasHistory) {
    back();
  } else if (self) {
    await browser.tabs.remove(self.id);
  }
}
