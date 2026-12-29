import type { InspectionRecord, MasterSample, SessionUser, UserAccount, VoiceSettings } from '../types';

const DB_NAME = 'sangwan_vision_db';
const DB_VERSION = 3;
const STORE_MASTERS = 'masters';
const STORE_HISTORY = 'history';
const STORE_USERS = 'users';

const SESSION_KEY = 'sangwan_vision_session';
const VOICE_KEY = 'sangwan_vision_voice';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        fn();
      }
    };

    // Guard against blocked upgrades hanging forever in multi-tab/iframe contexts
    const timer = window.setTimeout(() => {
      dbPromise = null;
      finish(() => reject(new Error('Database connection timed out.')));
    }, 3000);

    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      const tx = request.transaction;
      if (!db.objectStoreNames.contains(STORE_MASTERS)) {
        const masterStore = db.createObjectStore(STORE_MASTERS, { keyPath: 'id' });
        masterStore.createIndex('partNumber', 'partNumber', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_HISTORY)) {
        const historyStore = db.createObjectStore(STORE_HISTORY, { keyPath: 'id' });
        historyStore.createIndex('timestamp', 'timestamp', { unique: false });
        historyStore.createIndex('partNumber', 'partNumber', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_USERS)) {
        const userStore = db.createObjectStore(STORE_USERS, { keyPath: 'id' });
        userStore.createIndex('name', 'name', { unique: false });
      } else if (tx) {
        const userStore = tx.objectStore(STORE_USERS);
        if (userStore.indexNames.contains('email')) {
          userStore.deleteIndex('email');
        }
        if (userStore.indexNames.contains('employeeId')) {
          userStore.deleteIndex('employeeId');
        }
        if (!userStore.indexNames.contains('name')) {
          userStore.createIndex('name', 'name', { unique: false });
        }
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      finish(() => resolve(db));
    };
    request.onerror = () => {
      dbPromise = null;
      finish(() => reject(request.error));
    };
    request.onblocked = () => {
      dbPromise = null;
      finish(() => reject(new Error('Database upgrade is blocked by another open tab.')));
    };
  });

  return dbPromise;
}

function txPromise<T>(
  storeName: string,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDatabase().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = executor(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('Database transaction aborted.'));
      }),
  );
}

// --- Master Samples ---
export async function getAllMasters(): Promise<MasterSample[]> {
  try {
    const rows = await txPromise<MasterSample[]>(STORE_MASTERS, 'readonly', (s) => s.getAll());
    return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export async function saveMaster(sample: MasterSample): Promise<void> {
  await txPromise(STORE_MASTERS, 'readwrite', (s) => s.put(sample));
}

export async function deleteMaster(id: string): Promise<void> {
  await txPromise(STORE_MASTERS, 'readwrite', (s) => s.delete(id));
}

// --- Inspection History ---
export async function getAllHistory(): Promise<InspectionRecord[]> {
  try {
    const rows = await txPromise<InspectionRecord[]>(STORE_HISTORY, 'readonly', (s) => s.getAll());
    return rows.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  } catch {
    return [];
  }
}

export async function addHistoryRecord(record: InspectionRecord): Promise<void> {
  await txPromise(STORE_HISTORY, 'readwrite', (s) => s.put(record));
}

export async function deleteHistoryRecord(id: string): Promise<void> {
  await txPromise(STORE_HISTORY, 'readwrite', (s) => s.delete(id));
}

export async function clearAllHistory(): Promise<void> {
  await txPromise(STORE_HISTORY, 'readwrite', (s) => s.clear());
}

// --- Password Hashing (Web Crypto SHA-256) ---
export async function hashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`sangwan-vision:${password}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

// --- Operator Accounts (Optional Register / Login) ---
export async function registerUser(input: {
  name: string;
  password: string;
}): Promise<{ user?: SessionUser; error?: string }> {
  const cleanName = input.name.trim();
  if (!cleanName) {
    return { error: 'Name / Username is required.' };
  }
  const existing = await getAllUsers();
  if (existing.some((u) => u.name.toLowerCase() === cleanName.toLowerCase())) {
    return { error: 'This account name is already registered.' };
  }

  const passwordHash = await hashPassword(input.password);
  const account: UserAccount = {
    id: crypto.randomUUID(),
    name: cleanName,
    passwordHash,
    createdAt: new Date().toISOString(),
  };
  await txPromise(STORE_USERS, 'readwrite', (s) => s.put(account));

  const session: SessionUser = {
    id: account.id,
    name: account.name,
  };
  saveSession(session);
  return { user: session };
}

export async function loginUser(
  identifier: string,
  password: string,
): Promise<{ user?: SessionUser; error?: string }> {
  const cleanId = identifier.trim().toLowerCase();
  const users = await getAllUsers();
  const match = users.find(
    (u) =>
      u.name.toLowerCase() === cleanId ||
      (u.employeeId ? u.employeeId.toLowerCase() === cleanId : false) ||
      (u.email ? u.email.toLowerCase() === cleanId : false),
  );
  if (!match) {
    return { error: 'Account not found. Check your name or register first.' };
  }
  const passwordHash = await hashPassword(password);
  if (match.passwordHash !== passwordHash) {
    return { error: 'Incorrect password. Please try again.' };
  }
  const session: SessionUser = {
    id: match.id,
    name: match.name,
    employeeId: match.employeeId,
    email: match.email,
    department: match.department,
  };
  saveSession(session);
  return { user: session };
}

async function getAllUsers(): Promise<UserAccount[]> {
  try {
    return await txPromise<UserAccount[]>(STORE_USERS, 'readonly', (s) => s.getAll());
  } catch {
    return [];
  }
}

export function loadSession(): SessionUser | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SessionUser;
  } catch {
    return null;
  }
}

export function saveSession(user: SessionUser | null): void {
  try {
    if (!user) {
      localStorage.removeItem(SESSION_KEY);
    } else {
      localStorage.setItem(SESSION_KEY, JSON.stringify(user));
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadVoiceSettings(): VoiceSettings {
  const defaults: VoiceSettings = {
    enabled: true,
    chimeEnabled: true,
    volume: 0.9,
    language: 'en',
  };
  try {
    const raw = localStorage.getItem(VOICE_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

export function saveVoiceSettings(settings: VoiceSettings): void {
  try {
    localStorage.setItem(VOICE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export function formatLocalDateParts(date: Date): { dateStr: string; timeStr: string } {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return {
    dateStr: `${yyyy}-${mm}-${dd}`,
    timeStr: `${hh}:${min}:${ss}`,
  };
}
