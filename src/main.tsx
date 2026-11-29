import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register the PWA service worker so Android/desktop installation and offline
// caching of the Saint Meinrad font activate automatically.
registerSW({
  immediate: true,
});

createRoot(document.getElementById('root')!).render(<App />);
