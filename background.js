/**
 * background.js — Service Worker for Bookmark Out
 *
 * Updates the toolbar badge with the current bookmark count.
 */
async function updateBadge() {
  try {
    const tree = await chrome.bookmarks.getTree();
    let count = 0;
    function walk(nodes) {
      for (const node of nodes) {
        if (node.url) count++;
        if (node.children) walk(node.children);
      }
    }
    walk(tree);
    await chrome.action.setBadgeText({ text: count > 0 ? String(count) : '' });
    await chrome.action.setBadgeBackgroundColor({ color: '#5a7a62' });
  } catch {
    chrome.action.setBadgeText({ text: '' });
  }
}

chrome.runtime.onInstalled.addListener(updateBadge);
chrome.runtime.onStartup.addListener(updateBadge);
chrome.bookmarks.onCreated.addListener(updateBadge);
chrome.bookmarks.onRemoved.addListener(updateBadge);
chrome.bookmarks.onChanged.addListener(updateBadge);
chrome.bookmarks.onMoved.addListener(updateBadge);

updateBadge();
