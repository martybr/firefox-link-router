// The allowed hosts and containers, in browser.storage.local.
import { DEFAULTS } from "./links.js";

export async function loadSettings() {
  const saved = await browser.storage.local.get(DEFAULTS);
  return { hosts: saved.hosts || [], containers: saved.containers || [] };
}

export function saveSettings(value) {
  return browser.storage.local.set(value);
}
