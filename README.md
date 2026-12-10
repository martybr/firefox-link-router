# Link Router

A small Firefox add-on that opens links like

```
ext+linkrouter:container=Work&group=PR%20reviews&url=https%3A%2F%2Fgithub.com%2Fexample%2Frepo%2Fpull%2F1
```

in the named container and tab group. Both are optional, but a link needs at least one.
The tab group is found by its title (the one in the current window when there are several); when there is none, a
new group with that title is made.

Containers are built into Firefox; the Multi-Account Containers add-on is not needed. Firefox turns the container
feature on when an add-on that uses containers is installed, also when you only use tab groups: Firefox does not
let an add-on ask for that permission later. If containers are switched off again
(`privacy.userContext.enabled`), links with only a tab group still open.

With Multi-Account Containers, a site set to "Always open in" a container is reopened in a new tab there when
the link opens it elsewhere, and that new tab is not in the tab group. For such a site, name that same container
in the link.

Another program can open a link in the right place by running, on macOS,
`open -a Firefox 'ext+linkrouter:…'` instead of `open <url>` (container, group and URL percent-encoded).

## Safety

Any web page can contain an `ext+linkrouter:` link, so the add-on only opens a link when:

- it has a container, a tab group and a URL at most once and nothing else (an `&` that is not escaped in the URL
  would cut the URL short);
- the URL is `https`, without a user name, password or port;
- a container name and a tab group title have at most 100 characters and no control or text direction characters;
- the page that handles the link is not inside a frame (so a web page can't trick you into clicking its button);
- its host is on the list of allowed hosts (exact names; only `github.com` by default);
- the container exists and is on the list of allowed containers (empty by default);
- you click **Open** on the page that handles the link, when the link comes from a web page (the tab has a history,
  was opened from another tab in its window or is a popup window) or when that page is reloaded or restored with its
  tab. The button takes a click once the page has been visible for half a second. A link from outside Firefox opens
  at once.

Hosts and containers are set on the options page (`about:addons` → Link Router → Options). When a link names
a container that isn't allowed yet, the page that opens offers a button to allow it: you have to click that
yourself, and a web page can't do it for you. A host can only be added on the options page. Everything that is
refused stays on that page with the reason.

A host on the options page is an exact host name such as `github.com`: an entry with a scheme, path, port or
wildcard is not saved.

Before any of this, Firefox itself asks whether a web page may open `ext+linkrouter:` links at all ("Allow this
site to open the ext+linkrouter link?"). A link from outside Firefox doesn't get that question.

What these checks do not cover:

- The **Open** click for links from web pages is best effort. Firefox only reports the tab that opened the handler
  page while that tab is still open and in the same window, so these links look like links from outside Firefox
  and open at once:
  - a link that a web page opens in a new window (Shift+click);
  - a link that a web page opens in a new tab, when that page has closed itself before the handler page runs;
  - a link opened from a popup window, whose new tab lands in another window.
- An `&` that is not escaped in the URL is only refused when the part after it is not named `container`, `group` or
  `url`: in `group=G&url=https://github.com/x?a=1&container=Work` the URL ends at `a=1` and the container is
  `Work`. A program that sends links has to escape the URL (`quote(url, safe="")`).
- Only the URL in the link is checked. When that page redirects, the tab follows it to any host, in the container.
- A container is allowed by its name. Firefox allows several containers with one name: the first one is used, and
  a container that is renamed to an allowed name is allowed too.

## Trying it without signing

1. `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → pick `manifest.json` in this folder.
2. Add your hosts and container on the options page (the add-on's **Preferences** in `about:addons`).
3. Test from a terminal: `open -a Firefox 'ext+linkrouter:container=Work&group=Test&url=https%3A%2F%2Fgithub.com%2F'`.

A temporary add-on is gone after Firefox restarts, and the options with it.

## Installing it for good (signed, unlisted)

Firefox only installs signed add-ons. Mozilla signs an "unlisted" add-on for free: it is not published and is
only for you.

1. Log in at https://addons.mozilla.org and create API credentials under **Tools → Manage API Keys**.
2. Check and sign (with the keys in your environment, never in a file in this folder):

   ```sh
   npm ci
   npm test && npm run lint
   WEB_EXT_API_KEY=… WEB_EXT_API_SECRET=… npx --no-install web-ext sign --channel unlisted
   ```

   `npm ci` installs the exact `web-ext` version of `package-lock.json`; `--no-install` makes sure that one is
   used and nothing is downloaded while the keys are set.

3. Open the `.xpi` from `web-ext-artifacts/` in Firefox and install it. Remove the temporary add-on first.

For a new version, raise `version` in `manifest.json` and sign again.

## Publishing on addons.mozilla.org (listed)

`meta.json` holds the listing for the first listed version: summary, description, category, homepage and the MIT
license. It is not part of the add-on itself.

```sh
npm ci
npm test && npm run lint
WEB_EXT_API_KEY=… WEB_EXT_API_SECRET=… npx --no-install web-ext sign --channel listed --amo-metadata meta.json
```

Later versions need no metadata. The icon is `icons/link-router.svg`; `icons/link-router-128.png` is the same icon as
PNG, made with `sips -s format png -z 128 128 icons/link-router.svg --out icons/link-router-128.png`, because the
listing only takes PNG or JPEG.

The add-on needs Firefox 140 or later, so it also runs on Firefox ESR 140 (`strict_min_version` under `gecko` in
`manifest.json`): tab groups (`tabs.group()` and the `tabGroups` API) came with Firefox 139, but the
`data_collection_permissions` key in the manifest is only supported from 140 on desktop.

The add-on is for desktop Firefox only: Firefox for Android has no containers, tab groups or windows for an add-on.
That is why the manifest has no `gecko_android` key, which is what makes an add-on available on Android. `web-ext lint`
warns about Android without it, and that warning can stay.

## Development

`npm ci` installs the tools (`web-ext` and ESLint, exact versions). `npm test` runs the tests, `npm run lint` runs
ESLint and `web-ext lint`, `npm run build` makes the zip. The files that are not part of the add-on are listed once,
under `webExt.ignoreFiles` in `package.json`. GitHub Actions runs the tests and the lint on every push to `main` and
every pull request (`.github/workflows/ci.yml`).

- `links.js`: the checks of a link and of the options, without browser APIs.
- `tabs.js`: opens the tab in the container and the tab group; tested with a stand-in for the browser APIs.
- `storage.js`: the allowed hosts and containers, in `browser.storage.local`.
- `open.html`/`open.js`: the page Firefox opens for a link (`protocol_handlers` in `manifest.json`).
- `options.html`/`options.js`: the options page.
