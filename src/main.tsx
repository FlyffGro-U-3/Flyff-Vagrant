import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { GameColorGrade } from './components/GameColorGrade';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <GameColorGrade/>
    <App />
  </React.StrictMode>,
);
