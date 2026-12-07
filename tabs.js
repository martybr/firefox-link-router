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

// Opens the URL of the link in a new tab: in the container (identity) when there is one, and in the tab group of
// the link when it names one. windowId is the window of the handler page. Returns why the tab is not in the tab
// group when that failed (the tab is open then), else nothing.
export async function openLink(identity, link, windowId) {
  const props = { url: link.url, active: true };
  if (identity) {
    props.cookieStoreId = identity.cookieStoreId;
  }
  const group = link.group ? await findGroup(link.group, windowId) : undefined;
  if (group) {
    props.windowId = group.windowId;
  }
  const tab = await browser.tabs.create(props);
  if (!link.group) {
    return undefined;
  }
  try {
    const groupId = await addToGroup(tab, group, link.group);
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

// The handler page is done: back to the page that had the link when there is one (fromPage), else close the tab
// (a link from outside Firefox gets a tab of its own).
export async function leave(self, fromPage, back) {
  if (fromPage) {
    back();
  } else if (self) {
    await browser.tabs.remove(self.id);
  }
}
