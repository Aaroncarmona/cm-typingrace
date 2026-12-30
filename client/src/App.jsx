import { useEffect } from 'react';
import { Route, Routes } from 'react-router-dom';
import ChatDock from './components/Chat.jsx';
import { startChat } from './chat/store.js';
import Home from './pages/Home.jsx';
import Solo from './pages/Solo.jsx';
import Room from './pages/Room.jsx';

export default function App() {
  // El chat general está disponible en todas las pantallas.
  useEffect(() => {
    startChat();
  }, []);

  return (
    <div className="app">
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/solo" element={<Solo />} />
        <Route path="/sala/:code" element={<Room />} />
        <Route path="*" element={<Home />} />
      </Routes>
      <ChatDock />
    </div>
  );
}
