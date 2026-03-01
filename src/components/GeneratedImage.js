import { useState } from 'react';

export default function GeneratedImage({ imageBase64, mimeType = 'image/png' }) {
  const [expanded, setExpanded] = useState(false);
  const src = imageBase64 ? `data:${mimeType};base64,${imageBase64}` : null;

  if (!src) return null;

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = src;
    a.download = `generated-image-${Date.now()}.png`;
    a.click();
  };

  return (
    <div className={`generated-image-wrap ${expanded ? 'expanded' : ''}`}>
      <img
        src={src}
        alt="Generated"
        className="generated-image"
        onClick={() => setExpanded(!expanded)}
      />
      <div className="generated-image-actions">
        <button type="button" onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Shrink' : 'Enlarge'}
        </button>
        <button type="button" onClick={handleDownload}>
          Download
        </button>
      </div>
    </div>
  );
}
