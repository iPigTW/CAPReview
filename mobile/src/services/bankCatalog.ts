/**
 * Device-local cache of online shared-bank classification names
 * (`capreview.bankCatalog.v1`). Online titles are the shared taxonomy used by
 * local decks; caching last-known titles keeps the taxonomy available offline.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  normalizeOnlineBankCatalog,
  type OnlineBankCatalog,
} from '@/lib/customBanks';

export const BANK_CATALOG_KEY = 'capreview.bankCatalog.v1';

export async function loadCachedBankCatalog(): Promise<OnlineBankCatalog> {
  try {
    const raw = await AsyncStorage.getItem(BANK_CATALOG_KEY);
    if (!raw) return { names: [], ownedNames: [] };
    return normalizeOnlineBankCatalog(JSON.parse(raw));
  } catch {
    return { names: [], ownedNames: [] };
  }
}

export async function saveCachedBankCatalog(catalog: OnlineBankCatalog): Promise<void> {
  try {
    const clean = normalizeOnlineBankCatalog(catalog);
    await AsyncStorage.setItem(BANK_CATALOG_KEY, JSON.stringify(clean));
  } catch {
    // Caching the online taxonomy is best-effort; live data still works online.
  }
}
