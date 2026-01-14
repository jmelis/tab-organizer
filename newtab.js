// State
let windows = [];
let tabGroups = {};
let draggedTab = null;
let currentTabId = null;

// Initialize the extension
async function init() {
  // Get the current tab ID so we can close it when navigating
  const [currentTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  currentTabId = currentTab?.id;

  await loadTabs();
  renderWindows();
  updateStats();
}

// Load all tabs from all windows
async function loadTabs() {
  windows = await chrome.windows.getAll({ populate: true });

  // Load tab groups
  if (chrome.tabGroups) {
    const groups = await chrome.tabGroups.query({});
    tabGroups = {};
    groups.forEach(group => {
      tabGroups[group.id] = group;
    });
  }
}

// Render all windows and their tabs
function renderWindows() {
  const container = document.getElementById('windows-container');
  container.innerHTML = '';

  windows.forEach((window, windowIndex) => {
    const windowEl = createWindowElement(window, windowIndex);
    container.appendChild(windowEl);
  });
}

// Create a window element
function createWindowElement(window, windowIndex) {
  const windowEl = document.createElement('div');
  windowEl.className = 'window';
  windowEl.dataset.windowId = window.id;

  const header = document.createElement('div');
  header.className = 'window-header';

  const headerLeft = document.createElement('div');
  headerLeft.className = 'window-header-left';

  const title = document.createElement('div');
  title.className = 'window-title';
  title.textContent = `Window ${windowIndex + 1}${window.focused ? ' (Current)' : ''}`;

  const info = document.createElement('div');
  info.className = 'window-info';
  info.textContent = `${window.tabs.length} tabs`;

  headerLeft.appendChild(title);
  headerLeft.appendChild(info);

  // Window actions
  const actions = document.createElement('div');
  actions.className = 'window-actions';

  const consolidateBtn = document.createElement('button');
  consolidateBtn.className = 'window-btn consolidate-btn';
  consolidateBtn.textContent = 'Consolidate';
  consolidateBtn.title = 'Move all tabs from other windows to this window';
  consolidateBtn.onclick = () => consolidateTabs(window.id);

  // Disable consolidate button if there's only one window
  if (windows.length === 1) {
    consolidateBtn.disabled = true;
    consolidateBtn.classList.add('disabled');
    consolidateBtn.title = 'No other windows to consolidate';
  }

  const closeAllBtn = document.createElement('button');
  closeAllBtn.className = 'window-btn close-all-btn';
  closeAllBtn.textContent = 'Close All';
  closeAllBtn.title = 'Close all tabs in this window';
  closeAllBtn.onclick = () => closeAllTabs(window.id);

  actions.appendChild(consolidateBtn);
  actions.appendChild(closeAllBtn);

  header.appendChild(headerLeft);
  header.appendChild(actions);

  const tabsList = document.createElement('div');
  tabsList.className = 'tabs-list';
  tabsList.dataset.windowId = window.id;

  // Add drop zone functionality
  setupDropZone(tabsList, window.id);

  window.tabs.forEach(tab => {
    const tabEl = createTabElement(tab, window.id);
    tabsList.appendChild(tabEl);
  });

  windowEl.appendChild(header);
  windowEl.appendChild(tabsList);

  return windowEl;
}

// Create a tab element
function createTabElement(tab, windowId) {
  const tabEl = document.createElement('div');
  tabEl.className = 'tab-item';
  if (tab.pinned) {
    tabEl.classList.add('pinned');
  }
  tabEl.draggable = true;
  tabEl.dataset.tabId = tab.id;
  tabEl.dataset.windowId = windowId;

  // Tab group indicator
  if (tab.groupId && tab.groupId !== -1 && tabGroups[tab.groupId]) {
    const groupIndicator = document.createElement('div');
    groupIndicator.className = 'tab-group-indicator';
    groupIndicator.style.backgroundColor = tabGroups[tab.groupId].color;
    tabEl.appendChild(groupIndicator);
  }

  // Pin indicator
  if (tab.pinned) {
    const pinIndicator = document.createElement('span');
    pinIndicator.className = 'pin-indicator';
    pinIndicator.textContent = '📌';
    pinIndicator.title = 'Pinned';
    tabEl.appendChild(pinIndicator);
  }

  // Favicon
  const favicon = document.createElement('img');
  favicon.className = 'tab-favicon';
  favicon.src = tab.favIconUrl || 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><text y="14" font-size="14">📄</text></svg>';
  favicon.onerror = () => {
    favicon.src = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><text y="14" font-size="14">📄</text></svg>';
  };

  // Tab content
  const content = document.createElement('div');
  content.className = 'tab-content';

  const mainInfo = document.createElement('div');
  mainInfo.className = 'tab-main-info';

  // Tab group badge
  if (tab.groupId && tab.groupId !== -1 && tabGroups[tab.groupId]) {
    const badge = document.createElement('span');
    badge.className = 'group-badge';
    badge.style.backgroundColor = tabGroups[tab.groupId].color;
    badge.textContent = tabGroups[tab.groupId].title || 'Group';
    mainInfo.appendChild(badge);
  }

  const title = document.createElement('div');
  title.className = 'tab-title';
  title.textContent = tab.title || 'Untitled';
  title.title = tab.title;

  mainInfo.appendChild(title);

  const url = document.createElement('div');
  url.className = 'tab-url';
  try {
    const urlObj = new URL(tab.url);
    url.textContent = urlObj.hostname;
  } catch (e) {
    url.textContent = tab.url;
  }
  url.title = tab.url;

  mainInfo.appendChild(url);

  content.appendChild(mainInfo);

  // Actions
  const actions = document.createElement('div');
  actions.className = 'tab-actions';

  const pinBtn = document.createElement('button');
  pinBtn.className = 'tab-action-btn pin-btn';
  pinBtn.innerHTML = tab.pinned ? '📍' : '📌';
  pinBtn.title = tab.pinned ? 'Unpin tab' : 'Pin tab';
  pinBtn.onclick = (e) => {
    e.stopPropagation();
    togglePin(tab.id, !tab.pinned);
  };

  const closeBtn = document.createElement('button');
  closeBtn.className = 'tab-action-btn close-btn';
  closeBtn.innerHTML = '×';

  // Don't allow closing the current new tab page
  if (tab.id === currentTabId) {
    closeBtn.classList.add('disabled');
    closeBtn.title = 'Cannot close current tab';
    closeBtn.disabled = true;
  } else {
    closeBtn.title = 'Close tab';
    closeBtn.onclick = (e) => {
      e.stopPropagation();
      closeTab(tab.id);
    };
  }

  actions.appendChild(pinBtn);
  actions.appendChild(closeBtn);

  tabEl.appendChild(favicon);
  tabEl.appendChild(content);
  tabEl.appendChild(actions);

  // Add click handler to focus tab and close this new tab page
  tabEl.addEventListener('click', async () => {
    // Don't navigate if clicking on the current tab
    if (tab.id === currentTabId) return;

    await chrome.tabs.update(tab.id, { active: true });
    await chrome.windows.update(windowId, { focused: true });

    // Close the new tab page
    if (currentTabId) {
      chrome.tabs.remove(currentTabId);
    }
  });

  // Drag and drop handlers
  setupDragAndDrop(tabEl, tab);

  return tabEl;
}

// Setup drag and drop for a tab element
function setupDragAndDrop(tabEl, tab) {
  tabEl.addEventListener('dragstart', (e) => {
    draggedTab = {
      tabId: tab.id,
      windowId: tab.windowId,
      index: tab.index,
      groupId: tab.groupId,
      pinned: tab.pinned
    };
    tabEl.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
  });

  tabEl.addEventListener('dragend', (e) => {
    tabEl.classList.remove('dragging');
    document.querySelectorAll('.drag-over').forEach(el => {
      el.classList.remove('drag-over');
    });
    draggedTab = null;
  });

  tabEl.addEventListener('dragover', (e) => {
    e.preventDefault();
    if (draggedTab && draggedTab.tabId !== tab.id) {
      tabEl.classList.add('drag-over');
    }
  });

  tabEl.addEventListener('dragleave', (e) => {
    tabEl.classList.remove('drag-over');
  });

  tabEl.addEventListener('drop', async (e) => {
    e.preventDefault();
    tabEl.classList.remove('drag-over');

    if (draggedTab && draggedTab.tabId !== tab.id) {
      await moveTab(draggedTab.tabId, parseInt(tabEl.dataset.windowId), tab.index);
    }
  });
}

// Setup drop zone for a tabs list
function setupDropZone(tabsList, windowId) {
  tabsList.addEventListener('dragover', (e) => {
    e.preventDefault();
    const draggingElement = document.querySelector('.dragging');
    if (draggingElement && !e.target.closest('.tab-item')) {
      tabsList.classList.add('drag-over');
    }
  });

  tabsList.addEventListener('dragleave', (e) => {
    if (!tabsList.contains(e.relatedTarget)) {
      tabsList.classList.remove('drag-over');
    }
  });

  tabsList.addEventListener('drop', async (e) => {
    e.preventDefault();
    tabsList.classList.remove('drag-over');

    if (draggedTab && !e.target.closest('.tab-item')) {
      // Move to end of window
      await moveTab(draggedTab.tabId, windowId, -1);
    }
  });
}

// Move a tab to a new window and/or position
async function moveTab(tabId, targetWindowId, targetIndex) {
  try {
    const tab = await chrome.tabs.get(tabId);

    if (tab.windowId !== targetWindowId) {
      // Move to different window
      await chrome.tabs.move(tabId, {
        windowId: targetWindowId,
        index: targetIndex
      });
    } else {
      // Move within same window
      await chrome.tabs.move(tabId, { index: targetIndex });
    }

    // Reload the view
    await loadTabs();
    renderWindows();
    updateStats();
  } catch (error) {
    console.error('Error moving tab:', error);
  }
}

// Toggle pin status of a tab
async function togglePin(tabId, shouldPin) {
  try {
    await chrome.tabs.update(tabId, { pinned: shouldPin });

    // Reload the view
    await loadTabs();
    renderWindows();
    updateStats();
  } catch (error) {
    console.error('Error toggling pin:', error);
  }
}

// Close a tab
async function closeTab(tabId) {
  try {
    await chrome.tabs.remove(tabId);

    // Reload the view
    await loadTabs();
    renderWindows();
    updateStats();
  } catch (error) {
    console.error('Error closing tab:', error);
  }
}

// Close all tabs in a window
async function closeAllTabs(windowId) {
  try {
    const window = windows.find(w => w.id === windowId);
    if (!window) return;

    // Load exclusion patterns
    const result = await chrome.storage.sync.get(['exclusionPatterns']);
    const patterns = result.exclusionPatterns || [];
    const regexes = patterns.map(p => {
      try {
        return new RegExp(p);
      } catch (e) {
        console.error('Invalid pattern:', p, e);
        return null;
      }
    }).filter(r => r !== null);

    // Filter tabs to close (exclude pinned, grouped, current tab, and pattern-matched tabs)
    const tabsToClose = window.tabs.filter(tab => {
      // Don't close pinned tabs
      if (tab.pinned) return false;

      // Don't close tabs in a group
      if (tab.groupId && tab.groupId !== -1) return false;

      // Don't close the current new tab page
      if (tab.id === currentTabId) return false;

      // Don't close tabs matching exclusion patterns
      if (regexes.some(regex => regex.test(tab.url))) return false;

      return true;
    });

    if (tabsToClose.length === 0) {
      alert('No tabs to close (all tabs are pinned, grouped, or excluded)');
      return;
    }

    // Filter tabs to save to history (exclude based on history exclusion patterns)
    const historyResult = await chrome.storage.sync.get(['historyExclusionPatterns']);
    const historyPatterns = historyResult.historyExclusionPatterns || [];
    const historyRegexes = historyPatterns.map(p => {
      try {
        return new RegExp(p);
      } catch (e) {
        console.error('Invalid history pattern:', p, e);
        return null;
      }
    }).filter(r => r !== null);

    const tabsToSaveToHistory = tabsToClose.filter(tab => {
      return !historyRegexes.some(regex => regex.test(tab.url));
    });

    // Notify background script to track this close event (only tabs not excluded from history)
    if (tabsToSaveToHistory.length > 0) {
      await chrome.runtime.sendMessage({
        action: 'trackCloseEvent',
        tabs: tabsToSaveToHistory
      });
    }

    const tabIds = tabsToClose.map(tab => tab.id);
    await chrome.tabs.remove(tabIds);

    // Reload the view
    await loadTabs();
    renderWindows();
    updateStats();
  } catch (error) {
    console.error('Error closing all tabs:', error);
  }
}

// Consolidate all tabs from other windows into the target window
async function consolidateTabs(targetWindowId) {
  try {
    const otherWindows = windows.filter(w => w.id !== targetWindowId);
    if (otherWindows.length === 0) {
      return;
    }

    // Move all tabs from other windows to target window
    for (const window of otherWindows) {
      for (const tab of window.tabs) {
        await chrome.tabs.move(tab.id, {
          windowId: targetWindowId,
          index: -1
        });
      }
    }

    // Reload the view
    await loadTabs();
    renderWindows();
    updateStats();
  } catch (error) {
    console.error('Error consolidating tabs:', error);
  }
}

// Update statistics
function updateStats() {
  const totalTabs = windows.reduce((sum, window) => sum + window.tabs.length, 0);
  document.getElementById('tab-count').textContent = `${totalTabs} tab${totalTabs !== 1 ? 's' : ''}`;
  document.getElementById('window-count').textContent = `${windows.length} window${windows.length !== 1 ? 's' : ''}`;
}

// Open history page
document.getElementById('history-btn')?.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('history.html') });
});

// Start the extension
document.addEventListener('DOMContentLoaded', init);
