import { Route, Routes } from 'react-router-dom';
import Home from './pages/Home.jsx';
import Solo from './pages/Solo.jsx';
import Room from './pages/Room.jsx';

export default function App() {
  return (
    <div className="app">
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/solo" element={<Solo />} />
        <Route path="/sala/:code" element={<Room />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </div>
  );
}
