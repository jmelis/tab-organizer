// Load and display closed tabs history
async function loadHistory() {
  try {
    const response = await chrome.runtime.sendMessage({ action: 'getClosedTabsHistory' });
    const history = response?.history || [];
    displayHistory(history);
  } catch (error) {
    console.error('Error loading history:', error);
    // If background script isn't ready, try reading directly from storage
    const result = await chrome.storage.local.get(['closedTabsHistory']);
    const history = result.closedTabsHistory || [];
    displayHistory(history);
  }
}

function displayHistory(history) {

  const container = document.getElementById('historyContainer');

  if (history.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📭</div>
        <div>No closed tabs yet</div>
        <div style="font-size: 14px; margin-top: 5px;">Closed tabs will appear here</div>
      </div>
    `;
    return;
  }

  container.innerHTML = '';

  history.forEach(event => {
    const eventDiv = document.createElement('div');
    eventDiv.className = 'close-event';

    const eventHeader = document.createElement('div');
    eventHeader.className = 'event-header';

    const eventInfo = document.createElement('div');
    eventInfo.className = 'event-info';

    const eventTime = document.createElement('div');
    eventTime.className = 'event-time';
    eventTime.textContent = formatTimestamp(event.timestamp);

    const eventCount = document.createElement('div');
    eventCount.className = 'event-count';
    eventCount.textContent = `${event.count} tab${event.count > 1 ? 's' : ''}`;

    eventInfo.appendChild(eventTime);
    eventInfo.appendChild(eventCount);

    const restoreAllBtn = document.createElement('button');
    restoreAllBtn.className = 'restore-all-btn';
    restoreAllBtn.textContent = 'Restore All';
    restoreAllBtn.onclick = () => restoreCloseEvent(event);

    eventHeader.appendChild(eventInfo);
    eventHeader.appendChild(restoreAllBtn);

    const tabsList = document.createElement('div');
    tabsList.className = 'tabs-list';

    event.tabs.forEach(tab => {
      const tabItem = document.createElement('div');
      tabItem.className = 'tab-item';
      tabItem.onclick = () => restoreTab(tab.url);

      const favicon = document.createElement('img');
      if (tab.favIconUrl && tab.favIconUrl.startsWith('http')) {
        favicon.src = tab.favIconUrl;
        favicon.className = 'tab-favicon';
        favicon.onerror = () => {
          favicon.style.display = 'none';
          const placeholder = document.createElement('div');
          placeholder.className = 'tab-favicon default';
          tabItem.insertBefore(placeholder, tabItem.firstChild);
        };
      } else {
        favicon.className = 'tab-favicon default';
      }

      const tabInfo = document.createElement('div');
      tabInfo.className = 'tab-info';

      const tabTitle = document.createElement('div');
      tabTitle.className = 'tab-title';
      tabTitle.textContent = tab.title || 'Untitled';

      const tabUrl = document.createElement('div');
      tabUrl.className = 'tab-url';
      tabUrl.textContent = tab.url;

      tabInfo.appendChild(tabTitle);
      tabInfo.appendChild(tabUrl);

      tabItem.appendChild(favicon);
      tabItem.appendChild(tabInfo);

      tabsList.appendChild(tabItem);
    });

    eventDiv.appendChild(eventHeader);
    eventDiv.appendChild(tabsList);

    container.appendChild(eventDiv);
  });
}

// Format timestamp as relative time
function formatTimestamp(timestamp) {
  const now = Date.now();
  const diff = now - timestamp;

  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) {
    return `${days} day${days > 1 ? 's' : ''} ago`;
  } else if (hours > 0) {
    return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  } else if (minutes > 0) {
    return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
  } else {
    return 'Just now';
  }
}

// Restore a single tab
async function restoreTab(url) {
  try {
    await chrome.runtime.sendMessage({ action: 'restoreTab', url });
  } catch (error) {
    // Fallback if background script isn't responding
    await chrome.tabs.create({ url });
  }
}

// Restore all tabs from a close event
async function restoreCloseEvent(event) {
  try {
    await chrome.runtime.sendMessage({ action: 'restoreCloseEvent', tabs: event.tabs });
  } catch (error) {
    // Fallback if background script isn't responding
    const urls = event.tabs.map(tab => tab.url);
    await Promise.all(urls.map(url => chrome.tabs.create({ url, active: false })));
  }
}

// Load history on page load
loadHistory();

// Reload history every 5 seconds to show updated relative times
setInterval(loadHistory, 5000);
