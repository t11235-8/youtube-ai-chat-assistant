import { useState } from 'react';
import Auth from './components/Auth';
import Chat from './components/Chat';
import YouTubeChannelDownload from './components/YouTubeChannelDownload';
import './App.css';

function App() {
  const [user, setUser] = useState(() => {
    const stored = localStorage.getItem('chatapp_user');
    if (!stored) return null;
    try {
      const parsed = JSON.parse(stored);
      return typeof parsed === 'object' ? parsed : { username: parsed, firstName: null, lastName: null };
    } catch {
      return { username: stored, firstName: null, lastName: null };
    }
  });

  const [activeTab, setActiveTab] = useState('chat');

  const handleLogin = (userData) => {
    const u = typeof userData === 'string' ? { username: userData, firstName: null, lastName: null } : userData;
    localStorage.setItem('chatapp_user', JSON.stringify(u));
    setUser(u);
  };

  const handleLogout = () => {
    localStorage.removeItem('chatapp_user');
    setUser(null);
  };

  if (!user) {
    return <Auth onLogin={handleLogin} />;
  }

  return (
    <div className="app-tabs">
      <div className="app-tab-bar">
        <button
          className={`app-tab ${activeTab === 'chat' ? 'active' : ''}`}
          onClick={() => setActiveTab('chat')}
        >
          Chat
        </button>
        <button
          className={`app-tab ${activeTab === 'youtube' ? 'active' : ''}`}
          onClick={() => setActiveTab('youtube')}
        >
          YouTube Channel Download
        </button>
      </div>
      <div className="app-tab-content" style={{ flex: 1, minHeight: 0, display: activeTab ? 'block' : 'none' }}>
        {activeTab === 'chat' && <Chat user={user} onLogout={handleLogout} />}
        {activeTab === 'youtube' && <YouTubeChannelDownload user={user} />}
      </div>
    </div>
  );
}

export default App;
