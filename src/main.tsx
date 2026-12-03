import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { GameColorGrade } from './components/GameColorGrade';
import './index.css';

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register(new URL('./sw.js',document.baseURI), { updateViaCache:'none' })
    .catch(console.warn);
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <GameColorGrade/>
    <App />
  </React.StrictMode>,
);
