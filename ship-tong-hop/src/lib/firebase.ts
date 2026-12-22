import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  FIELD_LIMITS,
  type CodShift,
  type DebtRecord,
  type DeliveryZone,
  type GroupedOrder,
  type PaymentEntry,
  type ReturnParcelRecord,
  type UserSettings,
} from '../types';

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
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
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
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
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function signInWithGoogle(): Promise<void> {
  await signInWithPopup(auth, googleProvider);
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function clampStr(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export async function fetchUserSettingsFromCloud(
  uid: string,
): Promise<UserSettings | null> {
  const path = `users/${uid}/profile/settings`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'profile', 'settings'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      ownerId: uid,
      shipperName: String(data.shipperName ?? ''),
      shipperPhone: String(data.shipperPhone ?? ''),
      bankBin: String(data.bankBin ?? ''),
      bankName: String(data.bankName ?? ''),
      accountNumber: String(data.accountNumber ?? ''),
      accountName: String(data.accountName ?? ''),
      zaloGentleTemplate: String(data.zaloGentleTemplate ?? ''),
      zaloRemindTemplate: String(data.zaloRemindTemplate ?? ''),
      zaloOverdueTemplate: String(data.zaloOverdueTemplate ?? ''),
      updatedAt: toIsoString(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserSettingsToCloud(
  uid: string,
  settings: UserSettings,
): Promise<void> {
  const path = `users/${uid}/profile/settings`;
  try {
    await setDoc(doc(db, 'users', uid, 'profile', 'settings'), {
      ownerId: uid,
      shipperName: clampStr(settings.shipperName, FIELD_LIMITS.shipperName),
      shipperPhone: clampStr(settings.shipperPhone, FIELD_LIMITS.shipperPhone),
      bankBin: clampStr(settings.bankBin, FIELD_LIMITS.bankBin),
      bankName: clampStr(settings.bankName, FIELD_LIMITS.bankName),
      accountNumber: clampStr(settings.accountNumber, FIELD_LIMITS.accountNumber),
      accountName: clampStr(settings.accountName, FIELD_LIMITS.accountName),
      zaloGentleTemplate: clampStr(
        settings.zaloGentleTemplate,
        FIELD_LIMITS.zaloTemplate,
      ),
      zaloRemindTemplate: clampStr(
        settings.zaloRemindTemplate,
        FIELD_LIMITS.zaloTemplate,
      ),
      zaloOverdueTemplate: clampStr(
        settings.zaloOverdueTemplate,
        FIELD_LIMITS.zaloTemplate,
      ),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchDebtsFromCloud(uid: string): Promise<DebtRecord[]> {
  const path = `users/${uid}/debts`;
  try {
    const q = query(
      collection(db, 'users', uid, 'debts'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: uid,
        customerName: String(data.customerName ?? ''),
        customerPhone: String(data.customerPhone ?? ''),
        address: String(data.address ?? ''),
        trackingCode: String(data.trackingCode ?? ''),
        itemName: String(data.itemName ?? ''),
        hasItemPhoto: Boolean(data.hasItemPhoto),
        amount: Number(data.amount ?? 0),
        paidAmount: Number(data.paidAmount ?? 0),
        debtType: data.debtType,
        status: data.status,
        dueDate: String(data.dueDate ?? ''),
        note: String(data.note ?? ''),
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
        payments: [],
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchDebtPaymentsFromCloud(
  uid: string,
  debtId: string,
): Promise<PaymentEntry[]> {
  const path = `users/${uid}/debts/${debtId}/payments`;
  try {
    const q = query(
      collection(db, 'users', uid, 'debts', debtId, 'payments'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: uid,
        debtId,
        amount: Number(data.amount ?? 0),
        method: data.method,
        note: String(data.note ?? ''),
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createDebtInCloud(
  uid: string,
  debt: DebtRecord,
): Promise<void> {
  const path = `users/${uid}/debts/${debt.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'debts', debt.id), {
      id: debt.id,
      ownerId: uid,
      customerName: clampStr(debt.customerName, FIELD_LIMITS.customerName),
      customerPhone: clampStr(debt.customerPhone, FIELD_LIMITS.customerPhone),
      address: clampStr(debt.address, FIELD_LIMITS.address),
      trackingCode: clampStr(debt.trackingCode, FIELD_LIMITS.trackingCode),
      itemName: clampStr(debt.itemName || '', FIELD_LIMITS.itemName),
      hasItemPhoto: Boolean(debt.hasItemPhoto),
      amount: Math.round(debt.amount),
      paidAmount: Math.round(debt.paidAmount),
      debtType: debt.debtType,
      status: debt.status,
      dueDate: clampStr(debt.dueDate, FIELD_LIMITS.dueDate),
      note: clampStr(debt.note, FIELD_LIMITS.note),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDebtDetailsInCloud(
  uid: string,
  debt: DebtRecord,
): Promise<void> {
  const path = `users/${uid}/debts/${debt.id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'debts', debt.id),
      {
        customerName: clampStr(debt.customerName, FIELD_LIMITS.customerName),
        customerPhone: clampStr(debt.customerPhone, FIELD_LIMITS.customerPhone),
        address: clampStr(debt.address, FIELD_LIMITS.address),
        trackingCode: clampStr(debt.trackingCode, FIELD_LIMITS.trackingCode),
        itemName: clampStr(debt.itemName || '', FIELD_LIMITS.itemName),
        hasItemPhoto: Boolean(debt.hasItemPhoto),
        amount: Math.round(debt.amount),
        debtType: debt.debtType,
        dueDate: clampStr(debt.dueDate, FIELD_LIMITS.dueDate),
        note: clampStr(debt.note, FIELD_LIMITS.note),
        status: debt.status,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordPaymentInCloud(
  uid: string,
  debtId: string,
  payment: PaymentEntry,
  nextPaidAmount: number,
  nextStatus: DebtRecord['status'],
): Promise<void> {
  const path = `users/${uid}/debts/${debtId}/payments/${payment.id}`;
  try {
    const batch = writeBatch(db);
    const debtRef = doc(db, 'users', uid, 'debts', debtId);
    const paymentRef = doc(db, 'users', uid, 'debts', debtId, 'payments', payment.id);

    batch.set(paymentRef, {
      id: payment.id,
      ownerId: uid,
      debtId,
      amount: Math.round(payment.amount),
      method: payment.method,
      note: clampStr(payment.note, FIELD_LIMITS.paymentNote),
      createdAt: serverTimestamp(),
    });
    batch.update(debtRef, {
      paidAmount: Math.round(nextPaidAmount),
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function reopenDebtInCloud(
  uid: string,
  debtId: string,
  nextPaidAmount: number,
  nextStatus: DebtRecord['status'],
  note: string,
): Promise<void> {
  const path = `users/${uid}/debts/${debtId}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'debts', debtId),
      {
        paidAmount: Math.round(nextPaidAmount),
        status: nextStatus,
        note: clampStr(note, FIELD_LIMITS.note),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDebtInCloud(
  uid: string,
  debtId: string,
): Promise<void> {
  const path = `users/${uid}/debts/${debtId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'debts', debtId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchCodShiftsFromCloud(uid: string): Promise<CodShift[]> {
  const path = `users/${uid}/codShifts`;
  try {
    const q = query(
      collection(db, 'users', uid, 'codShifts'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: uid,
        shiftDate: String(data.shiftDate ?? ''),
        orderCount: Number(data.orderCount ?? 0),
        totalCodDue: Number(data.totalCodDue ?? 0),
        cashCollected: Number(data.cashCollected ?? 0),
        transferCollected: Number(data.transferCollected ?? 0),
        debtOffset: Number(data.debtOffset ?? 0),
        expenses: Number(data.expenses ?? 0),
        difference: Number(data.difference ?? 0),
        note: String(data.note ?? ''),
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCodShiftInCloud(
  uid: string,
  shift: CodShift,
): Promise<void> {
  const path = `users/${uid}/codShifts/${shift.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'codShifts', shift.id), {
      id: shift.id,
      ownerId: uid,
      shiftDate: clampStr(shift.shiftDate, FIELD_LIMITS.shiftDate),
      orderCount: Math.max(0, Math.min(FIELD_LIMITS.maxOrderCount, Math.round(shift.orderCount))),
      totalCodDue: Math.round(shift.totalCodDue),
      cashCollected: Math.round(shift.cashCollected),
      transferCollected: Math.round(shift.transferCollected),
      debtOffset: Math.round(shift.debtOffset),
      expenses: Math.round(shift.expenses),
      difference: Math.round(shift.difference),
      note: clampStr(shift.note, FIELD_LIMITS.note),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCodShiftInCloud(
  uid: string,
  shiftId: string,
): Promise<void> {
  const path = `users/${uid}/codShifts/${shiftId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'codShifts', shiftId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchReturnParcelsFromCloud(
  uid: string,
): Promise<ReturnParcelRecord[]> {
  const path = `users/${uid}/returnParcels`;
  try {
    const q = query(
      collection(db, 'users', uid, 'returnParcels'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: uid,
        trackingCode: String(data.trackingCode ?? ''),
        courierName: String(data.courierName ?? ''),
        customerName: String(data.customerName ?? ''),
        customerPhone: String(data.customerPhone ?? ''),
        videoCategory: data.videoCategory === 'inspection' ? 'inspection' : 'recovery',
        reason: data.reason,
        note: String(data.note ?? ''),
        durationSec: Number(data.durationSec ?? 0),
        videoSizeBytes: Number(data.videoSizeBytes ?? 0),
        videoMimeType: String(data.videoMimeType ?? ''),
        hasLocalVideo: false,
        photoCount: Math.max(0, Math.min(FIELD_LIMITS.maxReturnPhotos, Number(data.photoCount ?? 0))),
        locationLabel: String(data.locationLabel ?? ''),
        fileName: String(data.fileName ?? ''),
        recordedAt: String(data.recordedAt ?? toIsoString(data.createdAt)),
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createReturnParcelInCloud(
  uid: string,
  parcel: ReturnParcelRecord,
): Promise<void> {
  const path = `users/${uid}/returnParcels/${parcel.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'returnParcels', parcel.id), {
      id: parcel.id,
      ownerId: uid,
      trackingCode: clampStr(parcel.trackingCode, FIELD_LIMITS.trackingCode),
      courierName: clampStr(parcel.courierName, FIELD_LIMITS.courierName),
      customerName: clampStr(parcel.customerName, FIELD_LIMITS.customerName),
      customerPhone: clampStr(parcel.customerPhone, FIELD_LIMITS.customerPhone),
      videoCategory: parcel.videoCategory === 'inspection' ? 'inspection' : 'recovery',
      reason: parcel.reason,
      note: clampStr(parcel.note, FIELD_LIMITS.note),
      durationSec: Math.max(0, Math.min(FIELD_LIMITS.maxDurationSec, Math.round(parcel.durationSec))),
      videoSizeBytes: Math.max(0, Math.min(500_000_000, Math.round(parcel.videoSizeBytes))),
      videoMimeType: clampStr(parcel.videoMimeType, 60),
      photoCount: Math.max(0, Math.min(FIELD_LIMITS.maxReturnPhotos, Math.round(parcel.photoCount || 0))),
      locationLabel: clampStr(parcel.locationLabel || '', FIELD_LIMITS.locationLabel),
      fileName: clampStr(parcel.fileName || '', FIELD_LIMITS.fileName),
      recordedAt: clampStr(parcel.recordedAt, 40),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteReturnParcelInCloud(
  uid: string,
  parcelId: string,
): Promise<void> {
  const path = `users/${uid}/returnParcels/${parcelId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'returnParcels', parcelId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchDeliveryZonesFromCloud(
  uid: string,
): Promise<DeliveryZone[]> {
  const path = `users/${uid}/deliveryZones`;
  try {
    const q = query(
      collection(db, 'users', uid, 'deliveryZones'),
      where('ownerId', '==', uid),
      orderBy('sortOrder', 'asc'),
      limit(40),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: uid,
        code: String(data.code ?? 'A'),
        name: String(data.name ?? ''),
        keywords: Array.isArray(data.keywords)
          ? data.keywords.map((k) => String(k || '').trim()).filter(Boolean)
          : [],
        sortOrder: Number(data.sortOrder ?? 0),
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveDeliveryZoneInCloud(
  uid: string,
  zone: DeliveryZone,
): Promise<void> {
  const path = `users/${uid}/deliveryZones/${zone.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'deliveryZones', zone.id), {
      id: zone.id,
      ownerId: uid,
      code: clampStr(zone.code.toUpperCase(), FIELD_LIMITS.zoneCode) || 'A',
      name: clampStr(zone.name, FIELD_LIMITS.zoneName),
      keywords: zone.keywords.slice(0, 30).map((k) => clampStr(k, 40)).filter(Boolean),
      sortOrder: Math.max(0, Math.min(1000, Math.round(zone.sortOrder))),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteDeliveryZoneInCloud(
  uid: string,
  zoneId: string,
): Promise<void> {
  const path = `users/${uid}/deliveryZones/${zoneId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'deliveryZones', zoneId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchGroupedOrdersFromCloud(
  uid: string,
): Promise<GroupedOrder[]> {
  const path = `users/${uid}/groupedOrders`;
  try {
    const q = query(
      collection(db, 'users', uid, 'groupedOrders'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(200),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: uid,
        zoneId: String(data.zoneId ?? ''),
        orderDate: String(data.orderDate ?? ''),
        trackingCode: String(data.trackingCode ?? ''),
        courierName: String(data.courierName ?? ''),
        customerName: String(data.customerName ?? ''),
        customerPhone: String(data.customerPhone ?? ''),
        address: String(data.address ?? ''),
        codAmount: Number(data.codAmount ?? 0),
        status: data.status === 'delivered' ? 'delivered' : 'pending',
        source: data.source || 'manual',
        note: String(data.note ?? ''),
        createdAt: toIsoString(data.createdAt),
        deliveredAt: data.deliveredAt ? String(data.deliveredAt) : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createGroupedOrderInCloud(
  uid: string,
  order: GroupedOrder,
): Promise<void> {
  const path = `users/${uid}/groupedOrders/${order.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'groupedOrders', order.id), {
      id: order.id,
      ownerId: uid,
      zoneId: clampStr(order.zoneId, FIELD_LIMITS.id),
      orderDate: clampStr(order.orderDate, 20),
      trackingCode: clampStr(order.trackingCode, FIELD_LIMITS.trackingCode),
      courierName: clampStr(order.courierName, FIELD_LIMITS.courierName),
      customerName: clampStr(order.customerName, FIELD_LIMITS.customerName),
      customerPhone: clampStr(order.customerPhone, FIELD_LIMITS.customerPhone),
      address: clampStr(order.address, FIELD_LIMITS.address),
      codAmount: Math.max(0, Math.min(FIELD_LIMITS.maxAmount, Math.round(order.codAmount))),
      status: order.status === 'delivered' ? 'delivered' : 'pending',
      source: order.source,
      note: clampStr(order.note, FIELD_LIMITS.note),
      deliveredAt: order.deliveredAt ? clampStr(order.deliveredAt, 40) : '',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateGroupedOrderInCloud(
  uid: string,
  order: GroupedOrder,
): Promise<void> {
  const path = `users/${uid}/groupedOrders/${order.id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'groupedOrders', order.id),
      {
        zoneId: clampStr(order.zoneId, FIELD_LIMITS.id),
        trackingCode: clampStr(order.trackingCode, FIELD_LIMITS.trackingCode),
        courierName: clampStr(order.courierName, FIELD_LIMITS.courierName),
        customerName: clampStr(order.customerName, FIELD_LIMITS.customerName),
        customerPhone: clampStr(order.customerPhone, FIELD_LIMITS.customerPhone),
        address: clampStr(order.address, FIELD_LIMITS.address),
        codAmount: Math.max(0, Math.min(FIELD_LIMITS.maxAmount, Math.round(order.codAmount))),
        status: order.status === 'delivered' ? 'delivered' : 'pending',
        note: clampStr(order.note, FIELD_LIMITS.note),
        deliveredAt: order.deliveredAt ? clampStr(order.deliveredAt, 40) : '',
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGroupedOrderInCloud(
  uid: string,
  orderId: string,
): Promise<void> {
  const path = `users/${uid}/groupedOrders/${orderId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'groupedOrders', orderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
