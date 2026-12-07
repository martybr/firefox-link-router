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

- the URL is `https`, without a user name, password or port;
- a tab group title has at most 100 characters;
- the page that handles the link is not inside a frame (so a web page can't trick you into clicking its button);
- its host is on the list of allowed hosts (exact names; only `github.com` by default);
- the container exists and is on the list of allowed containers (empty by default).

Hosts and containers are set on the options page (`about:addons` → Link Router → Options). When a link names
a container that isn't allowed yet, the page that opens offers a button to allow it: you have to click that
yourself, and a web page can't do it for you. A host can only be added on the options page. Everything that is
refused stays on that page with the reason.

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
   npm run lint
   WEB_EXT_API_KEY=… WEB_EXT_API_SECRET=… npx --yes web-ext@8 sign --channel unlisted \
     --ignore-files tests package.json README.md
   ```

3. Open the `.xpi` from `web-ext-artifacts/` in Firefox and install it. Remove the temporary add-on first.

For a new version, raise `version` in `manifest.json` and sign again.

## Publishing on addons.mozilla.org (listed)

`meta.json` holds the listing for the first listed version: summary, description, category, homepage and the MIT
license. It is not part of the add-on itself.

```sh
npm test && npm run lint
WEB_EXT_API_KEY=… WEB_EXT_API_SECRET=… npx --yes web-ext@8 sign --channel listed --amo-metadata meta.json \
  --ignore-files tests package.json README.md meta.json
```

Later versions need no metadata. The icon is `icons/link-router.svg`; `icons/link-router-128.png` is the same icon as
PNG, made with `sips -s format png -z 128 128 icons/link-router.svg --out icons/link-router-128.png`, because the
listing only takes PNG or JPEG.

Tab groups need Firefox 139 or later (`tabs.group()` and the `tabGroups` API).

## Development

- `links.js`: the checks of a link, without browser APIs; `npm test` (or `node --test tests`) tests them.
- `open.html`/`open.js`: the page Firefox opens for a link (`protocol_handlers` in `manifest.json`).
- `options.html`/`options.js`: the allowed hosts and containers, in `browser.storage.local`.
