import { createContext, useContext } from 'react';
import type { AppMetadata } from '../../../../shared/api.interface';

interface AppState {
  metadata: AppMetadata | null;
  demo: boolean;
  version: number;
  changed: () => void;
}
export const ServiceContext = createContext<AppState>({
  metadata: null,
  demo: false,
  version: 0,
  changed: () => undefined,
});
export const useService = (): AppState => useContext(ServiceContext);
