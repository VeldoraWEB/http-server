const express = require('express');
const http = require('http');
const https = require('https');
const app = express();
const PORT = process.env.PORT || 3000;

// Хранилище, примеров немного, но можно расширять
const keywordUrls = {
  example: ['https://www.example.com'],
  habr: ['https://habr.com/ru/rss/all/all/?fl=ru'],
  orwell: ['https://opentextnn.ru/old/man/index.html@id=5134'],
  youtube: ['https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=dQw4w9WgXcQ&format=json']
};

app.use(express.json());
app.use(express.static('public'));
app.post('/api/keywords', (req, res) => {
  const { keyword } = req.body;
  if (!keyword) {
    return res.status(400).json({ error:'Ключевое слово не указано' });
  }
  const urls = keywordUrls[keyword.toLowerCase()];
  if (!urls) {
    return res.status(404).json({ error:'Ключевое слово не найдено' });
  }
  res.json({ urls });
});

app.get('/api/download', (req, res) => {
  const targetUrl = req.query.url;
  if (!targetUrl) {
    return res.status(400).send("Отсутствует параметр url");
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(targetUrl);
  } catch (err) {
    return res.status(400).send('Некоректный URL');
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    return res.status(400).send("Поддерживаются только HTTP и HTTPS");
  }

  const client = parsedUrl.protocol === 'https:' ? https : http;
  const request = client.get(targetUrl, (remoteRes) => {
    if (remoteRes.statusCode >= 300 && remoteRes.statusCode < 400 && remoteRes.headers.location) {
      return res.status(502).send("Не поддерживается");
    }
    if (remoteRes.statusCode !== 200) {
      return res.status(remoteRes.statusCode).send(`Сервер ответил ${remoteRes.statusCode}`);
    }

    const contentLength = remoteRes.headers['content-length'];
    const contentType = remoteRes.headers['content-type'];

    if (contentLength) res.setHeader('Content-Length', contentLength) ;
    if (contentType) res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'no-cache');

    remoteRes.pipe(res);
    res.on('close', () => {
      request.destroy();
    });
  });

  request.on('error', (err) => {
    console.error('Ошибка загрузки:', err);
    if (!res.headersSent) {
      res.status(500).send(`Не удалось загрузить: ${err.message}`);
    }
  });

  request.setTimeout(30000, () => {
    request.abort();
    if (!res.headersSent) {
      res.status(504).send("Таймаут запроса");
    }
  });
});

//запуск 
app.listen(PORT, () => {
  console.log(`Сервер запущен на http://localhost:${PORT}`);
});