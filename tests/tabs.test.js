// Run: node --test tests
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { findGroup, leave, openLink } from "../tabs.js";

const LINK = { url: "https://github.com/", group: "PRs" };

// A stand-in for the browser APIs that tabs.js uses. groups: the tab groups that exist; grouping: what tabs.group()
// does with a tab ("ok", "ignore": no error but the tab is not grouped, "gone": the existing group is closed).
function fakeBrowser({ groups = [], grouping = "ok" } = {}) {
  const calls = [];
  const tabs = new Map();
  let nextGroupId = 100;
  globalThis.browser = {
    tabGroups: {
      query: async () => groups,
      update: async (groupId, props) => calls.push(["tabGroups.update", groupId, props]),
    },
    tabs: {
      create: async (props) => {
        calls.push(["tabs.create", props]);
        const tab = { id: 7, windowId: props.windowId ?? 1, groupId: -1 };
        tabs.set(tab.id, tab);
        return tab;
      },
      group: async ({ groupId, tabIds }) => {
        calls.push(["tabs.group", groupId]);
        if (groupId !== undefined && grouping === "gone") {
          throw new Error("no such group");
        }
        const id = groupId ?? nextGroupId++;
        if (grouping !== "ignore") {
          tabs.get(tabIds[0]).groupId = id;
        }
        return id;
      },
      get: async (id) => tabs.get(id),
      remove: async (id) => calls.push(["tabs.remove", id]),
    },
    windows: {
      update: async (windowId, props) => calls.push(["windows.update", windowId, props]),
    },
  };
  return calls;
}

afterEach(() => {
  delete globalThis.browser;
});

test("a group is found by its trimmed title, the one in this window first", async () => {
  fakeBrowser({ groups: [{ id: 1, title: "PRs", windowId: 1 }, { id: 2, title: " PRs ", windowId: 2 }, { id: 3 }] });
  assert.equal((await findGroup("PRs", 2)).id, 2);
  assert.equal((await findGroup("PRs", 9)).id, 1);
  assert.equal(await findGroup("Other", 1), undefined);
});

test("without a tab group only a tab is made, in the container", async () => {
  const calls = fakeBrowser();
  const problem = await openLink({ cookieStoreId: "c2" }, { url: LINK.url, group: "" }, 1);
  assert.equal(problem, undefined);
  assert.deepEqual(calls, [["tabs.create", { url: LINK.url, active: true, cookieStoreId: "c2" }]]);
});

test("the tab goes to the existing group, in the window of that group", async () => {
  const calls = fakeBrowser({ groups: [{ id: 5, title: "PRs", windowId: 2 }] });
  assert.equal(await openLink(null, LINK, 1), undefined);
  assert.deepEqual(calls, [
    ["tabs.create", { url: LINK.url, active: true, windowId: 2 }],
    ["tabs.group", 5],
    ["windows.update", 2, { focused: true }],
  ]);
});

test("a missing group is made with the title", async () => {
  const calls = fakeBrowser();
  assert.equal(await openLink(null, LINK, 1), undefined);
  assert.deepEqual(calls.slice(1), [["tabs.group", undefined], ["tabGroups.update", 100, { title: "PRs" }]]);
});

test("a group that was closed in the meantime is made again", async () => {
  const calls = fakeBrowser({ groups: [{ id: 5, title: "PRs", windowId: 1 }], grouping: "gone" });
  assert.equal(await openLink(null, LINK, 1), undefined);
  assert.deepEqual(calls.slice(1),
    [["tabs.group", 5], ["tabs.group", undefined], ["tabGroups.update", 100, { title: "PRs" }]]);
});

test("a tab that Firefox did not group is reported", async () => {
  fakeBrowser({ grouping: "ignore" });
  assert.match(await openLink(null, LINK, 1), /put the tab in no group, not in group 100 \(a new group\)/);
});

test("leaving goes back to the web page, else closes the tab", async () => {
  const calls = fakeBrowser();
  let back = 0;
  await leave({ id: 3 }, true, () => back++);
  assert.equal(back, 1);
  assert.deepEqual(calls, []);
  await leave({ id: 3 }, false, () => back++);
  await leave(undefined, false, () => back++);
  assert.equal(back, 1);
  assert.deepEqual(calls, [["tabs.remove", 3]]);
});
