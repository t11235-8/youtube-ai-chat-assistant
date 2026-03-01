#!/usr/bin/env node
/**
 * Pre-download 10 videos from Veritasium channel and save to public/veritasium_10videos.json
 * Run: node scripts/download-veritasium.js
 * Requires: YOUTUBE_API_KEY in .env
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const { google } = require('googleapis');
const { YoutubeTranscript } = require('youtube-transcript');

// Allow override via command line: YOUTUBE_API_KEY=xxx node scripts/download-veritasium.js
const apiKey = process.env.YOUTUBE_API_KEY;
const envPath = require('path').join(__dirname, '..', '.env');
if (!apiKey) {
  console.error('YOUTUBE_API_KEY not set. Check that .env exists at:', envPath);
  process.exit(1);
}
if (apiKey === 'your_youtube_api_key' || apiKey.includes('your_')) {
  console.error('YOUTUBE_API_KEY is still the placeholder. Edit .env and replace with your real key.');
  process.exit(1);
}
console.log('Using API key starting with', apiKey.slice(0, 10) + '...');

const youtube = google.youtube({ version: 'v3', auth: apiKey });

async function run() {
  const chRes = await youtube.channels.list({
    part: 'snippet,contentDetails',
    forHandle: '@veritasium',
  });
  const channel = chRes.data.items?.[0];
  if (!channel) {
    console.error('Channel @veritasium not found');
    process.exit(1);
  }

  const uploadsPlaylistId = channel.contentDetails?.relatedPlaylists?.uploads;
  if (!uploadsPlaylistId) {
    console.error('No uploads playlist');
    process.exit(1);
  }

  const plRes = await youtube.playlistItems.list({
    part: 'contentDetails',
    playlistId: uploadsPlaylistId,
    maxResults: 10,
  });
  const videoIds = (plRes.data.items || []).map((i) => i.contentDetails?.videoId).filter(Boolean);

  const videos = [];
  for (let i = 0; i < videoIds.length; i++) {
    const vid = videoIds[i];
    const vRes = await youtube.videos.list({
      part: 'snippet,contentDetails,statistics',
      id: vid,
    });
    const v = vRes.data.items?.[0];
    if (!v) continue;

    let transcript = null;
    try {
      const t = await YoutubeTranscript.fetchTranscript(vid);
      transcript = Array.isArray(t) ? t.map((x) => x.text).join(' ') : String(t || '');
    } catch {
      // no transcript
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
    console.log(`  ${i + 1}/${videoIds.length}: ${v.snippet?.title?.slice(0, 50)}...`);
  }

  const payload = {
    channelId: channel.id,
    channelTitle: channel.snippet?.title || '',
    channelUrl: `https://www.youtube.com/channel/${channel.id}`,
    downloadDate: new Date().toISOString(),
    videoCount: videos.length,
    videos,
  };

  const outPath = path.join(__dirname, '..', 'public', 'veritasium_10videos.json');
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');
  console.log(`\nSaved to ${outPath}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
