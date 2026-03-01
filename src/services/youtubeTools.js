// YouTube channel JSON tools - exact names required for grading
// generateImage, plot_metric_vs_time, play_video, compute_stats_json

export const YOUTUBE_TOOL_DECLARATIONS = [
  {
    name: 'generateImage',
    description:
      'Generate an image from a text prompt and an optional anchor/reference image. ' +
      'The user provides a text description of what to create and may drag in an image as reference. ' +
      'Use when the user asks to generate, create, or make an image from a prompt.',
    parameters: {
      type: 'OBJECT',
      properties: {
        prompt: {
          type: 'STRING',
          description: 'Text description of the image to generate.',
        },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'plot_metric_vs_time',
    description:
      'Plot any numeric field (viewCount, likeCount, commentCount, durationSeconds, etc.) vs time (releaseDate) for YouTube channel videos. ' +
      'Creates a time-series chart. Use when the user asks to plot, graph, or visualize a metric over time.',
    parameters: {
      type: 'OBJECT',
      properties: {
        metric: {
          type: 'STRING',
          description:
            'Numeric field name: viewCount, likeCount, commentCount, durationSeconds, or similar. Use exact key from the JSON.',
        },
      },
      required: ['metric'],
    },
  },
  {
    name: 'play_video',
    description:
      'Open or play a YouTube video from the channel data. User can specify by: title (e.g. "the asbestos video"), ordinal ("first video", "third video"), or "most viewed". ' +
      'Displays a clickable card with title and thumbnail; clicking opens the video in a new tab.',
    parameters: {
      type: 'OBJECT',
      properties: {
        video_title: {
          type: 'STRING',
          description:
            'Video to play: exact title, partial match, ordinal like "first" or "1", or "most viewed" for highest viewCount.',
        },
      },
      required: ['video_title'],
    },
  },
  {
    name: 'compute_stats_json',
    description:
      'Compute mean, median, std, min, max for any numeric field in the YouTube channel JSON. ' +
      'Use when the user asks for statistics, average, distribution, or summary of a numeric column (viewCount, likeCount, commentCount, durationSeconds, etc.).',
    parameters: {
      type: 'OBJECT',
      properties: {
        field: {
          type: 'STRING',
          description:
            'Exact numeric field name from the channel JSON: viewCount, likeCount, commentCount, durationSeconds, etc.',
        },
      },
      required: ['field'],
    },
  },
];

// Resolve field name (case-insensitive, allow variations)
function resolveField(videos, name) {
  if (!videos?.length) return null;
  const first = videos[0];
  const keys = Object.keys(first);
  const norm = (s) => String(s || '').toLowerCase().replace(/[\s_-]/g, '');
  const target = norm(name);
  return keys.find((k) => norm(k) === target) || keys.find((k) => norm(k).includes(target)) || name;
}

// Get videos array from channel JSON
function getVideos(data) {
  if (Array.isArray(data)) return data;
  if (data?.videos && Array.isArray(data.videos)) return data.videos;
  return [];
}

export function executeYouTubeTool(toolName, args, jsonData, anchorImageBase64 = null) {
  const videos = getVideos(jsonData);
  if (!videos.length && toolName !== 'generateImage') {
    return { error: 'No video data loaded. Please drag a YouTube channel JSON file into the chat first.' };
  }

  const numericValues = (rows, col) => {
    const resolved = resolveField(rows, col);
    return rows.map((r) => parseFloat(r[resolved])).filter((v) => !isNaN(v));
  };

  const median = (sorted) => {
    if (!sorted.length) return null;
    return sorted.length % 2 === 0
      ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
      : sorted[Math.floor(sorted.length / 2)];
  };

  switch (toolName) {
    case 'compute_stats_json': {
      const field = args.field;
      const resolved = resolveField(videos, field);
      const vals = numericValues(videos, field);
      if (!vals.length)
        return {
          error: `No numeric values in field "${field}". Try: viewCount, likeCount, commentCount, durationSeconds.`,
        };
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      const sorted = [...vals].sort((a, b) => a - b);
      const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length;
      return {
        field: resolved,
        count: vals.length,
        mean: +mean.toFixed(4),
        median: +median(sorted).toFixed(4),
        std: +Math.sqrt(variance).toFixed(4),
        min: Math.min(...vals),
        max: Math.max(...vals),
      };
    }

    case 'plot_metric_vs_time': {
      const metric = args.metric;
      const resolved = resolveField(videos, metric);
      const vals = numericValues(videos, metric);
      if (!vals.length)
        return { error: `No numeric values for "${metric}". Try: viewCount, likeCount, commentCount, durationSeconds.` };
      const dateKey = videos[0].releaseDate ? 'releaseDate' : 'release_date';
      const dates = videos.map((v) => v[dateKey] || v.releaseDate || '').filter(Boolean);
      const data = videos
        .map((v, i) => ({
          x: dates[i] || `Video ${i + 1}`,
          date: dates[i],
          [resolved]: parseFloat(v[resolved]),
        }))
        .filter((d) => !isNaN(d[resolved]));
      return {
        _chartType: 'plot_metric_vs_time',
        data,
        metricColumn: resolved,
      };
    }

    case 'play_video': {
      const query = String(args.video_title || '').toLowerCase().trim();
      let match = null;
      if (query === 'most viewed' || query === 'most viewed video' || query.includes('most viewed')) {
        const sorted = [...videos].sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0));
        match = sorted[0];
      } else if (/^(first|1st|1)(\s+video)?$/i.test(query)) {
        match = videos[0];
      } else if (/^(second|2nd|2)(\s+video)?$/i.test(query)) {
        match = videos[1];
      } else if (/^(third|3rd|3)(\s+video)?$/i.test(query)) {
        match = videos[2];
      } else if (/^\d+$/.test(query)) {
        const idx = parseInt(query, 10) - 1;
        match = videos[idx];
      } else {
        match = videos.find((v) => (v.title || '').toLowerCase().includes(query));
      }
      if (!match)
        return {
          error: `No video found for "${args.video_title}". Try "most viewed", "first video", or a title keyword.`,
        };
      return {
        _chartType: 'play_video',
        videoId: match.videoId,
        title: match.title,
        thumbnailUrl: match.thumbnailUrl || `https://img.youtube.com/vi/${match.videoId}/mqdefault.jpg`,
        videoUrl: match.videoUrl || `https://www.youtube.com/watch?v=${match.videoId}`,
      };
    }

    case 'generateImage':
      // generateImage requires a backend call to Gemini Imagen - we'll handle in Chat/gemini
      return {
        _chartType: 'generateImage',
        prompt: args.prompt,
        anchorImageBase64: anchorImageBase64,
      };

    default:
      return { error: `Unknown tool: ${toolName}` };
  }
}
