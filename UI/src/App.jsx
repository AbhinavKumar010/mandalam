import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Home from './pages/Home';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';
import Explore from './pages/Explore';
import DirectChat from './pages/DirectChat';
import Profile from './pages/Profile';
import Notifications from './pages/Notifications';
import Settings from './pages/Settings';
import Reels from './pages/Reels';
import Terms from './pages/Terms';
import Admin from './pages/Admin';
import UserProfile from './pages/UserProfile';
import PromoteProduct from './pages/PromoteProduct';
import InstallAppButton from './components/InstallAppButton';

const ProtectedRoute = ({ children }) => {
  const token = localStorage.getItem('token');
  return token ? children : <Navigate to="/login" replace />;
};

const PublicRoute = ({ children }) => {
  const token = localStorage.getItem('token');
  return token ? <Navigate to="/" replace /> : children;
};

const HomeRoute = () => (
  localStorage.getItem('token') ? <Home /> : <Landing />
);

export default function App() {
  return (
    <Router>
      <InstallAppButton />
      <Routes>
        <Route path="/" element={<HomeRoute />} />
        <Route path="/explore" element={<ProtectedRoute><Explore /></ProtectedRoute>} />
        <Route path="/pills" element={<ProtectedRoute><Reels /></ProtectedRoute>} />
        <Route path="/reels" element={<Navigate to="/pills" replace />} />
        <Route path="/messages" element={<ProtectedRoute><DirectChat /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute><Admin /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
        <Route path="/users/:userId" element={<ProtectedRoute><UserProfile /></ProtectedRoute>} />
        <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
        <Route path="/promote" element={<ProtectedRoute><PromoteProduct /></ProtectedRoute>} />

        <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
        <Route path="/register" element={<PublicRoute><Register /></PublicRoute>} />
        <Route path="/terms" element={<Terms />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}