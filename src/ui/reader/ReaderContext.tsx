import { createContext, useContext } from 'react';

import type { BackupData } from '../../core/read.js';
import type { Units } from '../lib/format.js';

export interface ReaderValue {
  data: BackupData;
  fileName: string;
  units: Units;
  setUnits: (units: Units) => void;
  changeFile: () => void;
  clear: () => void;
  /** True when the page was opened from a share link rather than a local file. */
  shared?: boolean;
}

export const ReaderContext = createContext<ReaderValue | null>(null);

export function useReader(): ReaderValue {
  const value = useContext(ReaderContext);
  if (!value) throw new Error('useReader must be used inside the reader layout');
  return value;
}
