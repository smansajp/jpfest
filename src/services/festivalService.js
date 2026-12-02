import {
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, firebaseConfigured } from '../config/firebase.js';
import { DEFAULT_CMS } from '../data/defaults.js';
import {
  generateSecureCode,
  isValidPhone,
  isValidPublicCode,
  maskDisplayName,
} from '../utils/security.js';

const LOCAL_CMS_KEY = 'jpf_cms_config_v2';
const LOCAL_MY_CODES_KEY = 'jpf_my_codes_v2';

export function mergeWithDefaultCms(raw) {
  const base = structuredClone(DEFAULT_CMS);
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    design: { ...base.design, ...(raw.design || {}) },
    sections: Array.isArray(raw.sections) && raw.sections.length ? raw.sections : base.sections,
    competitions:
      Array.isArray(raw.competitions) && raw.competitions.length
        ? raw.competitions
        : base.competitions,
    faqs: Array.isArray(raw.faqs) ? raw.faqs : base.faqs,
    schedules:
      raw.schedules && typeof raw.schedules === 'object'
        ? { ...base.schedules, ...raw.schedules }
        : base.schedules,
  };
}

export function loadLocalCms() {
  try {
    const raw = localStorage.getItem(LOCAL_CMS_KEY);
    return raw ? mergeWithDefaultCms(JSON.parse(raw)) : structuredClone(DEFAULT_CMS);
  } catch {
    return structuredClone(DEFAULT_CMS);
  }
}

export function saveLocalCms(cmsObj) {
  try {
    localStorage.setItem(LOCAL_CMS_KEY, JSON.stringify(cmsObj));
  } catch {
    // Ignore storage quota issues in restricted browsers
  }
}

export function rememberSubmittedCode(record) {
  try {
    const list = JSON.parse(localStorage.getItem(LOCAL_MY_CODES_KEY) || '[]');
    const filtered = list.filter((item) => item.code !== record.code);
    filtered.unshift(record);
    localStorage.setItem(LOCAL_MY_CODES_KEY, JSON.stringify(filtered.slice(0, 10)));
  } catch {
    // Ignore localStorage error
  }
}

export function getRememberedCodes() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_MY_CODES_KEY) || '[]');
  } catch {
    return [];
  }
}

/**
 * Fetch public CMS configuration from Firestore (`site_config/main`) using a single `getDoc`.
 * Falls back cleanly to defaults if the document hasn't been seeded yet.
 */
export async function fetchPublicCms() {
  if (!firebaseConfigured || !db) {
    return loadLocalCms();
  }
  try {
    const snap = await getDoc(doc(db, 'site_config', 'main'));
    if (snap.exists()) {
      const merged = mergeWithDefaultCms(snap.data());
      saveLocalCms(merged);
      return merged;
    }
  } catch (err) {
    console.warn('Gagal mengambil konfigurasi publik dari Firestore, memakai default:', err.message);
  }
  return loadLocalCms();
}

/**
 * Submit a competition registration using an atomic batch write:
 * - Private full PII -> `registrations/{regCode}` (admin-readable only)
 * - Masked status card -> `public_status/{regCode}` (`get` by exact code only, no PII)
 */
export async function submitRegistrationRecord(input) {
  const category = String(input.category || '').trim().slice(0, 100);
  const fullName = String(input.fullName || '').trim().slice(0, 100);
  const institution = String(input.institution || '').trim().slice(0, 120);
  const phone = String(input.phone || '').trim().slice(0, 20);
  const teamName = String(input.teamName || '').trim().slice(0, 100);
  const notes = String(input.notes || '').trim().slice(0, 300);

  if (fullName.length < 2 || institution.length < 2 || category.length < 2) {
    throw new Error('Mohon lengkapi seluruh kolom wajib dengan benar.');
  }
  if (!isValidPhone(phone)) {
    throw new Error('Format nomor WhatsApp tidak valid (gunakan 8–20 digit/karakter nomor).');
  }

  const regCode = generateSecureCode('JPF');
  const status = 'Menunggu Verifikasi';

  if (!firebaseConfigured || !db) {
    throw new Error('Firebase belum dikonfigurasi. Lengkapi file .env atau GitHub Secrets terlebih dahulu.');
  }

  const batch = writeBatch(db);
  const regRef = doc(db, 'registrations', regCode);
  const statusRef = doc(db, 'public_status', regCode);

  batch.set(regRef, {
    regCode,
    category,
    fullName,
    institution,
    phone,
    teamName,
    notes,
    status,
    createdAt: serverTimestamp(),
  });

  batch.set(statusRef, {
    code: regCode,
    kind: 'registration',
    maskedName: maskDisplayName(fullName),
    label: category,
    status,
    createdAt: serverTimestamp(),
  });

  await batch.commit();

  rememberSubmittedCode({
    code: regCode,
    kind: 'registration',
    label: category,
    createdAt: new Date().toISOString(),
  });

  return { regCode, category, fullName, institution, status };
}

/**
 * Issue a visitor e-ticket using an atomic batch write:
 * - Private visitor PII -> `tickets/{ticketCode}` (admin-readable only)
 * - Public verification entry -> `public_status/{ticketCode}` (`get` by exact code only)
 */
export async function submitVisitorTicketRecord(input) {
  const name = String(input.name || '').trim().slice(0, 100);
  const phone = String(input.phone || '').trim().slice(0, 20);
  const visitDay = String(input.visitDay || '').trim().slice(0, 80);

  if (name.length < 2 || visitDay.length < 3) {
    throw new Error('Mohon lengkapi nama dan hari kunjungan Anda.');
  }
  if (!isValidPhone(phone)) {
    throw new Error('Format nomor WhatsApp tidak valid.');
  }

  const ticketCode = generateSecureCode('TKT');
  const status = 'Tiket Aktif';

  if (!firebaseConfigured || !db) {
    throw new Error('Firebase belum dikonfigurasi. Lengkapi file .env atau GitHub Secrets terlebih dahulu.');
  }

  const batch = writeBatch(db);
  const ticketRef = doc(db, 'tickets', ticketCode);
  const statusRef = doc(db, 'public_status', ticketCode);

  batch.set(ticketRef, {
    ticketCode,
    name,
    phone,
    visitDay,
    status,
    createdAt: serverTimestamp(),
  });

  batch.set(statusRef, {
    code: ticketCode,
    kind: 'ticket',
    maskedName: maskDisplayName(name),
    label: visitDay,
    status,
    createdAt: serverTimestamp(),
  });

  await batch.commit();

  rememberSubmittedCode({
    code: ticketCode,
    kind: 'ticket',
    label: visitDay,
    createdAt: new Date().toISOString(),
  });

  return { ticketCode, name, visitDay, status };
}

/**
 * Look up a single status record by exact high-entropy registration/ticket code.
 * Never performs a collection list or phone-number search to protect participant PII.
 */
export async function lookupPublicStatus(rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!isValidPublicCode(code)) {
    throw new Error('Format kode tidak valid. Gunakan kode lengkap seperti JPF-2027-XXXXXXXX atau TKT-2027-XXXXXXXX.');
  }

  if (!firebaseConfigured || !db) {
    throw new Error('Layanan cek status cloud belum terhubung ke Firebase.');
  }

  const snap = await getDoc(doc(db, 'public_status', code));
  if (!snap.exists()) {
    return null;
  }
  return snap.data();
}

/* ========================================================================= */
/* ADMIN AUTHENTICATION & PROTECTED OPERATIONS                               */
/* ========================================================================= */

export async function verifyAdminAuthorization(user) {
  if (!user || !db) return false;
  if (!user.emailVerified) {
    await signOut(auth);
    const err = new Error('Email akun admin belum terverifikasi di Firebase Authentication.');
    err.code = 'EMAIL_NOT_VERIFIED';
    throw err;
  }
  const adminDoc = await getDoc(doc(db, 'admins', user.uid));
  if (!adminDoc.exists() || adminDoc.data()?.active !== true) {
    await signOut(auth);
    throw new Error(
      `Akun (${user.email || user.uid}) belum terdaftar sebagai admin aktif di koleksi Firestore 'admins'.`
    );
  }
  return true;
}

export async function requestAdminEmailVerification(email, password) {
  if (!firebaseConfigured || !auth) {
    throw new Error('Firebase belum dikonfigurasi.');
  }
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  if (cred.user.emailVerified) {
    return { alreadyVerified: true };
  }
  await sendEmailVerification(cred.user);
  await signOut(auth);
  return { alreadyVerified: false, email: cred.user.email };
}

export async function loginAdminWithEmail(email, password) {
  if (!firebaseConfigured || !auth) {
    throw new Error('Firebase belum dikonfigurasi.');
  }
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  await verifyAdminAuthorization(cred.user);
  return cred.user;
}

export async function loginAdminWithGoogle() {
  if (!firebaseConfigured || !auth) {
    throw new Error('Firebase belum dikonfigurasi.');
  }
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(auth, provider);
  await verifyAdminAuthorization(cred.user);
  return cred.user;
}

export async function logoutAdminSession() {
  if (auth) {
    await signOut(auth);
  }
}

export function observeAdminAuth(callback) {
  if (!firebaseConfigured || !auth) return () => {};
  return onAuthStateChanged(auth, callback);
}

export function subscribeAdminCollections({ onRegistrations, onTickets, onError }) {
  if (!firebaseConfigured || !db) return () => {};

  const regQuery = query(collection(db, 'registrations'), orderBy('createdAt', 'desc'));
  const tktQuery = query(collection(db, 'tickets'), orderBy('createdAt', 'desc'));

  const unsubReg = onSnapshot(
    regQuery,
    (snap) => {
      const rows = [];
      snap.forEach((d) => rows.push({ id: d.id, ...d.data() }));
      onRegistrations(rows);
    },
    (err) => onError?.(err)
  );

  const unsubTkt = onSnapshot(
    tktQuery,
    (snap) => {
      const rows = [];
      snap.forEach((d) => rows.push({ id: d.id, ...d.data() }));
      onTickets(rows);
    },
    (err) => onError?.(err)
  );

  return () => {
    unsubReg();
    unsubTkt();
  };
}

export async function updateRegistrationVerification(regCode, nextStatus) {
  if (!db) throw new Error('Firestore tidak tersedia.');
  const batch = writeBatch(db);
  batch.update(doc(db, 'registrations', regCode), { status: nextStatus });
  batch.update(doc(db, 'public_status', regCode), { status: nextStatus });
  await batch.commit();
}

export async function removeRegistrationRecord(regCode) {
  if (!db) throw new Error('Firestore tidak tersedia.');
  const batch = writeBatch(db);
  batch.delete(doc(db, 'registrations', regCode));
  batch.delete(doc(db, 'public_status', regCode));
  await batch.commit();
}

export async function saveCmsToFirestore(cmsObj) {
  saveLocalCms(cmsObj);
  if (!firebaseConfigured || !db) {
    throw new Error('Perubahan tersimpan lokal, namun Firebase belum dikonfigurasi untuk sinkronisasi cloud.');
  }

  // Strip excessive fields and enforce Firestore document size safety (< 1MB)
  const payload = {
    heroBadge: String(cmsObj.heroBadge || '').slice(0, 120),
    heroTitle: String(cmsObj.heroTitle || '').slice(0, 160),
    heroSubtitle: String(cmsObj.heroSubtitle || '').slice(0, 500),
    heroDate: String(cmsObj.heroDate || '').slice(0, 80),
    heroLocation: String(cmsObj.heroLocation || '').slice(0, 120),
    heroStatusLabel: String(cmsObj.heroStatusLabel || '').slice(0, 80),
    aboutTitle: String(cmsObj.aboutTitle || '').slice(0, 160),
    aboutDesc: String(cmsObj.aboutDesc || '').slice(0, 1000),
    announcement: String(cmsObj.announcement || '').slice(0, 500),
    compLayout: cmsObj.compLayout || 'grid-3',
    design: cmsObj.design,
    sections: cmsObj.sections,
    competitions: cmsObj.competitions,
    faqs: cmsObj.faqs,
    schedules: cmsObj.schedules,
    updatedAt: serverTimestamp(),
  };

  await setDoc(doc(db, 'site_config', 'main'), payload);
}
