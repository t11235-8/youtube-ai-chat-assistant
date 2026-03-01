import { useState } from 'react';
import './YouTubeChannelDownload.css';

const API = process.env.REACT_APP_API_URL || '';

export default function YouTubeChannelDownload({ user }) {
  const [channelUrl, setChannelUrl] = useState('https://www.youtube.com/@veritasium');
  const [maxVideos, setMaxVideos] = useState(10);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const handleDownload = async () => {
    setError('');
    setResult(null);
    setLoading(true);
    setProgress(0);

    try {
      const res = await fetch(`${API}/api/youtube/channel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channelUrl: channelUrl.trim(), maxVideos }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || res.statusText || 'Download failed');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const msg = JSON.parse(line);
            if (msg.type === 'progress') {
              setProgress(msg.progress);
            } else if (msg.type === 'done') {
              setResult(msg.data);
              setProgress(1);
            }
          } catch {
            // skip invalid lines
          }
        }
      }
      if (buffer.trim()) {
        try {
          const msg = JSON.parse(buffer);
          if (msg.type === 'done') {
            setResult(msg.data);
            setProgress(1);
          }
        } catch {
          // ignore
        }
      }
    } catch (err) {
      setError(err.message || 'Download failed');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadJson = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `youtube-channel-${result.channelTitle?.replace(/[^a-z0-9]/gi, '_') || 'data'}-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="youtube-download">
      <div className="youtube-download-card">
        <h2 className="youtube-download-title">YouTube Channel Download</h2>
        <p className="youtube-download-desc">
          Enter a YouTube channel URL to download video metadata including title, description, transcript (if available),
          duration, views, likes, comments, and video URL.
        </p>

        <div className="youtube-download-form">
          <input
            type="url"
            placeholder="https://www.youtube.com/@channel"
            value={channelUrl}
            onChange={(e) => setChannelUrl(e.target.value)}
            disabled={loading}
            className="youtube-download-input"
          />
          <div className="youtube-download-row">
            <label>
              Max videos:
              <input
                type="number"
                min={1}
                max={100}
                value={maxVideos}
                onChange={(e) => setMaxVideos(Math.min(100, Math.max(1, parseInt(e.target.value, 10) || 10)))}
                disabled={loading}
                className="youtube-download-number"
              />
            </label>
            <button
              type="button"
              onClick={handleDownload}
              disabled={loading}
              className="youtube-download-btn"
            >
              {loading ? 'Downloading…' : 'Download Channel Data'}
            </button>
          </div>
        </div>

        {loading && (
          <div className="youtube-progress-wrap">
            <div className="youtube-progress-bar">
              <div className="youtube-progress-fill" style={{ width: `${progress * 100}%` }} />
            </div>
            <span className="youtube-progress-text">{Math.round(progress * 100)}%</span>
          </div>
        )}

        {error && <p className="youtube-download-error">{error}</p>}

        {result && (
          <div className="youtube-result">
            <p className="youtube-result-summary">
              Downloaded {result.videoCount} videos from {result.channelTitle}.
            </p>
            <button type="button" onClick={handleDownloadJson} className="youtube-download-json-btn">
              Download JSON File
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
