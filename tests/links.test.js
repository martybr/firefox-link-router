// Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  findContainer, isAllowed, linkFromHash, parseContainers, parseHosts, parseLink, parseList, whyAsk,
} from "../links.js";

// What a program sends: quote(container, safe="") and quote(url, safe="").
const URL_ = "https://github.com/example/repo/pull/1?tab=files&x=a+b#discussion_r1";
const LINK = `ext+linkrouter:container=My%20Work&group=PR%20reviews&url=${encodeURIComponent(URL_)}`;

test("a link gives the container, the tab group and the exact URL", () => {
  assert.deepEqual(parseLink(LINK), { container: "My Work", group: "PR reviews", url: URL_, host: "github.com" });
});

test("the default https port and a title of 100 characters are fine", () => {
  const link = parseLink(`ext+linkrouter:group=${"x".repeat(100)}&url=https%3A%2F%2Fgithub.com%3A443%2Fx`);
  assert.equal(link.url, "https://github.com/x");
});

test("a container or a tab group alone is enough", () => {
  const url = encodeURIComponent("https://github.com/");
  assert.deepEqual(parseLink(`ext+linkrouter:container=Work&url=${url}`),
    { container: "Work", group: "", url: "https://github.com/", host: "github.com" });
  assert.deepEqual(parseLink(`ext+linkrouter:group=%20PRs%20&url=${url}`),
    { container: "", group: "PRs", url: "https://github.com/", host: "github.com" });
});

test("the handler page gets the link escaped once more after the #", () => {
  assert.deepEqual(linkFromHash(`#${encodeURIComponent(LINK)}`), parseLink(LINK));
  assert.throws(() => linkFromHash("#%E0%A4%A"), /not escaped correctly/);
});

test("links that are refused", () => {
  const cases = [
    ["ext+other:container=Work&url=https%3A%2F%2Fgithub.com%2F", /not a ext\+linkrouter: link/],
    ["ext+linkrouter:url=https%3A%2F%2Fgithub.com%2F", /no container and no tab group/],
    ["ext+linkrouter:container=%20&group=&url=https%3A%2F%2Fgithub.com%2F", /no container and no tab group/],
    ["ext+linkrouter:container=Work", /has no url/],
    ["ext+linkrouter:container=Work&url=nonsense", /not a valid URL/],
    ["ext+linkrouter:container=Work&url=http%3A%2F%2Fgithub.com%2F", /only https/],
    ["ext+linkrouter:container=Work&url=javascript%3Aalert(1)", /only https/],
    ["ext+linkrouter:container=Work&url=file%3A%2F%2F%2Fetc%2Fpasswd", /only https/],
    ["ext+linkrouter:container=Work&url=https%3A%2F%2Fa%3Ab%40github.com%2F", /user name or password/],
    ["ext+linkrouter:container=Work&url=https%3A%2F%2Fgithub.com%3A8443%2Fx", /port \(8443\)/],
    [`ext+linkrouter:group=${"x".repeat(101)}&url=https%3A%2F%2Fgithub.com%2F`, /longer than 100 characters/],
    ["ext+linkrouter:group=a%E2%80%AEb&url=https%3A%2F%2Fgithub.com%2F", /control or text direction characters/],
    ["ext+linkrouter:group=a%0Ab&url=https%3A%2F%2Fgithub.com%2F", /control or text direction characters/],
    ["ext+linkrouter:group=a%00b&url=https%3A%2F%2Fgithub.com%2F", /control or text direction characters/],
    [`ext+linkrouter:container=${"x".repeat(101)}&url=https%3A%2F%2Fgithub.com%2F`, /container name is longer/],
    ["ext+linkrouter:container=a%E2%80%AEb&url=https%3A%2F%2Fgithub.com%2F", /container name has control or text/],
    ["ext+linkrouter:group=a&url=https://github.com/x?a=1&b=2", /more than a container, a group and a url/],
    ["ext+linkrouter:group=a&url=https%3A%2F%2Fgithub.com%2F&url=https%3A%2F%2Fgithub.com%2Fx", /twice/],
    ["ext+linkrouter:container=Work&container=Other&url=https%3A%2F%2Fgithub.com%2F", /twice/],
  ];
  for (const [link, error] of cases) {
    assert.throws(() => parseLink(link), error, link);
  }
});

test("hosts are compared exactly, without case; containers with case", () => {
  assert.equal(isAllowed("github.com", ["GitHub.com"], true), true);
  assert.equal(isAllowed("evilgithub.com", ["github.com"], true), false);
  assert.equal(isAllowed("github.com.evil.example", ["github.com"], true), false);
  assert.equal(isAllowed("gist.github.com", ["github.com"], true), false);
  assert.equal(isAllowed("Work", ["Work"]), true);
  assert.equal(isAllowed("work", ["Work"]), false);
  assert.equal(isAllowed("Work", undefined), false);
});

test("a list from the options page", () => {
  assert.deepEqual(parseList(" GitHub.com \n\nawx.example.com, github.com\n", true), ["github.com", "awx.example.com"]);
  assert.deepEqual(parseList("Work\nwork\n Work "), ["Work", "work"]);
  assert.deepEqual(parseList(undefined), []);
});

test("a container name keeps its comma: only a new line ends a name", () => {
  assert.deepEqual(parseContainers("Work, EU\n Personal \n\nWork, EU\n"), ["Work, EU", "Personal"]);
  assert.deepEqual(parseContainers(undefined), []);
});

test("the scheme in any case, a + as a space and other scripts and emoji in names", () => {
  const link = parseLink("EXT+LinkRouter:container=My+Work&group=R%C3%A9visions+%F0%9F%91%A8%E2%80%8D%F0%9F%92%BB" +
    "&url=https%3A%2F%2Fgithub.com%2F");
  assert.equal(link.container, "My Work");
  assert.equal(link.group, "R\u00e9visions \u{1f468}\u200d\u{1f4bb}");
});

test("an international host is compared in its xn-- form", () => {
  const link = parseLink(`ext+linkrouter:group=a&url=${encodeURIComponent("https://m\u00fcnchen.de/")}`);
  assert.equal(link.host, "xn--mnchen-3ya.de");
  assert.equal(isAllowed(link.host, parseHosts("M\u00fcnchen.de").hosts, true), true);
});

test("the hosts from the options page: only plain host names", () => {
  assert.deepEqual(parseHosts(" GitHub.com \n\nawx.example.com, github.com\n192.168.1.1\n[::1]\n"),
    { hosts: ["github.com", "awx.example.com", "192.168.1.1", "[::1]"], invalid: [] });
  const invalid = ["https://github.com", "github.com/", "github.com/x", "github.com.", "github.com:443",
    "*.github.com", "me@github.com", "git hub.com", "github.com?", "github.com#"];
  assert.deepEqual(parseHosts(invalid.join("\n")), { hosts: [], invalid });
  assert.deepEqual(parseHosts(undefined), { hosts: [], invalid: [] });
});

test("a container is found by its name without spaces around it; the first one when there are several", () => {
  const identities = [{ name: "Personal", cookieStoreId: "c1" }, { name: " Work ", cookieStoreId: "c2" },
    { name: "Work", cookieStoreId: "c3" }];
  assert.equal(findContainer(identities, "Work").cookieStoreId, "c2");
  assert.equal(findContainer(identities, "work"), undefined);
});

// What the handler page sees for a link from outside Firefox: a first load in a new tab of a normal window.
const OUTSIDE = { historyLength: 1, openerTabId: undefined, windowType: "normal", navigationType: "navigate" };

test("a link from outside Firefox opens at once", () => {
  assert.equal(whyAsk(OUTSIDE), "");
  assert.equal(whyAsk({ historyLength: 1 }), "");
});

test("a link from a web page waits for a click: a history, an opener or a popup window", () => {
  assert.equal(whyAsk({ ...OUTSIDE, historyLength: 2 }), "page");
  assert.equal(whyAsk({ ...OUTSIDE, openerTabId: 12 }), "page");
  assert.equal(whyAsk({ ...OUTSIDE, windowType: "popup" }), "page");
});

test("a handler page that is reloaded or restored waits for a click", () => {
  assert.equal(whyAsk({ ...OUTSIDE, navigationType: "reload" }), "again");
  assert.equal(whyAsk({ ...OUTSIDE, navigationType: "back_forward" }), "again");
  assert.equal(whyAsk({ ...OUTSIDE, historyLength: 2, navigationType: "back_forward" }), "page");
});
