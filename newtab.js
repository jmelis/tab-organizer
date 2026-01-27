// State
let windows = [];
let tabGroups = {};
let draggedTab = null;
let currentTabId = null;

// Initialize the extension
async function init() {
  // Load saved theme
  await loadTheme();

  // Get the current tab ID so we can close it when navigating
  const [currentTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  currentTabId = currentTab?.id;

  await loadTabs();
  renderWindows();
  updateStats();

  // Setup theme selector
  setupThemeSelector();
}

// Load theme from storage
async function loadTheme() {
  const result = await chrome.storage.sync.get(['theme']);
  const theme = result.theme || 'theme-dark-ide';
  applyTheme(theme);
}

// Apply theme to body
function applyTheme(theme) {
  document.body.className = theme;
  const themeSelect = document.getElementById('theme-select');
  if (themeSelect) {
    themeSelect.value = theme;
  }
}

// Save theme to storage
async function saveTheme(theme) {
  await chrome.storage.sync.set({ theme });
}

// Setup theme selector event listener
function setupThemeSelector() {
  const themeSelect = document.getElementById('theme-select');
  if (themeSelect) {
    themeSelect.addEventListener('change', async (e) => {
      const theme = e.target.value;
      applyTheme(theme);
      await saveTheme(theme);
    });
  }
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
  const visibleTabCount = window.tabs.filter(tab => tab.id !== currentTabId).length;
  info.textContent = `${visibleTabCount} tab${visibleTabCount !== 1 ? 's' : ''}`;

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

  const sortBtn = document.createElement('button');
  sortBtn.className = 'window-btn sort-btn';
  sortBtn.textContent = 'Sort by Domain';
  sortBtn.title = 'Sort tabs by domain (Google first, then alphabetically)';
  sortBtn.onclick = () => sortTabsByDomain(window.id);

  const closeAllBtn = document.createElement('button');
  closeAllBtn.className = 'window-btn close-all-btn';
  closeAllBtn.textContent = 'Close All';
  closeAllBtn.title = 'Close all tabs in this window';
  closeAllBtn.onclick = () => closeAllTabs(window.id);

  actions.appendChild(consolidateBtn);
  actions.appendChild(sortBtn);
  actions.appendChild(closeAllBtn);

  header.appendChild(headerLeft);
  header.appendChild(actions);

  const tabsList = document.createElement('div');
  tabsList.className = 'tabs-list';
  tabsList.dataset.windowId = window.id;

  // Add drop zone functionality
  setupDropZone(tabsList, window.id);

  // Filter out the current tab organizer tab
  const visibleTabs = window.tabs.filter(tab => tab.id !== currentTabId);

  // Track seen URLs to identify duplicates
  const seenUrls = new Set();

  visibleTabs.forEach(tab => {
    const isDuplicate = seenUrls.has(tab.url);
    seenUrls.add(tab.url);
    const tabEl = createTabElement(tab, window.id, isDuplicate);
    tabsList.appendChild(tabEl);
  });

  windowEl.appendChild(header);
  windowEl.appendChild(tabsList);

  return windowEl;
}

// Create a tab element
function createTabElement(tab, windowId, isDuplicate = false) {
  const tabEl = document.createElement('div');
  tabEl.className = 'tab-item';
  if (tab.pinned) {
    tabEl.classList.add('pinned');
  }
  tabEl.draggable = true;
  tabEl.dataset.tabId = tab.id;
  tabEl.dataset.windowId = windowId;

  // Duplicate indicator (shown on duplicates, not the first occurrence)
  if (isDuplicate) {
    const dupIndicator = document.createElement('dup');
    dupIndicator.className = 'dup-indicator';
    dupIndicator.textContent = 'dup';
    tabEl.appendChild(dupIndicator);
  }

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

  // Middle-click to close tab
  tabEl.addEventListener('auxclick', (e) => {
    if (e.button === 1) {
      e.preventDefault();
      e.stopPropagation();
      if (tab.id !== currentTabId) {
        closeTab(tab.id);
      }
    }
  });

  // Show full URL in status bar on hover
  tabEl.addEventListener('mouseenter', () => {
    const statusBar = document.getElementById('status-bar');
    statusBar.textContent = tab.url;
    statusBar.classList.add('visible');
  });

  tabEl.addEventListener('mouseleave', () => {
    const statusBar = document.getElementById('status-bar');
    statusBar.classList.remove('visible');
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

// Sort tabs by domain (Google domains first, then by domain levels right-to-left)
async function sortTabsByDomain(windowId) {
  try {
    const window = windows.find(w => w.id === windowId);
    if (!window) return;

    // Get domain from URL
    const getDomain = (url) => {
      try {
        return new URL(url).hostname;
      } catch (e) {
        return url;
      }
    };

    // Compare domains by levels from right to left
    // e.g., for c.b.a.com: first compare by 'a.com', then 'b', then 'c'
    const compareDomains = (domainA, domainB) => {
      const partsA = domainA.split('.').reverse();
      const partsB = domainB.split('.').reverse();

      const maxLen = Math.max(partsA.length, partsB.length);
      for (let i = 0; i < maxLen; i++) {
        const partA = partsA[i] || '';
        const partB = partsB[i] || '';
        const cmp = partA.localeCompare(partB);
        if (cmp !== 0) return cmp;
      }
      return 0;
    };

    // Separate pinned and unpinned tabs (pinned tabs stay in place)
    const pinnedTabs = window.tabs.filter(tab => tab.pinned);
    const unpinnedTabs = window.tabs.filter(tab => !tab.pinned);

    // Sort unpinned tabs: Google domains first, then by domain levels
    const isGoogleDomain = (domain) => {
      return domain === 'google.com' || domain.endsWith('.google.com');
    };

    unpinnedTabs.sort((a, b) => {
      const domainA = getDomain(a.url);
      const domainB = getDomain(b.url);

      // Google domains always come first
      const isGoogleA = isGoogleDomain(domainA);
      const isGoogleB = isGoogleDomain(domainB);

      if (isGoogleA && !isGoogleB) return -1;
      if (!isGoogleA && isGoogleB) return 1;

      // Otherwise sort by domain levels (right to left)
      return compareDomains(domainA, domainB);
    });

    // Move tabs to their new positions (after all pinned tabs)
    const startIndex = pinnedTabs.length;
    for (let i = 0; i < unpinnedTabs.length; i++) {
      await chrome.tabs.move(unpinnedTabs[i].id, {
        index: startIndex + i
      });
    }

    // Reload the view
    await loadTabs();
    renderWindows();
    updateStats();
  } catch (error) {
    console.error('Error sorting tabs by domain:', error);
  }
}

// Update statistics
function updateStats() {
  const totalTabs = windows.reduce((sum, window) => {
    return sum + window.tabs.filter(tab => tab.id !== currentTabId).length;
  }, 0);
  document.getElementById('tab-count').textContent = `${totalTabs} tab${totalTabs !== 1 ? 's' : ''}`;
  document.getElementById('window-count').textContent = `${windows.length} window${windows.length !== 1 ? 's' : ''}`;
}

// Open history page
document.getElementById('history-btn')?.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('history.html') });
});

// ==================== FUZZY SEARCH ====================

let searchVisible = false;
let topMatch = null;

// Score a match - higher is better, 0 means no match
function fuzzyScore(query, text) {
  query = query.toLowerCase();
  text = text.toLowerCase();

  // Exact full match
  if (text === query) return 10000;

  // Text starts with query
  if (text.startsWith(query)) return 5000 + (query.length / text.length) * 100;

  // Query is a contiguous substring
  const substringIndex = text.indexOf(query);
  if (substringIndex !== -1) {
    // Bonus for matching at word boundary
    if (substringIndex === 0 || /\W/.test(text[substringIndex - 1])) {
      return 3000 + (query.length / text.length) * 100;
    }
    return 2000 + (query.length / text.length) * 100;
  }

  // Word starts with query
  const words = text.split(/\W+/);
  for (const word of words) {
    if (word.startsWith(query)) {
      return 1500;
    }
  }

  // Fuzzy match - but only if characters are reasonably close together
  let queryIndex = 0;
  let firstMatchIndex = -1;
  let lastMatchIndex = -1;

  for (let i = 0; i < text.length && queryIndex < query.length; i++) {
    if (text[i] === query[queryIndex]) {
      if (firstMatchIndex === -1) firstMatchIndex = i;
      lastMatchIndex = i;
      queryIndex++;
    }
  }

  // All characters found
  if (queryIndex === query.length) {
    const matchSpan = lastMatchIndex - firstMatchIndex + 1;
    const density = query.length / matchSpan;

    // Only accept fuzzy matches where characters are close together
    // (span should be at most 3x the query length)
    if (matchSpan <= query.length * 3) {
      return Math.round(500 * density);
    }
  }

  return 0;
}

// Get all tabs as flat array with their elements
function getAllTabsWithElements() {
  const tabs = [];
  document.querySelectorAll('.tab-item').forEach(el => {
    const tabId = parseInt(el.dataset.tabId);
    const windowId = parseInt(el.dataset.windowId);
    const title = el.querySelector('.tab-title')?.textContent || '';
    const url = el.querySelector('.tab-url')?.textContent || '';
    tabs.push({ el, tabId, windowId, title, url });
  });
  return tabs;
}

// Perform search and update UI
function performSearch(query) {
  const tabs = getAllTabsWithElements();

  // Clear previous search state
  tabs.forEach(({ el }) => {
    el.classList.remove('search-match', 'search-top-match', 'search-hidden');
  });
  topMatch = null;

  if (!query.trim()) {
    return;
  }

  // Score and filter tabs
  const scored = tabs.map(tab => ({
    ...tab,
    score: Math.max(
      fuzzyScore(query, tab.title),
      fuzzyScore(query, tab.url)
    )
  })).filter(t => t.score > 0);

  // Sort by score descending
  scored.sort((a, b) => b.score - a.score);

  // Hide non-matching tabs
  tabs.forEach(({ el, tabId }) => {
    const isMatch = scored.some(s => s.tabId === tabId);
    if (!isMatch) {
      el.classList.add('search-hidden');
    }
  });

  // Highlight matches
  scored.forEach((tab, index) => {
    if (index === 0) {
      tab.el.classList.add('search-top-match');
      topMatch = tab;
    } else {
      tab.el.classList.add('search-match');
    }
  });
}

// Show search
function showSearch() {
  const container = document.getElementById('search-container');
  const input = document.getElementById('search-input');
  container.classList.remove('hidden');
  input.value = '';
  input.focus();
  searchVisible = true;
}

// Hide search and reset
function hideSearch() {
  const container = document.getElementById('search-container');
  const input = document.getElementById('search-input');
  container.classList.add('hidden');
  input.value = '';
  searchVisible = false;
  topMatch = null;

  // Reset all tabs visibility
  document.querySelectorAll('.tab-item').forEach(el => {
    el.classList.remove('search-match', 'search-top-match', 'search-hidden');
  });
}

// Navigate to top match
async function navigateToTopMatch() {
  if (!topMatch) return;

  await chrome.tabs.update(topMatch.tabId, { active: true });
  await chrome.windows.update(topMatch.windowId, { focused: true });

  // Close the new tab page
  if (currentTabId) {
    chrome.tabs.remove(currentTabId);
  }
}

// Setup search keyboard handlers
function setupSearch() {
  const input = document.getElementById('search-input');

  // Global Cmd+K / Ctrl+K listener
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      if (searchVisible) {
        hideSearch();
      } else {
        showSearch();
      }
    }

    // Escape to close
    if (e.key === 'Escape' && searchVisible) {
      e.preventDefault();
      hideSearch();
    }
  });

  // Search input handlers
  input?.addEventListener('input', (e) => {
    performSearch(e.target.value);
  });

  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      navigateToTopMatch();
    }
  });
}

// Start the extension
document.addEventListener('DOMContentLoaded', () => {
  init();
  setupSearch();
});

// Listen for commands from background script
chrome.runtime.onMessage.addListener((message) => {
  if (message.action === 'toggleSearch') {
    if (searchVisible) {
      hideSearch();
    } else {
      showSearch();
    }
  }
});
