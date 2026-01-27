// Track only tabs closed via "Close All Tabs" button
// No automatic tracking of all tab closes

// Handle keyboard commands
chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'toggle-search') {
    // Get the active tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      // Send message to the new tab page to toggle search
      try {
        await chrome.tabs.sendMessage(tab.id, { action: 'toggleSearch' });
      } catch (e) {
        // Tab might not be our new tab page, ignore errors
      }
    }
  }
});

// Save a group of closed tabs to storage
async function saveClosedTabsGroup(tabs) {
  const closeEvent = {
    id: Date.now(), // Use timestamp as unique ID
    timestamp: Date.now(),
    tabs: tabs,
    count: tabs.length
  };

  // Get existing history
  const result = await chrome.storage.local.get(['closedTabsHistory']);
  const history = result.closedTabsHistory || [];

  // Add new event at the beginning
  history.unshift(closeEvent);

  // Keep only last 1000 close events to avoid storage bloat
  const trimmedHistory = history.slice(0, 1000);

  // Save back to storage
  await chrome.storage.local.set({ closedTabsHistory: trimmedHistory });
}

// Listen for messages from popup or other pages
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'trackCloseEvent') {
    // Save the tabs that are about to be closed
    saveClosedTabsGroup(message.tabs).then(() => {
      sendResponse({ success: true });
    });
    return true;
  }

  if (message.action === 'getClosedTabsHistory') {
    chrome.storage.local.get(['closedTabsHistory']).then(result => {
      sendResponse({ history: result.closedTabsHistory || [] });
    });
    return true; // Keep channel open for async response
  }

  if (message.action === 'clearHistory') {
    chrome.storage.local.set({ closedTabsHistory: [] }).then(() => {
      sendResponse({ success: true });
    });
    return true;
  }

  if (message.action === 'restoreTab') {
    chrome.tabs.create({ url: message.url }).then(() => {
      sendResponse({ success: true });
    });
    return true;
  }

  if (message.action === 'restoreCloseEvent') {
    // Restore all tabs from a close event
    const urls = message.tabs.map(tab => tab.url);
    Promise.all(urls.map(url => chrome.tabs.create({ url, active: false }))).then(() => {
      sendResponse({ success: true });
    });
    return true;
  }
});