// The page Firefox opens for an ext+linkrouter: link: it checks the link, opens its URL in the container and the
// tab group and closes itself. Anything that isn't allowed stays on this page with the reason.
import { cameFromPage, findContainer, isAllowed, linkFromHash } from "./links.js";
import { loadSettings, saveSettings } from "./storage.js";
import { leave, openLink } from "./tabs.js";

const message = document.getElementById("message");
const target = document.getElementById("target");
const action = document.getElementById("action");

// Whether the link came from a web page: such a link is only opened after a click on this page.
const fromPage = cameFromPage(history.length);

document.getElementById("options").addEventListener("click", () => browser.runtime.openOptionsPage());

function stop(text) {
  message.textContent = text;
}

// Shows the button; a click runs the work once and shows why when it fails.
function offer(label, work) {
  action.textContent = label;
  action.hidden = false;
  action.addEventListener("click", async () => {
    action.disabled = true;
    try {
      await work();
    } catch (err) {
      stop(`Not opened: ${err.message}`);
    }
  }, { once: true });
}

async function openIn(identity, link) {
  const self = await browser.tabs.getCurrent();
  const problem = await openLink(identity, link, self?.windowId);
  if (problem) {
    stop(`Opened, but not in the tab group "${link.group}": ${problem}`);
    return;
  }
  await leave(self, fromPage, () => history.back());
}

async function allowAndOpen(identity, name, link) {
  // Read the list again: it may have changed on the options page or in another tab since this page loaded.
  const { containers } = await loadSettings();
  if (!containers.includes(name)) {
    await saveSettings({ containers: [...containers, name] });
  }
  await openIn(identity, link);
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

  const allowed = await loadSettings();
  if (!isAllowed(link.host, allowed.hosts, true)) {
    stop(`Not opened: ${link.host} is not an allowed host. Add it under Options if you trust links to it.`);
    return;
  }
  let identity = null;
  if (link.container) {
    let identities;
    try {
      identities = await browser.contextualIdentities.query({});
    } catch {
      stop(`Not opened: containers are switched off in Firefox, so there is no container "${link.container}".`);
      return;
    }
    identity = findContainer(identities, link.container);
    if (!identity) {
      const names = identities.map((i) => `"${i.name}"`).join(", ");
      stop(`Not opened: there is no container "${link.container}". Containers: ${names || "none"}.`);
      return;
    }
    if (!isAllowed(link.container, allowed.containers)) {
      stop(`Links may not open in the container "${link.container}" yet.`);
      offer(`Allow "${link.container}" and open`, () => allowAndOpen(identity, link.container, link));
      return;
    }
  }
  if (fromPage) {
    stop("This link comes from a web page. Open it only if you expected it.");
    offer("Open", () => openIn(identity, link));
    return;
  }
  await openIn(identity, link);
}

main().catch((err) => stop(`Not opened: ${err.message}`));
