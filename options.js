// Load and display patterns
async function loadPatterns() {
  const result = await chrome.storage.sync.get(['exclusionPatterns', 'historyExclusionPatterns']);
  const patterns = result.exclusionPatterns || [];
  const historyPatterns = result.historyExclusionPatterns || [];
  renderPatterns(patterns);
  renderHistoryPatterns(historyPatterns);
}

// Render patterns list
function renderPatterns(patterns) {
  const listEl = document.getElementById('patterns-list');

  if (patterns.length === 0) {
    listEl.innerHTML = '<div class="empty-state">No exclusion patterns defined</div>';
    return;
  }

  listEl.innerHTML = '';
  patterns.forEach((pattern, index) => {
    const item = document.createElement('div');
    item.className = 'pattern-item';

    const text = document.createElement('span');
    text.className = 'pattern-text';
    text.textContent = pattern;

    const removeBtn = document.createElement('button');
    removeBtn.className = 'pattern-remove';
    removeBtn.innerHTML = '×';
    removeBtn.title = 'Remove pattern';
    removeBtn.onclick = () => removePattern(index);

    item.appendChild(text);
    item.appendChild(removeBtn);
    listEl.appendChild(item);
  });
}

// Add new pattern
async function addPattern() {
  const input = document.getElementById('new-pattern');
  const pattern = input.value.trim();

  if (!pattern) {
    return;
  }

  // Validate regex
  try {
    new RegExp(pattern);
  } catch (e) {
    alert('Invalid regex pattern: ' + e.message);
    return;
  }

  const result = await chrome.storage.sync.get(['exclusionPatterns']);
  const patterns = result.exclusionPatterns || [];

  // Check for duplicates
  if (patterns.includes(pattern)) {
    alert('This pattern already exists');
    return;
  }

  patterns.push(pattern);
  await chrome.storage.sync.set({ exclusionPatterns: patterns });

  input.value = '';
  renderPatterns(patterns);
  showSaveStatus('Pattern added');
}

// Remove pattern
async function removePattern(index) {
  const result = await chrome.storage.sync.get(['exclusionPatterns']);
  const patterns = result.exclusionPatterns || [];

  patterns.splice(index, 1);
  await chrome.storage.sync.set({ exclusionPatterns: patterns });

  renderPatterns(patterns);
  showSaveStatus('Pattern removed');
}

// Render history patterns list
function renderHistoryPatterns(patterns) {
  const listEl = document.getElementById('history-patterns-list');

  if (patterns.length === 0) {
    listEl.innerHTML = '<div class="empty-state">No history exclusion patterns defined</div>';
    return;
  }

  listEl.innerHTML = '';
  patterns.forEach((pattern, index) => {
    const item = document.createElement('div');
    item.className = 'pattern-item';

    const text = document.createElement('span');
    text.className = 'pattern-text';
    text.textContent = pattern;

    const removeBtn = document.createElement('button');
    removeBtn.className = 'pattern-remove';
    removeBtn.innerHTML = '×';
    removeBtn.title = 'Remove pattern';
    removeBtn.onclick = () => removeHistoryPattern(index);

    item.appendChild(text);
    item.appendChild(removeBtn);
    listEl.appendChild(item);
  });
}

// Add new history pattern
async function addHistoryPattern() {
  const input = document.getElementById('new-history-pattern');
  const pattern = input.value.trim();

  if (!pattern) {
    return;
  }

  // Validate regex
  try {
    new RegExp(pattern);
  } catch (e) {
    alert('Invalid regex pattern: ' + e.message);
    return;
  }

  const result = await chrome.storage.sync.get(['historyExclusionPatterns']);
  const patterns = result.historyExclusionPatterns || [];

  // Check for duplicates
  if (patterns.includes(pattern)) {
    alert('This pattern already exists');
    return;
  }

  patterns.push(pattern);
  await chrome.storage.sync.set({ historyExclusionPatterns: patterns });

  input.value = '';
  renderHistoryPatterns(patterns);
  showSaveStatus('History pattern added');
}

// Remove history pattern
async function removeHistoryPattern(index) {
  const result = await chrome.storage.sync.get(['historyExclusionPatterns']);
  const patterns = result.historyExclusionPatterns || [];

  patterns.splice(index, 1);
  await chrome.storage.sync.set({ historyExclusionPatterns: patterns });

  renderHistoryPatterns(patterns);
  showSaveStatus('History pattern removed');
}

// Show save status
function showSaveStatus(message) {
  const statusEl = document.getElementById('save-status');
  statusEl.textContent = message;
  setTimeout(() => {
    statusEl.textContent = '';
  }, 2000);
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  loadPatterns();

  document.getElementById('add-pattern-btn').addEventListener('click', addPattern);

  document.getElementById('new-pattern').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      addPattern();
    }
  });

  document.getElementById('add-history-pattern-btn').addEventListener('click', addHistoryPattern);

  document.getElementById('new-history-pattern').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      addHistoryPattern();
    }
  });

  document.getElementById('save-btn')?.addEventListener('click', () => {
    showSaveStatus('Settings saved successfully!');
  });
});