import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

function getFirestoreCompat() {
  if (typeof window !== 'undefined') {
    try {
      return initializeFirestore(
        app,
        { experimentalForceLongPolling: true },
        firebaseConfig.firestoreDatabaseId,
      );
    } catch {
      return getFirestore(app, firebaseConfig.firestoreDatabaseId);
    }
  }
  return getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestoreCompat();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errMsg = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo = {
    error: errMsg,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  if (errMsg.includes('Quota exceeded')) {
    console.warn(
      `Firestore daily free-tier quota exceeded (${firebaseConfig.projectId}). Resets at midnight Pacific.`,
    );
  } else {
    console.error('Firestore Error: ', JSON.stringify(errInfo));
  }
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      return;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('the client is offline')) {
        if (attempt === 0 && typeof navigator !== 'undefined' && navigator.onLine !== false) {
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }
        console.error('Please check your Firebase configuration.');
      }
      return;
    }
  }
}

if (typeof window !== 'undefined') {
  setTimeout(() => {
    void testConnection();
  }, 400);
}

export type PlatformId = 'web' | 'crazygames' | 'android' | 'steam';

const ALLOWED_SPECIES = [
  'beetle',
  'spider',
  'wasp',
  'weevil',
  'bombardier',
  'mantis',
  'dragonfly',
  'scorpion',
] as const;

const ALLOWED_FORMATIONS = ['wedge', 'phalanx', 'swarm', 'siege'] as const;

function sanitizeId(v: unknown, fallback = 'unknown'): string {
  const clean = String(v || fallback)
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 128);
  return clean || fallback;
}

function sanitizeName(v: unknown, fallback = 'Sovereign'): string {
  const clean = String(v || '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 32);
  return clean || fallback;
}

function clampInt(v: unknown, min: number, max: number, fallback = min): number {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function detectPlatform(): PlatformId {
  if (typeof window === 'undefined') return 'web';
  const w = window as unknown as Record<string, unknown>;
  const bodyBuild = document.body?.dataset?.build;
  if (bodyBuild === 'android' || w.Capacitor || w.cordova) {
    return 'android';
  }
  if (bodyBuild === 'steam' || w.steamworks || w.greenworks || /Electron/i.test(navigator.userAgent || '')) {
    return 'steam';
  }
  if (bodyBuild === 'crazygames') return 'crazygames';
  const sdkEnv = (w.__roothold as { Platform?: { environment?: string } } | undefined)?.Platform?.environment;
  if (sdkEnv && sdkEnv !== 'disabled') return 'crazygames';
  if (/crazygames/i.test(document.referrer || '')) {
    return 'crazygames';
  }
  return 'web';
}

function sanitizeTroopMap(src: Record<string, unknown> | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of ALLOWED_SPECIES) {
    out[k] = clampInt(src?.[k], 0, 200, 0);
  }
  return out;
}

function sanitizeUnitLevelMap(src: Record<string, unknown> | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of ALLOWED_SPECIES) {
    out[k] = clampInt(src?.[k], 1, 10, 1);
  }
  return out;
}

function sanitizeAntsMap(src: Record<string, unknown> | undefined): Record<string, number> {
  return {
    worker: clampInt(src?.worker, 0, 50, 1),
    soldier: clampInt(src?.soldier, 0, 50, 0),
    leader: clampInt(src?.leader, 0, 60, 0),
    queen: clampInt(src?.queen, 0, 999, 0),
  };
}

export interface CompactBuilding {
  t: string;
  x: number;
  y: number;
  l: number;
}

function sanitizeBuildings(list: unknown): CompactBuilding[] {
  if (!Array.isArray(list)) return [];
  const out: CompactBuilding[] = [];
  for (let i = 0; i < list.length && out.length < 240; i++) {
    const row = list[i];
    if (Array.isArray(row)) {
      const t = String(row[0] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
      if (!t) continue;
      out.push({
        t,
        x: clampInt(row[1], 0, 40, 0),
        y: clampInt(row[2], 0, 40, 0),
        l: clampInt(row[3], 1, 12, 1),
      });
    } else if (row && typeof row === 'object') {
      const r = row as Record<string, unknown>;
      const t = String(r.t || r.type || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
      if (!t) continue;
      out.push({
        t,
        x: clampInt(r.x ?? r.gx, 0, 40, 0),
        y: clampInt(r.y ?? r.gy, 0, 40, 0),
        l: clampInt(r.l ?? r.level, 1, 12, 1),
      });
    }
  }
  return out;
}

function timestampToMs(v: unknown): number {
  if (!v) return 0;
  if (typeof v === 'number') return v;
  if (typeof (v as Timestamp).toMillis === 'function') return (v as Timestamp).toMillis();
  return 0;
}

export interface BasePayload {
  commanderName: string;
  nestLevel: number;
  royal: number;
  power: number;
  rating: number;
  warPower: number;
  wins: number;
  losses: number;
  formation: string;
  warTroops: Record<string, number>;
  unitLevels: Record<string, number>;
  ants: Record<string, number>;
  buildings: CompactBuilding[] | unknown[];
  matchable?: boolean;
  shieldUntil?: number;
}

export interface CloudBaseDoc {
  uid: string;
  commanderName: string;
  platform: PlatformId;
  nestLevel: number;
  royal: number;
  power: number;
  rating: number;
  warPower: number;
  wins: number;
  losses: number;
  formation: string;
  warTroops: Record<string, number>;
  unitLevels: Record<string, number>;
  ants: Record<string, number>;
  buildings: CompactBuilding[];
  matchable: boolean;
  shieldUntil: number;
  updatedAtMs: number;
}

export interface RaidReportPayload {
  defenderUid: string;
  defenderName: string;
  defenderPlatform: PlatformId;
  defenderNestLevel: number;
  won: boolean;
  destructionPct: number;
  stars: number;
  coinsLooted: number;
  ratingDelta: number;
  durationSec: number;
  attackerName: string;
}

class RootholdCloudService {
  ready = false;
  user: User | null = null;
  private hasAccountDoc = false;
  private hasBaseDoc = false;
  private preferredDisplayName = '';
  private anonAuthBlocked = false;
  private crazyInitPromise: Promise<{ ok: boolean; user?: ReturnType<RootholdCloudService['getStatus']>; error?: string; blocked?: boolean }> | null = null;
  private lastPublishedSig = '';
  private lastBaseCache: CloudBaseDoc[] = [];
  private lastBaseFetchAt = 0;
  private lastLeaderCache: CloudBaseDoc[] = [];
  private lastLeaderFetchAt = 0;

  constructor() {
    if (typeof window !== 'undefined') {
      onAuthStateChanged(auth, (u) => {
        this.user = u;
        this.ready = true;
        this.hasAccountDoc = false;
        this.hasBaseDoc = false;
        this.lastPublishedSig = '';
        if (u && (u.emailVerified || u.isAnonymous)) {
          void this.ensurePrivateAccount(u).catch(() => {});
        }
        window.dispatchEvent(
          new CustomEvent('roothold:cloud-auth', {
            detail: this.getStatus(),
          }),
        );
      });
    }
  }

  getPlatformTag(): PlatformId {
    return detectPlatform();
  }

  isCrazyGamesBuild(): boolean {
    return this.getPlatformTag() === 'crazygames';
  }

  setPreferredName(name: string) {
    const clean = sanitizeName(name, '');
    if (clean && clean !== 'Guest') {
      this.preferredDisplayName = clean;
    }
  }

  isSignedIn(): boolean {
    return !!(this.user && (this.user.emailVerified || this.user.isAnonymous));
  }

  getStatus() {
    const u = this.user;
    const rawName = u?.displayName
      ? sanitizeName(u.displayName, 'Sovereign')
      : (this.preferredDisplayName || (u ? 'Sovereign' : 'Guest'));
    return {
      ready: this.ready,
      signedIn: this.isSignedIn(),
      isAnonymous: !!u?.isAnonymous,
      isCrazyGames: this.isCrazyGamesBuild(),
      anonBlocked: this.anonAuthBlocked,
      uid: u?.uid || null,
      displayName: rawName,
      platform: this.getPlatformTag(),
      projectId: firebaseConfig.projectId,
    };
  }

  async ensureCrazyGamesSession(preferredName?: string) {
    if (preferredName) this.setPreferredName(preferredName);
    if (this.isSignedIn()) {
      return { ok: true, user: this.getStatus() };
    }
    if (this.crazyInitPromise) return this.crazyInitPromise;
    this.crazyInitPromise = (async () => {
      try {
        const res = await signInAnonymously(auth);
        this.user = res.user;
        this.anonAuthBlocked = false;
        if (res.user) {
          await this.ensurePrivateAccount(res.user).catch(() => {});
        }
        window.dispatchEvent(new CustomEvent('roothold:cloud-auth', { detail: this.getStatus() }));
        return { ok: true, user: this.getStatus() };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const blocked = msg.includes('operation-not-allowed') || msg.includes('admin-restricted-operation');
        if (blocked) this.anonAuthBlocked = true;
        window.dispatchEvent(new CustomEvent('roothold:cloud-auth', { detail: this.getStatus() }));
        return { ok: false, error: msg, blocked };
      } finally {
        this.crazyInitPromise = null;
      }
    })();
    return this.crazyInitPromise;
  }

  async signInWithGoogle() {
    if (this.isCrazyGamesBuild()) {
      return this.ensureCrazyGamesSession();
    }
    try {
      const res = await signInWithPopup(auth, googleProvider);
      this.user = res.user;
      if (res.user && res.user.emailVerified) {
        await this.ensurePrivateAccount(res.user);
      }
      window.dispatchEvent(new CustomEvent('roothold:cloud-auth', { detail: this.getStatus() }));
      return { ok: true, user: this.getStatus() };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { ok: false, error: msg };
    }
  }

  async signOutUser() {
    try {
      await signOut(auth);
      this.user = null;
      this.hasAccountDoc = false;
      this.hasBaseDoc = false;
      this.lastPublishedSig = '';
      window.dispatchEvent(new CustomEvent('roothold:cloud-auth', { detail: this.getStatus() }));
      return true;
    } catch {
      return false;
    }
  }

  private async ensurePrivateAccount(u: User) {
    if (!u || (!u.emailVerified && !u.isAnonymous) || this.hasAccountDoc) return;
    const path = `users/${u.uid}`;
    const ref = doc(db, 'users', sanitizeId(u.uid));
    const displayName = sanitizeName(u.displayName || this.preferredDisplayName, 'Sovereign');
    const platform = this.getPlatformTag();
    const safeEmail = u.emailVerified && typeof u.email === 'string' ? u.email.slice(0, 120) : undefined;
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          displayName,
          platform,
          ...(safeEmail ? { email: safeEmail } : {}),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          uid: sanitizeId(u.uid),
          displayName,
          platform,
          ...(safeEmail ? { email: safeEmail } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      this.hasAccountDoc = true;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  async publishBaseSnapshot(payload: BasePayload, force = false): Promise<boolean> {
    if (!this.isSignedIn() || !this.user) return false;
    const uid = sanitizeId(this.user.uid);
    const formation = ALLOWED_FORMATIONS.includes(payload.formation as (typeof ALLOWED_FORMATIONS)[number])
      ? payload.formation
      : 'wedge';
    const buildings = sanitizeBuildings(payload.buildings);
    const commanderName = sanitizeName(
      payload.commanderName || this.preferredDisplayName || this.user.displayName,
      'Sovereign',
    );
    const platform = this.getPlatformTag();
    const docData = {
      uid,
      commanderName,
      platform,
      nestLevel: clampInt(payload.nestLevel, 1, 200, 1),
      royal: clampInt(payload.royal, 0, 500, 0),
      power: clampInt(payload.power, 0, 100000000, 0),
      rating: clampInt(payload.rating, 600, 20000, 1000),
      warPower: clampInt(payload.warPower, 0, 10000000, 0),
      wins: clampInt(payload.wins, 0, 1000000, 0),
      losses: clampInt(payload.losses, 0, 1000000, 0),
      formation,
      warTroops: sanitizeTroopMap(payload.warTroops),
      unitLevels: sanitizeUnitLevelMap(payload.unitLevels),
      ants: sanitizeAntsMap(payload.ants),
      buildings,
      matchable: payload.matchable !== false,
      shieldUntil: clampInt(payload.shieldUntil, 0, 9999999999999, 0),
    };

    const sig = JSON.stringify(docData);
    if (!force && sig === this.lastPublishedSig) return true;

    const path = `bases/${uid}`;
    const ref = doc(db, 'bases', uid);
    try {
      let exists = this.hasBaseDoc;
      if (!exists) {
        const existingSnap = await getDoc(ref);
        exists = existingSnap.exists();
        this.hasBaseDoc = exists;
      }
      if (exists) {
        await updateDoc(ref, {
          ...docData,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...docData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        this.hasBaseDoc = true;
      }
      this.lastPublishedSig = sig;
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  private mapBaseDoc(raw: Record<string, unknown>, id: string): CloudBaseDoc {
    return {
      uid: sanitizeId(raw.uid, id),
      commanderName: sanitizeName(raw.commanderName, 'Commander'),
      platform: (['web', 'crazygames', 'android', 'steam'].includes(String(raw.platform))
        ? raw.platform
        : 'web') as PlatformId,
      nestLevel: clampInt(raw.nestLevel, 1, 200, 1),
      royal: clampInt(raw.royal, 0, 500, 0),
      power: clampInt(raw.power, 0, 100000000, 0),
      rating: clampInt(raw.rating, 600, 20000, 1000),
      warPower: clampInt(raw.warPower, 0, 10000000, 0),
      wins: clampInt(raw.wins, 0, 1000000, 0),
      losses: clampInt(raw.losses, 0, 1000000, 0),
      formation: String(raw.formation || 'wedge'),
      warTroops: sanitizeTroopMap(raw.warTroops as Record<string, unknown>),
      unitLevels: sanitizeUnitLevelMap(raw.unitLevels as Record<string, unknown>),
      ants: sanitizeAntsMap(raw.ants as Record<string, unknown>),
      buildings: sanitizeBuildings(raw.buildings),
      matchable: raw.matchable !== false,
      shieldUntil: clampInt(raw.shieldUntil, 0, 9999999999999, 0),
      updatedAtMs: timestampToMs(raw.updatedAt),
    };
  }

  async fetchMatchingBases(
    opts: { nestLevel: number; rating: number; warPower: number; force?: boolean },
  ): Promise<CloudBaseDoc[]> {
    if (!this.isSignedIn() || !this.user) return [];
    const myUid = sanitizeId(this.user.uid);
    const now = Date.now();
    if (!opts.force && this.lastBaseCache.length && now - this.lastBaseFetchAt < 25000) {
      return this.rankMatches(this.lastBaseCache, myUid, opts);
    }

    const path = 'bases';
    try {
      const q = query(collection(db, path), where('matchable', '==', true), limit(50));
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => this.mapBaseDoc(d.data(), d.id));
      this.lastBaseCache = list;
      this.lastBaseFetchAt = now;
      return this.rankMatches(list, myUid, opts);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  private rankMatches(
    pool: CloudBaseDoc[],
    myUid: string,
    opts: { nestLevel: number; rating: number; warPower: number },
  ): CloudBaseDoc[] {
    const now = Date.now();
    const myNest = Math.max(1, Math.round(opts.nestLevel || 1));
    const maxNestGap = Math.max(4, Math.ceil(myNest * 0.35));
    const eligible = pool.filter(
      (b) =>
        b.uid !== myUid &&
        (b.shieldUntil <= 0 || b.shieldUntil < now) &&
        Math.abs((b.nestLevel || 1) - myNest) <= maxNestGap,
    );
    const scored = eligible.map((b) => {
      const nestDiff = Math.abs(b.nestLevel - myNest);
      const ratingDiff = Math.abs(b.rating - opts.rating);
      const warDiff = Math.abs(b.warPower - opts.warPower);
      const distance = nestDiff * 24 + ratingDiff * 0.22 + warDiff * 0.08;
      return { base: b, distance };
    });
    scored.sort((a, b) => a.distance - b.distance);
    return scored.slice(0, 6).map((s) => s.base);
  }

  async getBaseByUid(targetUid: string): Promise<CloudBaseDoc | null> {
    if (!this.isSignedIn()) return null;
    const safeUid = sanitizeId(targetUid, '');
    if (!safeUid) return null;
    const path = `bases/${safeUid}`;
    try {
      const snap = await getDoc(doc(db, 'bases', safeUid));
      if (!snap.exists()) return null;
      return this.mapBaseDoc(snap.data(), snap.id);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, path);
    }
  }

  async recordRaidReport(report: RaidReportPayload): Promise<boolean> {
    if (!this.isSignedIn() || !this.user) return false;
    const attackerUid = sanitizeId(this.user.uid);
    const defenderUid = sanitizeId(report.defenderUid, '');
    if (!defenderUid || defenderUid === attackerUid) return false;
    const raidId = `r_${attackerUid.slice(0, 12)}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const path = `raids/${raidId}`;
    try {
      await setDoc(doc(db, 'raids', raidId), {
        raidId,
        attackerUid,
        attackerName: sanitizeName(report.attackerName || this.user.displayName, 'Sovereign'),
        attackerPlatform: this.getPlatformTag(),
        defenderUid,
        defenderName: sanitizeName(report.defenderName, 'Rival'),
        defenderPlatform: (['web', 'crazygames', 'android', 'steam'].includes(report.defenderPlatform)
          ? report.defenderPlatform
          : 'web') as PlatformId,
        defenderNestLevel: clampInt(report.defenderNestLevel, 1, 200, 1),
        won: !!report.won,
        destructionPct: clampInt(report.destructionPct, 0, 100, 0),
        stars: clampInt(report.stars, 0, 3, 0),
        coinsLooted: clampInt(report.coinsLooted, 0, 1000000, 0),
        ratingDelta: clampInt(report.ratingDelta, -100, 100, 0),
        durationSec: clampInt(report.durationSec, 0, 600, 0),
        createdAt: serverTimestamp(),
      });
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }

  async fetchRecentRaids() {
    if (!this.isSignedIn() || !this.user) return { attacks: [], defenses: [] };
    const uid = sanitizeId(this.user.uid);
    const path = 'raids';
    try {
      const [atkSnap, defSnap] = await Promise.all([
        getDocs(query(collection(db, path), where('attackerUid', '==', uid), limit(15))),
        getDocs(query(collection(db, path), where('defenderUid', '==', uid), limit(15))),
      ]);
      const mapRow = (d: { data: () => Record<string, unknown>; id: string }) => {
        const raw = d.data();
        return {
          raidId: String(raw.raidId || d.id),
          attackerUid: String(raw.attackerUid || ''),
          attackerName: sanitizeName(raw.attackerName, 'Attacker'),
          attackerPlatform: String(raw.attackerPlatform || 'web') as PlatformId,
          defenderUid: String(raw.defenderUid || ''),
          defenderName: sanitizeName(raw.defenderName, 'Defender'),
          defenderPlatform: String(raw.defenderPlatform || 'web') as PlatformId,
          defenderNestLevel: clampInt(raw.defenderNestLevel, 1, 200, 1),
          won: !!raw.won,
          destructionPct: clampInt(raw.destructionPct, 0, 100, 0),
          stars: clampInt(raw.stars, 0, 3, 0),
          coinsLooted: clampInt(raw.coinsLooted, 0, 1000000, 0),
          ratingDelta: clampInt(raw.ratingDelta, -100, 100, 0),
          durationSec: clampInt(raw.durationSec, 0, 600, 0),
          createdAtMs: timestampToMs(raw.createdAt),
        };
      };
      const attacks = atkSnap.docs.map(mapRow).sort((a, b) => b.createdAtMs - a.createdAtMs);
      const defenses = defSnap.docs.map(mapRow).sort((a, b) => b.createdAtMs - a.createdAtMs);
      return { attacks, defenses };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  async fetchLeaderboard(sortBy: 'rating' | 'power' = 'rating', force = false): Promise<CloudBaseDoc[]> {
    if (!this.isSignedIn()) return [];
    const now = Date.now();
    let pool = this.lastLeaderCache;
    if (force || !pool.length || now - this.lastLeaderFetchAt >= 30000) {
      const path = 'bases';
      try {
        const snap = await getDocs(
          query(collection(db, path), where('matchable', '==', true), limit(45)),
        );
        pool = snap.docs.map((d) => this.mapBaseDoc(d.data(), d.id));
        this.lastLeaderCache = pool;
        this.lastLeaderFetchAt = now;
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    }
    const sorted = [...pool].sort((a, b) => {
      if (sortBy === 'power') return b.power - a.power || b.rating - a.rating;
      return b.rating - a.rating || b.power - a.power;
    });
    return sorted.slice(0, 25);
  }
}

export const RootholdCloud = new RootholdCloudService();

declare global {
  interface Window {
    RootholdCloud?: RootholdCloudService;
  }
}

if (typeof window !== 'undefined') {
  window.RootholdCloud = RootholdCloud;
}
