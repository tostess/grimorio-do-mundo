import React from 'react';
import ReactDOM from 'react-dom/client';
import { WorldProvider } from './store/worldContext';
import { SessionProvider } from './store/sessionContext';
import { App } from './App';
import { PlayerApp } from './components/Session/PlayerApp/PlayerApp';
import { isPlayerMode } from './session/playerDevice';
import './styles/globals.css';

// Futuro: a escolha mestre/jogador entra aqui, no lugar de decidir só pelo aparelho.
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isPlayerMode() ? (
      <SessionProvider>
        <PlayerApp />
      </SessionProvider>
    ) : (
      <SessionProvider>
        <WorldProvider>
          <App />
        </WorldProvider>
      </SessionProvider>
    )}
  </React.StrictMode>
);
