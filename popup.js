let allBookmarks = [];
let filteredBookmarks = [];
let selectedIndex = 0;

// Fuzzy search function
function fuzzyMatch(query, text) {
  if (!query) return { matches: true, score: 0, indices: [] };
  
  query = query.toLowerCase();
  text = text.toLowerCase();
  
  let queryIndex = 0;
  let textIndex = 0;
  const indices = [];
  let score = 0;
  let consecutiveMatches = 0;
  
  while (queryIndex < query.length && textIndex < text.length) {
    if (query[queryIndex] === text[textIndex]) {
      indices.push(textIndex);
      consecutiveMatches++;
      score += consecutiveMatches * 10; // Bonus for consecutive matches
      queryIndex++;
    } else {
      consecutiveMatches = 0;
    }
    textIndex++;
  }
  
  const matches = queryIndex === query.length;
  if (matches) {
    // Bonus for matching at word boundaries
    const words = text.split(/\s+/);
    for (const word of words) {
      if (word.startsWith(query)) {
        score += 50;
      }
    }
    
    // Bonus for shorter matches
    score += (1000 - text.length);
  }
  
  return { matches, score, indices };
}

// Flatten bookmarks tree
function flattenBookmarks(nodes, result = []) {
  for (const node of nodes) {
    if (node.url) {
      result.push({
        id: node.id,
        title: node.title || 'Untitled',
        url: node.url
      });
    }
    if (node.children) {
      flattenBookmarks(node.children, result);
    }
  }
  return result;
}

// Highlight matching characters
function highlightMatches(text, indices) {
  if (!indices || indices.length === 0) return text;
  
  let result = '';
  let lastIndex = 0;
  
  for (const index of indices) {
    result += text.substring(lastIndex, index);
    result += `<span class="highlight">${text[index]}</span>`;
    lastIndex = index + 1;
  }
  result += text.substring(lastIndex);
  
  return result;
}

// Render results
function renderResults() {
  const resultsContainer = document.getElementById('results');
  
  if (filteredBookmarks.length === 0) {
    resultsContainer.innerHTML = '<div class="no-results">No bookmarks found</div>';
    return;
  }
  
  resultsContainer.innerHTML = filteredBookmarks.map((bookmark, index) => `
    <div class="result-item ${index === selectedIndex ? 'selected' : ''}" data-index="${index}">
      <div class="result-title">${bookmark.highlightedTitle}</div>
      <div class="result-url">${bookmark.highlightedUrl}</div>
    </div>
  `).join('');
  
  // Scroll selected item into view
  const selected = resultsContainer.querySelector('.selected');
  if (selected) {
    selected.scrollIntoView({ block: 'nearest' });
  }
}

// Search bookmarks
function searchBookmarks(query) {
  if (!query.trim()) {
    filteredBookmarks = allBookmarks.slice(0, 50).map(b => ({
      ...b,
      highlightedTitle: b.title,
      highlightedUrl: b.url
    }));
  } else {
    const results = allBookmarks.map(bookmark => {
      const titleMatch = fuzzyMatch(query, bookmark.title);
      const urlMatch = fuzzyMatch(query, bookmark.url);
      
      const matches = titleMatch.matches || urlMatch.matches;
      const score = Math.max(titleMatch.score, urlMatch.score);
      
      return {
        ...bookmark,
        matches,
        score,
        titleIndices: titleMatch.indices,
        urlIndices: urlMatch.indices
      };
    })
    .filter(b => b.matches)
    .sort((a, b) => b.score - a.score)
    .slice(0, 50)
    .map(b => ({
      ...b,
      highlightedTitle: highlightMatches(b.title, b.titleIndices),
      highlightedUrl: highlightMatches(b.url, b.urlIndices)
    }));
    
    filteredBookmarks = results;
  }
  
  selectedIndex = 0;
  renderResults();
}

// Open bookmark
function openBookmark(index) {
  if (index >= 0 && index < filteredBookmarks.length) {
    chrome.tabs.create({ url: filteredBookmarks[index].url });
    window.close();
  }
}

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
  const searchInput = document.getElementById('searchInput');
  const resultsContainer = document.getElementById('results');
  
  // Load all bookmarks
  const bookmarkTree = await chrome.bookmarks.getTree();
  allBookmarks = flattenBookmarks(bookmarkTree);
  
  // Initial render
  searchBookmarks('');
  
  // Focus search input
  searchInput.focus();
  
  // Search on input
  searchInput.addEventListener('input', (e) => {
    searchBookmarks(e.target.value);
  });
  
  // Keyboard navigation
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedIndex = Math.min(selectedIndex + 1, filteredBookmarks.length - 1);
      renderResults();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedIndex = Math.max(selectedIndex - 1, 0);
      renderResults();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      openBookmark(selectedIndex);
    } else if (e.key === 'Escape') {
      window.close();
    }
  });
  
  // Click to open
  resultsContainer.addEventListener('click', (e) => {
    const item = e.target.closest('.result-item');
    if (item) {
      const index = parseInt(item.dataset.index);
      openBookmark(index);
    }
  });
  
  // Hover to select
  resultsContainer.addEventListener('mouseover', (e) => {
    const item = e.target.closest('.result-item');
    if (item) {
      selectedIndex = parseInt(item.dataset.index);
      renderResults();
    }
  });
});