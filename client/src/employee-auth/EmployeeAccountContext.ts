import { createContext, useContext } from 'react';

export const EmployeeAccountContext = createContext<{
  login: () => void;
  logout: () => Promise<void>;
  busy: boolean;
  error: string;
} | null>(null);

export const useEmployeeAccount = () => useContext(EmployeeAccountContext);
