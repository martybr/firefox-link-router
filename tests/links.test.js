// Run: node --test tests
import assert from "node:assert/strict";
import { test } from "node:test";

import { isAllowed, linkFromHash, parseLink, parseList } from "../links.js";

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
