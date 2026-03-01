export default function PlayVideoCard({ title, thumbnailUrl, videoUrl }) {
  const handleClick = () => {
    if (videoUrl) window.open(videoUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="play-video-card" onClick={handleClick} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && handleClick()}>
      <div className="play-video-thumb">
        <img src={thumbnailUrl || ''} alt="" />
        <span className="play-video-icon">▶</span>
      </div>
      <span className="play-video-title">{title || 'Video'}</span>
    </div>
  );
}
