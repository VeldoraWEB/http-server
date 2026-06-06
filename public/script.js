const keywordInput = document.getElementById('keywordInput');
const searchBtn = document.getElementById('searchBtn');
const urlsContainer = document.getElementById('urlsContainer');
const downloadBtn = document.getElementById('downloadBtn');
const progressContainer = document.getElementById('progressContainer');
const progressBar = document.getElementById('progressBar');
const progressText = document.getElementById('progressText');
const savedListDiv = document.getElementById('savedList');
const savedContentDisplay = document.getElementById('savedContentDisplay');

let selectedUrl = null;

function showMessage(msg, type = 'error') {
  const div = document.createElement('div');
  div.className = type;
  div.innerText = msg;
  document.body.appendChild(div);
  setTimeout(() => div.remove(), 5000);
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function escapeHtml(str) {
  return str.replace(/[&<>]/g, function(m) {
    if (m === '&') return '&amp;';
    if (m === '<') return '&lt;';
    if (m === '>') return '&gt;';
    return m;
  });
}

function getSavedContent() {
  const data = localStorage.getItem('downloadedContent');
  return data ? JSON.parse(data) : [];
}

function saveContent(url, content) {
  let saved = getSavedContent();
  const id = Date.now() + '_' + url.replace(/[^a-z0-9]/gi, '_');
  const entry = {
    id,
    url,
    content,
    timestamp: new Date().toISOString(),
    size: content.length
  };
  saved.push(entry);

  if (saved.length > 20) saved = saved.slice(-20);
  localStorage.setItem('downloadedContent', JSON.stringify(saved));
  renderSavedList();
  showMessage(`Сохранено: ${url}`, 'info');
}

function deleteSavedContent(id) {
  let saved = getSavedContent();
  saved = saved.filter(entry => entry.id !== id);
  localStorage.setItem('downloadedContent', JSON.stringify(saved)) ;
  renderSavedList();
  if (savedContentDisplay.innerHTML.includes(id)) {
    savedContentDisplay.innerHTML = '<p>🗑️ Запись удалена.</p>';
  }
}

function renderSavedList() {
  const saved = getSavedContent();
  savedListDiv.innerHTML = '';
  if (saved.length === 0) {
    savedListDiv.innerText = 'Нет сохранённого контента.';
    return;
  }
  saved.forEach(entry => {
    const item = document.createElement('div');
    item.className = 'saved-item';
    item.innerText = `${entry.url} (${formatBytes(entry.size)}, ${entry.timestamp.slice(0,16)})`;
    item.addEventListener('click', () => displaySavedContent(entry));
    savedListDiv.appendChild(item);
  });
}

function displaySavedContent(entry) {
  savedContentDisplay.innerHTML = `
    <h3>📄 ${entry.url}</h3>
    <pre>${escapeHtml(entry.content)}</pre>
    <button id="deleteSavedBtn">🗑️ Удалить</button>
  `;
  document.getElementById('deleteSavedBtn').addEventListener('click', () => deleteSavedContent(entry.id));
}

searchBtn.addEventListener('click', async () => {
  const keyword = keywordInput.value.trim();
  if (!keyword) {
    showMessage('Введите ключевое слово');
    return;
  }
  try {
    const res = await fetch('/api/keywords', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keyword })
    });
    if (!res.ok) {
      if (res.status === 404) throw new Error("Ключевое слово не найдено");
      throw new Error(`Ошибка сервера: ${res.status}`);
    }
    const { urls } = await res.json();
    displayUrls(urls);
    downloadBtn.disabled = true;
    selectedUrl = null;
  } catch (err) {
    showMessage(err.message);
  }
});

function displayUrls(urls) {
  urlsContainer.innerHTML = '';
  if (!urls.length) {
    urlsContainer.innerText = 'Нет URL для этого ключевого слова.';
    return;
  }
  const group = document.createElement('div');
  urls.forEach(url => {
    const label = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'urlChoice';
    radio.value = url;
    radio.addEventListener('change', () => {
      selectedUrl = url;
      downloadBtn.disabled = false;
    });
    label.appendChild(radio);
    label.appendChild(document.createTextNode(url));
    group.appendChild(label);
  });
  urlsContainer.appendChild(group);
}

downloadBtn.addEventListener('click', () => {
  if (!selectedUrl) {
    showMessage('Сначала выберите URL из списка');
    return;
  }
  startDownload(selectedUrl);
});

function startDownload(url) {
  progressContainer.style.display = 'block';
  progressBar.value = 0;
  progressText.innerText = '0%';

  const xhr = new XMLHttpRequest();
  xhr.open('GET', `/api/download?url=${encodeURIComponent(url)}`, true);
  xhr.responseType = 'text'; 

  xhr.onprogress = (e) => {
    if (e.lengthComputable) {
      const percent = (e.loaded / e.total) * 100;
      progressBar.value = percent;
      progressText.innerText = `${percent.toFixed(1)}% (${formatBytes(e.loaded)} / ${formatBytes(e.total)})`;
    } else {
      progressText.innerText = `Загружено: ${formatBytes(e.loaded)} (размер неизвестен)`;
    }
  };

  xhr.onload = () => {
    progressContainer.style.display = 'none';
    if (xhr.status === 200) {
      saveContent(url, xhr.responseText);
    } else {
      showMessage(`Ошибка загрузки: ${xhr.status} ${xhr.statusText}`);
    }
  };

  xhr.onerror = () => {
    progressContainer.style.display = 'none';
    showMessage('Ошибка при скачивании');
  };

  xhr.ontimeout = () => {
    progressContainer.style.display = 'none';
    showMessage('Таймаут загрузки');
  };

  xhr.timeout = 60000; 
  xhr.send();
}

renderSavedList();

window.addEventListener('storage', (e) => {
  if (e.key === 'downloadedContent') renderSavedList();
});