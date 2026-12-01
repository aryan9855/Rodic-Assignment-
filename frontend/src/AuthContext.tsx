import React, { createContext, useContext, useState, useEffect } from 'react';
import api from './api';

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: 'CONTRACTOR' | 'OFFICER_L1' | 'OFFICER_L2' | 'OFFICER_L3' | 'ADMIN';
  company_id: number | null;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  clockState: { current_time: string; test_clock_enabled: boolean; is_active: boolean } | null;
  refreshClock: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [clockState, setClockState] = useState<{ current_time: string; test_clock_enabled: boolean; is_active: boolean } | null>(null);

  const refreshClock = async () => {
    try {
      const res = await api.get('/dev/clock');
      setClockState(res.data);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      api
        .get('/auth/me')
        .then((res) => setUser(res.data.user))
        .catch(() => localStorage.removeItem('token'))
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
    refreshClock();
    const intervalId = window.setInterval(() => {
      void refreshClock();
    }, 30000);
    return () => window.clearInterval(intervalId);
  }, []);

  const login = async (email: string, password: string) => {
    const res = await api.post('/auth/login', { email, password });
    localStorage.setItem('token', res.data.access_token);
    setUser(res.data.user);
    await refreshClock();
  };

  const logout = () => {
    localStorage.removeItem('token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, clockState, refreshClock }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
