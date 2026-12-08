import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiFetch, setStoredToken } from '../utils/api.ts';

export type UserRole = 'asistente' | 'evaluador' | 'tesoreria' | 'super_admin';

export interface UserProfile {
  id: string;
  email: string;
  nombre: string;
  apellido_paterno: string;
  apellido_materno?: string | null;
  edad?: number | null;
  sexo?: string | null;
  institucion: string;
  hospedaje?: string | null;
  pais: string;
  role: UserRole;
  categoria_tarifa: 'socio_activo' | 'estudiante' | 'profesional' | 'aspirante_socio';
  estatus_validacion: 'pendiente' | 'aprobado' | 'rechazado';
  documento_url?: string | null;
  motivo_rechazo?: string | null;
  socio_folio?: string | null;
  socio_vigencia_desde?: string | null;
  socio_vigencia_hasta?: string | null;
  credencial_socio_emitida_at?: string | null;
}

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUserDirect: (u: UserProfile | null, token?: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiFetch<{ user: UserProfile }>('/api/auth/me');
      setUser(data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string): Promise<UserProfile> => {
    const data = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    setStoredToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setStoredToken(null);
    setUser(null);
  };

  const setUserDirect = (u: UserProfile | null, token?: string) => {
    if (token !== undefined) setStoredToken(token);
    setUser(u);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refreshUser, setUserDirect }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
