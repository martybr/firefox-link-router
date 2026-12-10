// The checks of a link, without browser APIs, so they can be tested with node (tests/links.test.js).

export const SCHEME = "ext+linkrouter:";
export const MAX_NAME = 100;

// An "&" that is not escaped in the url of a link adds a part that is not one of these.
const PARTS = ["container", "group", "url"];

// Characters that can make a name show as something else than it is: control characters (such as a new line) and
// the characters that change the direction of text.
const UNSAFE_IN_NAME = /[\p{Cc}\p{Bidi_Control}]/u;

// What a host on the options page may not contain: it is a name, not a URL, and matched exactly (no wildcards).
const NOT_IN_HOST = /[\s/\\:@?#*]/;
const IPV6_HOST = /^\[[0-9a-f:.]+\]$/i;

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
  const parts = [...params.keys()];
  if (parts.some((part) => !PARTS.includes(part))) {
    throw new Error("the link has more than a container, a group and a url (is the url escaped?)");
  }
  if (new Set(parts).size !== parts.length) {
    throw new Error("the link has a container, a group or a url twice");
  }
  const container = (params.get("container") || "").trim();
  const group = (params.get("group") || "").trim();
  const target = (params.get("url") || "").trim();
  if (!container && !group) {
    throw new Error("the link names no container and no tab group");
  }
  checkName("container name", container);
  checkName("tab group title", group);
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

// A name from a link is shown on the handler page, and a tab group title in Firefox itself.
function checkName(what, name) {
  if (name.length > MAX_NAME) {
    throw new Error(`the ${what} is longer than ${MAX_NAME} characters`);
  }
  if (UNSAFE_IN_NAME.test(name)) {
    throw new Error(`the ${what} has control or text direction characters`);
  }
}

// One entry per line (or comma), trimmed, without empty lines and doubles.
export function parseList(text, lower = false, separator = /[\n,]/) {
  const items = String(text || "")
    .split(separator)
    .map((item) => (lower ? item.trim().toLowerCase() : item.trim()))
    .filter(Boolean);
  return [...new Set(items)];
}

// The allowed containers from the options page. A container name can have a comma in it, so only a new line ends one.
export function parseContainers(text) {
  return parseList(text, false, "\n");
}

// The allowed hosts from the options page, in the form a link's host has (lower case, an international name as
// "xn--…"): { hosts, invalid }. invalid has the entries that are not a plain host name, such as "https://github.com",
// "github.com/", "github.com:443", "*.github.com" or "github.com." (a host is matched exactly).
export function parseHosts(text) {
  const hosts = [];
  const invalid = [];
  for (const entry of parseList(text)) {
    const host = hostName(entry);
    if (host) {
      hosts.push(host);
    } else {
      invalid.push(entry);
    }
  }
  return { hosts: [...new Set(hosts)], invalid };
}

function hostName(entry) {
  if ((NOT_IN_HOST.test(entry) && !IPV6_HOST.test(entry)) || entry.endsWith(".")) {
    return "";
  }
  try {
    const url = new URL(`https://${entry}/`);
    return url.href === `https://${url.hostname}/` ? url.hostname : "";
  } catch {
    return "";
  }
}

// The container with this name. Names are compared without spaces around them, like the name in the link and the
// names in the list of allowed containers. Firefox allows several containers with one name: the first one is taken.
export function findContainer(identities, name) {
  return identities.find((identity) => identity.name.trim() === name);
}

// Why a link waits for a click on the handler page, or "" when it opens at once.
// "page": the link comes from a web page. That loads the handler page in the tab of the page (a history), in a tab
// the page opened (an opener) or in a popup window. A link from outside Firefox gets a new tab with none of these.
// "again": the handler page is reloaded or came back with a restored tab, so it may have opened its link before.
export function whyAsk({ historyLength, openerTabId, windowType, navigationType }) {
  if (historyLength > 1 || openerTabId != null || windowType === "popup") {
    return "page";
  }
  if (navigationType === "reload" || navigationType === "back_forward") {
    return "again";
  }
  return "";
}

export function isAllowed(value, allowed, lower = false) {
  const wanted = lower ? value.toLowerCase() : value;
  return (allowed || []).some((item) => (lower ? item.toLowerCase() : item) === wanted);
}
