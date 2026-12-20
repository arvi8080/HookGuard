import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { login as loginRequest } from '../services/authService';
import { setAccessToken } from '../services/apiClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [sessionExpired, setSessionExpired] = useState(false);

  const clearSession = useCallback((expired = false) => {
    setAccessToken(null);
    setUser(null);
    setSessionExpired(expired);
  }, []);

  useEffect(() => {
    const handleExpired = () => clearSession(true);
    window.addEventListener('hookguard:auth-expired', handleExpired);
    return () => window.removeEventListener('hookguard:auth-expired', handleExpired);
  }, [clearSession]);

  const signIn = useCallback(async (credentials) => {
    const result = await loginRequest(credentials);
    setAccessToken(result.token);
    setUser(result.user);
    setSessionExpired(false);
    return result.user;
  }, []);

  const signOut = useCallback(() => clearSession(false), [clearSession]);
  const value = useMemo(
    () => ({ user, signIn, signOut, sessionExpired }),
    [user, signIn, signOut, sessionExpired]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
