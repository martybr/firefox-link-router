// The checks of a link, without browser APIs, so they can be tested with node (tests/links.test.js).

export const SCHEME = "ext+linkrouter:";
export const MAX_GROUP_TITLE = 100;

// Hosts and containers that are allowed when nothing is saved yet. A container is allowed with the button on the
// page that opens the link (a click by you; a web page can't click there), a host only on the options page.
export const DEFAULTS = { hosts: ["github.com"], containers: [] };

// The link from the address of the handler page: Firefox puts the link, escaped, after the "#".
export function linkFromHash(hash) {
  let raw;
  try {
    raw = decodeURIComponent(hash.replace(/^#/, ""));
  } catch {
    throw new Error("the link is not escaped correctly");
  }
  return parseLink(raw);
}

// "ext+linkrouter:container=<name>&group=<tab group>&url=<escaped https URL>" -> { container, group, url, host }.
// container and group are optional, but a link needs at least one of them; without a container the link opens in no
// container, without a group in no tab group.
export function parseLink(raw) {
  if (!raw.toLowerCase().startsWith(SCHEME)) {
    throw new Error(`not a ${SCHEME} link`);
  }
  const params = new URLSearchParams(raw.slice(SCHEME.length));
  const container = (params.get("container") || "").trim();
  const group = (params.get("group") || "").trim();
  const target = (params.get("url") || "").trim();
  if (!container && !group) {
    throw new Error("the link names no container and no tab group");
  }
  if (group.length > MAX_GROUP_TITLE) {
    throw new Error(`the tab group title is longer than ${MAX_GROUP_TITLE} characters`);
  }
  if (!target) {
    throw new Error("the link has no url");
  }
  let url;
  try {
    url = new URL(target);
  } catch {
    throw new Error(`not a valid URL: ${target}`);
  }
  if (url.protocol !== "https:") {
    throw new Error(`only https links are opened, not ${url.protocol}`);
  }
  if (url.username || url.password) {
    throw new Error("links with a user name or password are not opened");
  }
  if (url.port) {
    throw new Error(`links with a port (${url.port}) are not opened`);
  }
  return { container, group, url: url.href, host: url.hostname.toLowerCase() };
}

// One entry per line (or comma), trimmed, without empty lines and doubles.
export function parseList(text, lower = false) {
  const items = String(text || "")
    .split(/[\n,]/)
    .map((item) => (lower ? item.trim().toLowerCase() : item.trim()))
    .filter(Boolean);
  return [...new Set(items)];
}

export function isAllowed(value, allowed, lower = false) {
  const wanted = lower ? value.toLowerCase() : value;
  return (allowed || []).some((item) => (lower ? item.toLowerCase() : item) === wanted);
}
