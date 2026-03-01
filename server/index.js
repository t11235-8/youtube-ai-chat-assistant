require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const { MongoClient, ObjectId } = require('mongodb');
const bcrypt = require('bcryptjs');
const cors = require('cors');
const { google } = require('googleapis');
const { YoutubeTranscript } = require('youtube-transcript');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const URI = process.env.REACT_APP_MONGODB_URI || process.env.MONGODB_URI || process.env.REACT_APP_MONGO_URI;
const DB = 'chatapp';

let db;

async function connect() {
  const client = await MongoClient.connect(URI);
  db = client.db(DB);
  console.log('MongoDB connected');
}

app.get('/', (req, res) => {
  res.send(`
    <html>
      <body style="font-family:sans-serif;padding:2rem;background:#00356b;color:white;min-height:100vh;display:flex;align-items:center;justify-content:center;margin:0">
        <div style="text-align:center">
          <h1>Chat API Server</h1>
          <p>Backend is running. Use the React app at <a href="http://localhost:3000" style="color:#ffd700">localhost:3000</a></p>
          <p><a href="/api/status" style="color:#ffd700">Check DB status</a></p>
        </div>
      </body>
    </html>
  `);
});

app.get('/api/status', async (req, res) => {
  try {
    const usersCount = await db.collection('users').countDocuments();
    const sessionsCount = await db.collection('sessions').countDocuments();
    res.json({ usersCount, sessionsCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Users ────────────────────────────────────────────────────────────────────

app.post('/api/users', async (req, res) => {
  try {
    const { username, password, email, firstName, lastName } = req.body;
    if (!username || !password)
      return res.status(400).json({ error: 'Username and password required' });
    const name = String(username).trim().toLowerCase();
    const existing = await db.collection('users').findOne({ username: name });
    if (existing) return res.status(400).json({ error: 'Username already exists' });
    const hashed = await bcrypt.hash(password, 10);
    await db.collection('users').insertOne({
      username: name,
      password: hashed,
      email: email ? String(email).trim().toLowerCase() : null,
      firstName: firstName ? String(firstName).trim() : null,
      lastName: lastName ? String(lastName).trim() : null,
      createdAt: new Date().toISOString(),
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/users/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password)
      return res.status(400).json({ error: 'Username and password required' });
    const name = username.trim().toLowerCase();
    const user = await db.collection('users').findOne({ username: name });
    if (!user) return res.status(401).json({ error: 'User not found' });
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.status(401).json({ error: 'Invalid password' });
    res.json({
      ok: true,
      username: name,
      firstName: user.firstName || null,
      lastName: user.lastName || null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Sessions ─────────────────────────────────────────────────────────────────

app.get('/api/sessions', async (req, res) => {
  try {
    const { username } = req.query;
    if (!username) return res.status(400).json({ error: 'username required' });
    const sessions = await db
      .collection('sessions')
      .find({ username })
      .sort({ createdAt: -1 })
      .toArray();
    res.json(
      sessions.map((s) => ({
        id: s._id.toString(),
        agent: s.agent || null,
        title: s.title || null,
        createdAt: s.createdAt,
        messageCount: (s.messages || []).length,
      }))
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/sessions', async (req, res) => {
  try {
    const { username, agent } = req.body;
    if (!username) return res.status(400).json({ error: 'username required' });
    const { title } = req.body;
    const result = await db.collection('sessions').insertOne({
      username,
      agent: agent || null,
      title: title || null,
      createdAt: new Date().toISOString(),
      messages: [],
    });
    res.json({ id: result.insertedId.toString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/sessions/:id', async (req, res) => {
  try {
    await db.collection('sessions').deleteOne({ _id: new ObjectId(req.params.id) });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/sessions/:id/title', async (req, res) => {
  try {
    const { title } = req.body;
    await db.collection('sessions').updateOne(
      { _id: new ObjectId(req.params.id) },
      { $set: { title } }
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Messages ─────────────────────────────────────────────────────────────────

app.post('/api/messages', async (req, res) => {
  try {
    const { session_id, role, content, imageData, charts, toolCalls } = req.body;
    if (!session_id || !role || content === undefined)
      return res.status(400).json({ error: 'session_id, role, content required' });
    const msg = {
      role,
      content,
      timestamp: new Date().toISOString(),
      ...(imageData && {
        imageData: Array.isArray(imageData) ? imageData : [imageData],
      }),
      ...(charts?.length && { charts }),
      ...(toolCalls?.length && { toolCalls }),
    };
    await db.collection('sessions').updateOne(
      { _id: new ObjectId(session_id) },
      { $push: { messages: msg } }
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/messages', async (req, res) => {
  try {
    const { session_id } = req.query;
    if (!session_id) return res.status(400).json({ error: 'session_id required' });
    const doc = await db
      .collection('sessions')
      .findOne({ _id: new ObjectId(session_id) });
    const raw = doc?.messages || [];
    const msgs = raw.map((m, i) => {
      const arr = m.imageData
        ? Array.isArray(m.imageData)
          ? m.imageData
          : [m.imageData]
        : [];
      return {
        id: `${doc._id}-${i}`,
        role: m.role,
        content: m.content,
        timestamp: m.timestamp,
        images: arr.length
          ? arr.map((img) => ({ data: img.data, mimeType: img.mimeType }))
          : undefined,
        charts: m.charts?.length ? m.charts : undefined,
        toolCalls: m.toolCalls?.length ? m.toolCalls : undefined,
      };
    });
    res.json(msgs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── YouTube Channel Download ─────────────────────────────────────────────────

function extractChannelIdOrHandle(url) {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  const handleMatch = trimmed.match(/youtube\.com\/@([\w.-]+)/i) || trimmed.match(/youtube\.com\/c\/([\w.-]+)/i);
  if (handleMatch) return { type: 'handle', value: handleMatch[1] };
  const channelMatch = trimmed.match(/youtube\.com\/channel\/([\w-]+)/i);
  if (channelMatch) return { type: 'channel', value: channelMatch[1] };
  const handleOnly = trimmed.replace(/^@/, '');
  if (/^[\w.-]+$/.test(handleOnly) && handleOnly.length > 1) return { type: 'handle', value: handleOnly };
  return null;
}

app.post('/api/youtube/channel', async (req, res) => {
  try {
    const { channelUrl, maxVideos = 10 } = req.body;
    const apiKey = process.env.YOUTUBE_API_KEY;
    if (!apiKey) return res.status(500).json({ error: 'YOUTUBE_API_KEY not configured' });
    const parsed = extractChannelIdOrHandle(channelUrl);
    if (!parsed) return res.status(400).json({ error: 'Invalid YouTube channel URL' });

    const max = Math.min(Math.max(1, parseInt(maxVideos, 10) || 10), 100);
    const youtube = google.youtube({ version: 'v3', auth: apiKey });

    let channelId;
    if (parsed.type === 'handle') {
      const chRes = await youtube.channels.list({
        part: 'id,snippet,contentDetails',
        forHandle: parsed.value.startsWith('@') ? parsed.value : `@${parsed.value}`,
      });
      const ch = chRes.data.items?.[0];
      if (!ch) return res.status(404).json({ error: 'Channel not found' });
      channelId = ch.id;
    } else {
      channelId = parsed.value;
    }

    const chRes = await youtube.channels.list({
      part: 'snippet,contentDetails',
      id: channelId,
    });
    const channel = chRes.data.items?.[0];
    if (!channel) return res.status(404).json({ error: 'Channel not found' });
    const uploadsPlaylistId = channel.contentDetails?.relatedPlaylists?.uploads;
    if (!uploadsPlaylistId) return res.status(400).json({ error: 'No uploads playlist' });

    const videoIds = [];
    let nextPageToken;
    do {
      const plRes = await youtube.playlistItems.list({
        part: 'contentDetails',
        playlistId: uploadsPlaylistId,
        maxResults: Math.min(50, max - videoIds.length),
        pageToken: nextPageToken || undefined,
      });
      const items = plRes.data.items || [];
      items.forEach((i) => {
        const vid = i.contentDetails?.videoId;
        if (vid && videoIds.length < max) videoIds.push(vid);
      });
      nextPageToken = plRes.data.nextPageToken;
      if (items.length === 0 || videoIds.length >= max) break;
    } while (nextPageToken && videoIds.length < max);

    const videos = [];
    const total = videoIds.length;
    const sendProgress = (current) => {
      res.write(JSON.stringify({ type: 'progress', progress: current / total, current, total }) + '\n');
    };

    res.setHeader('Content-Type', 'application/x-ndjson');
    res.setHeader('Cache-Control', 'no-cache');
    res.flushHeaders && res.flushHeaders();

    for (let i = 0; i < videoIds.length; i++) {
      const vid = videoIds[i];
      const vRes = await youtube.videos.list({
        part: 'snippet,contentDetails,statistics',
        id: vid,
      });
      const v = vRes.data.items?.[0];
      if (!v) {
        sendProgress(i + 1);
        continue;
      }

      let transcript = null;
      try {
        const t = await YoutubeTranscript.fetchTranscript(vid);
        transcript = Array.isArray(t) ? t.map((x) => x.text).join(' ') : String(t || '');
      } catch {
        // No transcript available
      }

      const durationRaw = v.contentDetails?.duration || '';
      const parseDuration = (d) => {
        const match = d.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
        if (!match) return 0;
        const h = parseInt(match[1] || 0, 10);
        const m = parseInt(match[2] || 0, 10);
        const s = parseInt(match[3] || 0, 10);
        return h * 3600 + m * 60 + s;
      };

      videos.push({
        videoId: vid,
        title: v.snippet?.title || '',
        description: (v.snippet?.description || '').slice(0, 5000),
        duration: durationRaw,
        durationSeconds: parseDuration(durationRaw),
        releaseDate: v.snippet?.publishedAt || null,
        viewCount: parseInt(v.statistics?.viewCount || 0, 10),
        likeCount: parseInt(v.statistics?.likeCount || 0, 10),
        commentCount: parseInt(v.statistics?.commentCount || 0, 10),
        thumbnailUrl: v.snippet?.thumbnails?.medium?.url || v.snippet?.thumbnails?.default?.url || '',
        videoUrl: `https://www.youtube.com/watch?v=${vid}`,
        transcript: transcript,
      });

      sendProgress(i + 1);
    }

    const payload = {
      type: 'done',
      data: {
        channelId,
        channelTitle: channel.snippet?.title || '',
        channelUrl: `https://www.youtube.com/channel/${channelId}`,
        downloadDate: new Date().toISOString(),
        videoCount: videos.length,
        videos,
      },
    };
    res.write(JSON.stringify(payload) + '\n');
    res.end();
  } catch (err) {
    console.error('[YouTube channel]', err);
    if (!res.headersSent) {
      res.status(500).json({ error: err.message || 'Failed to download channel data' });
    }
  }
});

// ── Image Generation (Gemini Imagen) ────────────────────────────────────────

app.post('/api/generate-image', async (req, res) => {
  try {
    const { prompt, anchorImageBase64 } = req.body;
    const apiKey = process.env.REACT_APP_GEMINI_API_KEY;
    if (!apiKey) return res.status(500).json({ error: 'GEMINI_API_KEY not configured' });
    if (!prompt) return res.status(400).json({ error: 'prompt required' });

    const parts = [{ text: `Generate an image: ${prompt}` }];
    if (anchorImageBase64) {
      parts.unshift({
        inlineData: {
          mimeType: 'image/png',
          data: anchorImageBase64.replace(/^data:image\/\w+;base64,/, ''),
        },
      });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            responseModalities: ['TEXT', 'IMAGE'],
            responseMimeType: 'image/png',
          },
        }),
      }
    );

    const data = await response.json();
    const imagePart = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
    if (!imagePart) {
      const errText = data.error?.message || data.candidates?.[0]?.finishReason || 'Image generation failed';
      return res.status(500).json({ error: errText });
    }
    res.json({ imageBase64: imagePart.inlineData.data, mimeType: imagePart.inlineData.mimeType || 'image/png' });
  } catch (err) {
    console.error('[generate-image]', err);
    res.status(500).json({ error: err.message || 'Image generation failed' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────

const PORT = process.env.PORT || 3001;

connect()
  .then(() => {
    app.listen(PORT, () => console.log(`Server on http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  });
