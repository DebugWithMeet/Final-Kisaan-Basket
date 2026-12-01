import React from 'react';
import { Navigate } from 'react-router-dom';

function ProtectedRoute({ children, allowedRoles }) {
  const token = localStorage.getItem('token');
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const role = (user?.role || '').toUpperCase();

  // Not logged in -> send to login
  if (!token) {
    return <Navigate to="/login" replace />;
  }

  // Logged in, but wrong role -> send to their own home page
  if (allowedRoles && !allowedRoles.includes(role)) {
    if (role === 'ADMIN') return <Navigate to="/admin" replace />;
    if (role === 'FARMER') return <Navigate to="/farmer-dashboard" replace />;
    return <Navigate to="/marketplace" replace />;
  }

  return children;
}

export default ProtectedRoute;