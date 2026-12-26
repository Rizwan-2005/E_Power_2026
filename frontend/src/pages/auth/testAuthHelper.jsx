import { createContext, useContext } from 'react';

export const AuthContext = createContext({ login: async () => {} });

export function useMockAuth() {
  return useContext(AuthContext);
}
