// Run: npm test
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { findGroup, leave, openLink } from "../tabs.js";

const LINK = { url: "https://github.com/", group: "PRs" };

// A stand-in for the browser APIs that tabs.js uses. groups: the tab groups that exist; grouping: what tabs.group()
// does with a tab ("ok", "ignore": no error but the tab is not grouped, "gone": the existing group is closed).
// focus: what windows.update() does ("ok", "fails").
function fakeBrowser({ groups = [], grouping = "ok", focus = "ok" } = {}) {
  const calls = [];
  const tabs = new Map();
  let nextTabId = 7;
  let nextGroupId = 100;
  globalThis.browser = {
    tabGroups: {
      query: async () => groups,
      update: async (groupId, props) => {
        calls.push(["tabGroups.update", groupId, props]);
        Object.assign(groups.find((group) => group.id === groupId) || {}, props);
      },
    },
    tabs: {
      create: async (props) => {
        calls.push(["tabs.create", props]);
        const tab = { id: nextTabId++, windowId: props.windowId ?? 1, groupId: -1 };
        tabs.set(tab.id, tab);
        return tab;
      },
      group: async ({ groupId, tabIds }) => {
        calls.push(["tabs.group", groupId]);
        if (groupId !== undefined && grouping === "gone") {
          throw new Error("no such group");
        }
        const tab = tabs.get(tabIds[0]);
        const id = groupId ?? nextGroupId++;
        if (groupId === undefined) {
          groups.push({ id, windowId: tab.windowId });
        }
        if (grouping !== "ignore") {
          tab.groupId = id;
        }
        return id;
      },
      get: async (id) => tabs.get(id),
      remove: async (id) => calls.push(["tabs.remove", id]),
    },
    windows: {
      update: async (windowId, props) => {
        calls.push(["windows.update", windowId, props]);
        if (focus === "fails") {
          throw new Error("no such window");
        }
      },
    },
  };
  return calls;
}

// A stand-in for navigator.locks, which the handler pages share: one holder per name at a time.
function fakeLocks() {
  const last = new Map();
  return {
    request(name, work) {
      const run = (last.get(name) || Promise.resolve()).then(work);
      last.set(name, run.catch(() => {}));
      return run;
    },
  };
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

test("a window that can't be focused leaves the tab in the existing group", async () => {
  const calls = fakeBrowser({ groups: [{ id: 5, title: "PRs", windowId: 2 }], focus: "fails" });
  assert.equal(await openLink(null, LINK, 1), undefined);
  assert.deepEqual(calls.slice(1), [["tabs.group", 5], ["windows.update", 2, { focused: true }]]);
});

test("links for a new group that open together end up in one group", async () => {
  const calls = fakeBrowser();
  const locks = fakeLocks();
  const problems = await Promise.all([openLink(null, LINK, 1, locks), openLink(null, LINK, 1, locks)]);
  assert.deepEqual(problems, [undefined, undefined]);
  assert.deepEqual(calls.filter(([name]) => name === "tabs.group"), [["tabs.group", undefined], ["tabs.group", 100]]);
});

test("a link still opens when the lock can't be taken", async () => {
  const calls = fakeBrowser();
  const locks = { request: async () => { throw new Error("no locks here"); } };
  assert.equal(await openLink(null, LINK, 1, locks), undefined);
  assert.deepEqual(calls.slice(1), [["tabs.group", undefined], ["tabGroups.update", 100, { title: "PRs" }]]);
});

test("a link that fails to open under the lock is not opened a second time", async () => {
  const calls = fakeBrowser();
  globalThis.browser.tabs.create = async () => {
    calls.push(["tabs.create"]);
    throw new Error("no tab");
  };
  await assert.rejects(openLink(null, LINK, 1, fakeLocks()), /no tab/);
  assert.deepEqual(calls, [["tabs.create"]]);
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
