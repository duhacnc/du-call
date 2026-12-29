import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BookOpen,
  Calculator,
  Cloud,
  Layers,
  Plus,
  ScanLine,
  Settings,
  Video,
} from 'lucide-react';
import mascotAvatar from './assets/images/ship_rider_icon.png';
import {
  auth,
  createCodShiftInCloud,
  createDebtInCloud,
  createGroupedOrderInCloud,
  createReturnParcelInCloud,
  deleteCodShiftInCloud,
  deleteDebtInCloud,
  deleteDeliveryZoneInCloud,
  deleteGroupedOrderInCloud,
  deleteReturnParcelInCloud,
  fetchCodShiftsFromCloud,
  fetchDebtPaymentsFromCloud,
  fetchDebtsFromCloud,
  fetchDeliveryZonesFromCloud,
  fetchGroupedOrdersFromCloud,
  fetchReturnParcelsFromCloud,
  fetchUserSettingsFromCloud,
  recordPaymentInCloud,
  reopenDebtInCloud,
  saveDeliveryZoneInCloud,
  saveUserSettingsToCloud,
  signInWithGoogle,
  signOutUser,
  testConnection,
  updateDebtDetailsInCloud,
  updateGroupedOrderInCloud,
} from './lib/firebase';
import {
  deleteDebtPhoto,
  deleteReturnPhotos,
  deleteReturnVideo,
  saveDebtPhoto,
  saveReturnPhotos,
  saveReturnVideo,
  type StoredReturnPhotoItem,
} from './lib/videoStore';
import {
  createDefaultSettings,
  createSeedCodShifts,
  createSeedDebts,
  createSeedGroupedOrders,
  createSeedReturnParcels,
  createSeedZones,
} from './data/seedData';
import type {
  ActiveTab,
  CodShift,
  DebtRecord,
  DebtType,
  DeliveryZone,
  GroupedOrder,
  PaymentMethod,
  ReturnParcelRecord,
  ReturnReason,
  ReturnVideoCategory,
  ScannedCodeItem,
  UserSettings,
} from './types';
import {
  allocateGroupPayment,
  createSafeId,
  deriveDebtStatus,
  formatVnd,
  getTodayIso,
} from './utils/ledger';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthModal } from './components/AuthModal';
import { LedgerView } from './components/LedgerView';
import { OrderGroupingView } from './components/OrderGroupingView';
import { ReturnParcelsView } from './components/ReturnParcelsView';
import { CodSettlementView } from './components/CodSettlementView';
import { SettingsView } from './components/SettingsView';
import { DebtFormModal } from './components/DebtFormModal';
import { PaymentModal, type PaymentTarget } from './components/PaymentModal';
import { DebtAssistantModal } from './components/DebtAssistantModal';
import { getBubble, takePendingTexts } from './lib/bubble';
import { ReturnVideoModal } from './components/ReturnVideoModal';
import { BarcodeScannerModal } from './components/BarcodeScannerModal';
import {
  ZaloReminderModal,
  type ZaloReminderTarget,
} from './components/ZaloReminderModal';

const STORAGE_KEYS = {
  debts: 'sonoshipper_debts_v1',
  shifts: 'sonoshipper_shifts_v1',
  returns: 'sonoshipper_returns_v1',
  zones: 'sonoshipper_zones_v1',
  groupedOrders: 'sonoshipper_grouped_orders_v1',
  scannedBatch: 'sonoshipper_scanned_batch_v1',
  settings: 'sonoshipper_settings_v1',
};

const NAV_ITEMS: {
  id: ActiveTab;
  label: string;
  shortLabel: string;
  icon: typeof BookOpen;
}[] = [
  { id: 'ledger', label: 'Sổ nợ khách', shortLabel: 'Sổ nợ', icon: BookOpen },
  { id: 'returns', label: 'Video', shortLabel: 'Video', icon: Video },
  { id: 'cod', label: 'Chốt COD ngày', shortLabel: 'Chốt COD', icon: Calculator },
  { id: 'settings', label: 'Cài đặt & QR', shortLabel: 'Cài đặt', icon: Settings },
];

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function ShipperApp() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('ledger');
  const [debts, setDebts] = useState<DebtRecord[]>(() =>
    readLocalJson<DebtRecord[]>(STORAGE_KEYS.debts, createSeedDebts('local')),
  );
  const [shifts, setShifts] = useState<CodShift[]>(() =>
    readLocalJson<CodShift[]>(STORAGE_KEYS.shifts, createSeedCodShifts('local')),
  );
  const [returnParcels, setReturnParcels] = useState<ReturnParcelRecord[]>(() =>
    readLocalJson<ReturnParcelRecord[]>(STORAGE_KEYS.returns, createSeedReturnParcels('local')),
  );
  const [zones, setZones] = useState<DeliveryZone[]>(() =>
    readLocalJson<DeliveryZone[]>(STORAGE_KEYS.zones, createSeedZones('local')),
  );
  const [groupedOrders, setGroupedOrders] = useState<GroupedOrder[]>(() =>
    readLocalJson<GroupedOrder[]>(STORAGE_KEYS.groupedOrders, createSeedGroupedOrders('local')),
  );
  const [scannedBatch, setScannedBatch] = useState<ScannedCodeItem[]>(() =>
    readLocalJson<ScannedCodeItem[]>(STORAGE_KEYS.scannedBatch, []),
  );
  const [settings, setSettings] = useState<UserSettings>(() =>
    readLocalJson<UserSettings>(STORAGE_KEYS.settings, createDefaultSettings('local')),
  );

  // Firebase Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(() =>
    new URLSearchParams(window.location.search).get('login') === '1',
  );
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<string>('');

  // Modals
  const [debtFormOpen, setDebtFormOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<DebtRecord | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<PaymentTarget | null>(null);
  const [zaloTarget, setZaloTarget] = useState<ZaloReminderTarget | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [bubbleTexts, setBubbleTexts] = useState<string[]>([]);

  // Bong bóng nói nổi: câu đã nói ngoài app được đưa vào Trợ lý để xác nhận ghi sổ
  useEffect(() => {
    const pull = async () => {
      const t = await takePendingTexts();
      if (t.length) {
        setActiveTab('ledger');
        setBubbleTexts(t);
        setAssistantOpen(true);
      }
    };
    void pull();
    const sub = getBubble()?.addListener('resume', () => void pull());
    return () => {
      void Promise.resolve(sub).then((h) => h?.remove());
    };
  }, []);
  const [debtPrefill, setDebtPrefill] = useState<{ customerName: string; customerPhone: string; address: string } | null>(null);
  const [returnVideoOpen, setReturnVideoOpen] = useState(false);
  const [returnInitialCode, setReturnInitialCode] = useState('');
  const [activeReturnCategory, setActiveReturnCategory] = useState<ReturnVideoCategory>('recovery');
  const [globalScannerOpen, setGlobalScannerOpen] = useState(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 2800);
  }, []);

  // Persist local cache whenever state changes
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.debts, JSON.stringify(debts));
    } catch {
      // Ignore quota errors in restricted storage environments
    }
  }, [debts]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.shifts, JSON.stringify(shifts));
    } catch {
      // Ignore
    }
  }, [shifts]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.returns, JSON.stringify(returnParcels));
    } catch {
      // Ignore
    }
  }, [returnParcels]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.zones, JSON.stringify(zones));
    } catch {
      // Ignore
    }
  }, [zones]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.groupedOrders, JSON.stringify(groupedOrders));
    } catch {
      // Ignore
    }
  }, [groupedOrders]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.scannedBatch, JSON.stringify(scannedBatch));
    } catch {
      // Ignore
    }
  }, [scannedBatch]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {
      // Ignore
    }
  }, [settings]);

  // Startup connection check & Auth listener
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Pull cloud records when user signs in
  const syncFromCloud = useCallback(
    async (uid: string) => {
      setSyncing(true);
      try {
        const [cloudSettings, cloudDebts, cloudShifts, cloudReturns, cloudZones, cloudGrouped] =
          await Promise.all([
            fetchUserSettingsFromCloud(uid),
            fetchDebtsFromCloud(uid),
            fetchCodShiftsFromCloud(uid),
            fetchReturnParcelsFromCloud(uid),
            fetchDeliveryZonesFromCloud(uid),
            fetchGroupedOrdersFromCloud(uid),
          ]);

        if (cloudSettings) {
          setSettings(cloudSettings);
        }
        if (cloudDebts.length > 0) {
          const withPayments = await Promise.all(
            cloudDebts.slice(0, 20).map(async (d) => ({
              ...d,
              payments: await fetchDebtPaymentsFromCloud(uid, d.id),
            })),
          );
          const merged = [
            ...withPayments,
            ...cloudDebts.slice(20),
          ];
          setDebts(merged);
        }
        if (cloudShifts.length > 0) {
          setShifts(cloudShifts);
        }
        if (cloudReturns.length > 0) {
          setReturnParcels(cloudReturns);
        }
        if (cloudZones.length > 0) {
          setZones(cloudZones);
        }
        if (cloudGrouped.length > 0) {
          setGroupedOrders(cloudGrouped);
        }
      } catch (err) {
        console.error('Cloud sync failed:', err);
        showToast('Chưa đồng bộ được đám mây. Dữ liệu vẫn lưu trên máy.');
      } finally {
        setSyncing(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    if (authReady && user) {
      void syncFromCloud(user.uid);
    }
  }, [authReady, user, syncFromCloud]);

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError('');
    try {
      await signInWithGoogle();
      setAuthModalOpen(false);
      showToast('Đã đăng nhập và bật đồng bộ đám mây.');
    } catch (err) {
      const msg =
        err instanceof Error && err.message.includes('popup-closed')
          ? 'Bạn đã đóng cửa sổ đăng nhập Google.'
          : 'Không thể đăng nhập Google lúc này. Vui lòng thử lại.';
      setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    showToast('Đã đăng xuất. Dữ liệu vẫn giữ trên máy.');
  };

  const handleUploadLocalToCloud = async () => {
    if (!user) return;
    setSyncing(true);
    try {
      await saveUserSettingsToCloud(user.uid, { ...settings, ownerId: user.uid });
      for (const debt of debts.slice(0, 50)) {
        await createDebtInCloud(user.uid, { ...debt, ownerId: user.uid });
      }
      for (const shift of shifts.slice(0, 30)) {
        await createCodShiftInCloud(user.uid, { ...shift, ownerId: user.uid });
      }
      for (const parcel of returnParcels.slice(0, 50)) {
        await createReturnParcelInCloud(user.uid, { ...parcel, ownerId: user.uid });
      }
      showToast('Đã đồng bộ toàn bộ sổ nợ và hàng hoàn lên đám mây.');
    } catch (err) {
      console.error('Upload sync failed:', err);
      showToast('Không thể đồng bộ lên đám mây lúc này.');
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveDebtForm = async (payload: {
    customerName: string;
    customerPhone: string;
    address: string;
    trackingCode: string;
    itemName: string;
    itemPhotoDataUrl: string | null;
    photoChanged: boolean;
    amount: number;
    debtType: DebtType;
    dueDate: string;
    note: string;
  }) => {
    const now = new Date().toISOString();
    const ownerId = user?.uid || 'local';
    const { itemPhotoDataUrl, photoChanged, ...debtFields } = payload;

    if (editingDebt) {
      let hasItemPhoto = Boolean(editingDebt.hasItemPhoto);
      if (photoChanged) {
        if (itemPhotoDataUrl) {
          try {
            await saveDebtPhoto({ id: editingDebt.id, dataUrl: itemPhotoDataUrl, savedAt: now });
            hasItemPhoto = true;
          } catch (err) {
            console.error('Save debt photo failed:', err);
            showToast('Không lưu được ảnh mặt hàng vào máy.');
          }
        } else {
          await deleteDebtPhoto(editingDebt.id);
          hasItemPhoto = false;
        }
      }

      const nextStatus = deriveDebtStatus(debtFields.amount, editingDebt.paidAmount);
      const updated: DebtRecord = {
        ...editingDebt,
        ...debtFields,
        hasItemPhoto,
        status: nextStatus,
        updatedAt: now,
      };
      setDebts((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      setEditingDebt(null);
      if (user) {
        try {
          await updateDebtDetailsInCloud(user.uid, updated);
        } catch (err) {
          console.error(err);
        }
      }
      showToast(`Đã cập nhật khoản nợ của ${updated.customerName}.`);
    } else {
      const id = createSafeId('debt');
      let hasItemPhoto = false;
      if (itemPhotoDataUrl) {
        try {
          await saveDebtPhoto({ id, dataUrl: itemPhotoDataUrl, savedAt: now });
          hasItemPhoto = true;
        } catch (err) {
          console.error('Save debt photo failed:', err);
          showToast('Không lưu được ảnh mặt hàng vào máy.');
        }
      }

      const created: DebtRecord = {
        id,
        ownerId,
        ...debtFields,
        hasItemPhoto,
        paidAmount: 0,
        status: 'unpaid',
        createdAt: now,
        updatedAt: now,
        payments: [],
      };
      setDebts((prev) => [created, ...prev]);
      if (user) {
        try {
          await createDebtInCloud(user.uid, created);
        } catch (err) {
          console.error(err);
        }
      }
      showToast(`Đã ghi nợ ${formatVnd(created.amount)} cho ${created.customerName}.`);
    }
  };

  const handleConfirmPayment = async ({
    target,
    amount,
    method,
    note,
  }: {
    target: PaymentTarget;
    amount: number;
    method: PaymentMethod;
    note: string;
  }) => {
    const now = new Date().toISOString();
    const ownerId = user?.uid || 'local';
    const { allocations, totalApplied, totalRemainingAfter } = allocateGroupPayment(
      target.debts,
      amount,
    );
    if (allocations.length === 0) return;

    const allocMap = new Map(
      allocations.map((a) => {
        const entry = {
          id: createSafeId('pay'),
          ownerId,
          debtId: a.debt.id,
          amount: a.appliedAmount,
          method,
          note: allocations.length > 1 ? [note, 'Trả gộp'].filter(Boolean).join(' · ') : note,
          createdAt: now,
        };
        return [a.debt.id, { ...a, entry }] as const;
      }),
    );

    setDebts((prev) =>
      prev.map((d) => {
        const alloc = allocMap.get(d.id);
        if (!alloc) return d;
        return {
          ...d,
          paidAmount: alloc.nextPaidAmount,
          status: alloc.nextStatus,
          updatedAt: now,
          payments: [alloc.entry, ...(d.payments || [])],
        };
      }),
    );

    if (user) {
      for (const alloc of allocMap.values()) {
        try {
          await recordPaymentInCloud(
            user.uid,
            alloc.debt.id,
            alloc.entry,
            alloc.nextPaidAmount,
            alloc.nextStatus,
          );
        } catch (err) {
          console.error(err);
        }
      }
    }

    showToast(
      totalRemainingAfter === 0
        ? `Đã thu đủ ${formatVnd(totalApplied)} từ ${target.customerName}.`
        : `Đã thu ${formatVnd(totalApplied)} từ ${target.customerName} (còn nợ ${formatVnd(totalRemainingAfter)}).`,
    );
  };

  const handleReopenDebt = async (debt: DebtRecord) => {
    const now = new Date().toISOString();
    const nextNote = debt.note ? `${debt.note} (Mở lại sổ)` : 'Mở lại sổ kiểm tra';
    setDebts((prev) =>
      prev.map((d) =>
        d.id === debt.id
          ? {
              ...d,
              paidAmount: 0,
              status: 'unpaid',
              note: nextNote,
              updatedAt: now,
            }
          : d,
      ),
    );
    if (user) {
      try {
        await reopenDebtInCloud(user.uid, debt.id, 0, 'unpaid', nextNote);
      } catch (err) {
        console.error(err);
      }
    }
    showToast(`Đã mở lại khoản nợ của ${debt.customerName}.`);
  };

  const handleDeleteDebt = async (debt: DebtRecord) => {
    setDebts((prev) => prev.filter((d) => d.id !== debt.id));
    if (debt.hasItemPhoto) {
      await deleteDebtPhoto(debt.id);
    }
    if (user) {
      try {
        await deleteDebtInCloud(user.uid, debt.id);
      } catch (err) {
        console.error(err);
      }
    }
    showToast(`Đã xóa khoản nợ của ${debt.customerName}.`);
  };

  const handleSaveShift = async (
    input: Omit<CodShift, 'id' | 'ownerId' | 'createdAt'>,
  ) => {
    const created: CodShift = {
      id: createSafeId('shift'),
      ownerId: user?.uid || 'local',
      ...input,
      createdAt: new Date().toISOString(),
    };
    setShifts((prev) => [created, ...prev]);
    if (user) {
      try {
        await createCodShiftInCloud(user.uid, created);
      } catch (err) {
        console.error(err);
      }
    }
    showToast('Đã lưu biên bản chốt ca COD.');
  };

  const handleDeleteShift = (shiftId: string) => {
    setShifts((prev) => prev.filter((s) => s.id !== shiftId));
    if (user) {
      void deleteCodShiftInCloud(user.uid, shiftId).catch(console.error);
    }
    showToast('Đã xóa ca chốt.');
  };

  const handleSaveSettings = async (next: UserSettings) => {
    setSettings(next);
    if (user) {
      try {
        await saveUserSettingsToCloud(user.uid, { ...next, ownerId: user.uid });
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleImportBackup = async (data: {
    debts: DebtRecord[];
    shifts: CodShift[];
    settings?: UserSettings;
  }) => {
    setDebts(data.debts);
    setShifts(data.shifts);
    if (data.settings) setSettings(data.settings);
  };

  const handleSaveReturnParcel = async (payload: {
    trackingCode: string;
    courierName: string;
    customerName: string;
    customerPhone: string;
    videoCategory: ReturnVideoCategory;
    reason: ReturnReason;
    note: string;
    durationSec: number;
    videoBlob: Blob | null;
    videoMimeType: string;
    thumbnailDataUrl: string;
    photos: StoredReturnPhotoItem[];
    locationLabel: string;
    fileName: string;
    recordedAt: string;
  }) => {
    const id = createSafeId('ret');
    const now = new Date().toISOString();
    const hasLocalVideo = Boolean(payload.videoBlob && payload.videoBlob.size > 0);
    const photoCount = payload.photos?.length || 0;

    if (payload.videoBlob && hasLocalVideo) {
      try {
        await saveReturnVideo({
          id,
          blob: payload.videoBlob,
          mimeType: payload.videoMimeType || 'video/webm',
          thumbnailDataUrl: payload.thumbnailDataUrl,
          savedAt: now,
        });
      } catch (err) {
        console.error('Save video to IndexedDB failed:', err);
        showToast('Không lưu được file video gốc, chỉ lưu biên bản mã đơn.');
      }
    }

    if (photoCount > 0) {
      try {
        await saveReturnPhotos({
          id,
          photos: payload.photos,
          savedAt: now,
        });
      } catch (err) {
        console.error('Save return photos failed:', err);
        showToast('Không lưu được ảnh chụp kèm đơn vào bộ nhớ máy.');
      }
    }

    const record: ReturnParcelRecord = {
      id,
      ownerId: user?.uid || 'local',
      trackingCode: payload.trackingCode,
      courierName: payload.courierName,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      videoCategory: payload.videoCategory,
      reason: payload.reason,
      note: payload.note,
      durationSec: payload.durationSec,
      videoSizeBytes: payload.videoBlob?.size || 0,
      videoMimeType: payload.videoMimeType || '',
      hasLocalVideo,
      photoCount,
      locationLabel: payload.locationLabel,
      fileName: payload.fileName,
      recordedAt: payload.recordedAt,
      createdAt: now,
    };

    setReturnParcels((prev) => [record, ...prev]);
    setActiveReturnCategory(payload.videoCategory);

    if (user) {
      try {
        await createReturnParcelInCloud(user.uid, record);
      } catch (err) {
        console.error(err);
      }
    }

    showToast(
      hasLocalVideo && photoCount > 0
        ? `Đã lưu video và ${photoCount} ảnh đơn ${record.trackingCode}.`
        : hasLocalVideo
          ? `Đã lưu video hàng hoàn ${record.trackingCode}.`
          : photoCount > 0
            ? `Đã lưu ${photoCount} ảnh đơn ${record.trackingCode}.`
            : `Đã lưu biên bản hoàn ${record.trackingCode}.`,
    );
  };

  const handleDeleteReturnParcel = async (parcel: ReturnParcelRecord) => {
    setReturnParcels((prev) => prev.filter((p) => p.id !== parcel.id));
    if (parcel.hasLocalVideo) {
      await deleteReturnVideo(parcel.id);
    }
    if ((parcel.photoCount || 0) > 0) {
      await deleteReturnPhotos(parcel.id);
    }
    if (user) {
      try {
        await deleteReturnParcelInCloud(user.uid, parcel.id);
      } catch (err) {
        console.error(err);
      }
    }
    showToast(`Đã xóa kiện hoàn ${parcel.trackingCode}.`);
  };

  const handleSaveZones = (nextZones: DeliveryZone[]) => {
    const ownerId = user?.uid || 'local';
    const removedIds = zones
      .filter((old) => !nextZones.some((n) => n.id === old.id))
      .map((z) => z.id);
    const normalized = nextZones.map((z, idx) => ({
      ...z,
      ownerId,
      sortOrder: idx + 1,
    }));
    setZones(normalized);
    if (user) {
      for (const z of normalized) {
        void saveDeliveryZoneInCloud(user.uid, z).catch(console.error);
      }
      for (const id of removedIds) {
        void deleteDeliveryZoneInCloud(user.uid, id).catch(console.error);
      }
    }
    showToast(`Đã lưu ${normalized.length} khu vực giao hàng.`);
  };

  const handleAddGroupedOrders = (newOrders: GroupedOrder[]) => {
    const ownerId = user?.uid || 'local';
    const stamped = newOrders.map((o) => ({ ...o, ownerId }));
    setGroupedOrders((prev) => [...stamped, ...prev]);
    if (user) {
      for (const o of stamped) {
        void createGroupedOrderInCloud(user.uid, o).catch(console.error);
      }
    }
    showToast(`Đã gom thêm ${stamped.length} đơn vào các khu vực.`);
  };

  const handleToggleGroupedOrderStatus = (order: GroupedOrder) => {
    const nextStatus = order.status === 'delivered' ? 'pending' : 'delivered';
    const updated: GroupedOrder = {
      ...order,
      status: nextStatus,
      deliveredAt: nextStatus === 'delivered' ? new Date().toISOString() : undefined,
    };
    setGroupedOrders((prev) => prev.map((o) => (o.id === order.id ? updated : o)));
    if (user) {
      void updateGroupedOrderInCloud(user.uid, updated).catch(console.error);
    }
  };

  const handleMoveGroupedOrderZone = (orderId: string, nextZoneId: string) => {
    const target = groupedOrders.find((o) => o.id === orderId);
    if (!target) return;
    const updated: GroupedOrder = { ...target, zoneId: nextZoneId };
    setGroupedOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
    if (user) {
      void updateGroupedOrderInCloud(user.uid, updated).catch(console.error);
    }
    const zName = zones.find((z) => z.id === nextZoneId)?.name || 'khu mới';
    showToast(`Đã chuyển đơn sang khu ${zName}.`);
  };

  const handleDeleteGroupedOrder = (order: GroupedOrder) => {
    setGroupedOrders((prev) => prev.filter((o) => o.id !== order.id));
    if (user) {
      void deleteGroupedOrderInCloud(user.uid, order.id).catch(console.error);
    }
    showToast(`Đã xóa đơn ${order.trackingCode || order.customerName}.`);
  };

  const handleClearTodayGroupedOrders = () => {
    const oldOrders = groupedOrders;
    setGroupedOrders([]);
    if (user) {
      for (const o of oldOrders) {
        void deleteGroupedOrderInCloud(user.uid, o.id).catch(console.error);
      }
    }
    showToast('Đã xóa toàn bộ đơn gom hôm nay.');
  };

  const handlePushGroupedOrderToDebt = (order: GroupedOrder) => {
    const now = new Date().toISOString();
    const id = createSafeId('debt');
    const created: DebtRecord = {
      id,
      ownerId: user?.uid || 'local',
      customerName: order.customerName || 'Khách lẻ',
      customerPhone: order.customerPhone || '',
      address: order.address || '',
      trackingCode: order.trackingCode || '',
      itemName: order.courierName ? `Đơn ${order.courierName}` : 'Đơn hàng giao ngày',
      amount: Math.max(1000, Math.round(order.codAmount)),
      paidAmount: 0,
      debtType: 'cod',
      status: 'unpaid',
      dueDate: getTodayIso(),
      note: `Chuyển từ Gom đơn (${zones.find((z) => z.id === order.zoneId)?.name || ''})`.trim(),
      createdAt: now,
      updatedAt: now,
      payments: [],
    };
    setDebts((prev) => [created, ...prev]);
    if (user) {
      void createDebtInCloud(user.uid, created).catch(console.error);
    }
    setActiveTab('ledger');
    showToast(`Đã ghi nợ ${formatVnd(created.amount)} cho ${created.customerName}.`);
  };

  const handleGlobalBarcodeDetected = (code: string) => {
    const matchedDebt = debts.find(
      (d) =>
        d.trackingCode.toUpperCase() === code.toUpperCase() &&
        d.status !== 'paid',
    );
    if (matchedDebt) {
      setActiveTab('ledger');
      setPaymentTarget({
        kind: 'single',
        customerName: matchedDebt.customerName,
        customerPhone: matchedDebt.customerPhone,
        debts: [matchedDebt],
      });
      showToast(`Tìm thấy khoản nợ đơn ${code} — ${matchedDebt.customerName}.`);
      return;
    }
    setActiveTab('returns');
    setReturnInitialCode(code);
    setReturnVideoOpen(true);
    showToast(`Đã quét mã ${code}.`);
  };

  const activeNavItem = NAV_ITEMS.find((item) => item.id === activeTab);
  const activePageTitle = activeNavItem?.label || 'Ship Tổng Hợp';
  const activePageShortTitle = activeNavItem?.shortLabel || 'Ship Tổng Hợp';

  const openCount = debts.filter((d) => d.status !== 'paid').length;

  return (
    <div className="min-h-screen bg-canvas text-ink flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-surface border-r border-line">
        <div className="flex items-center gap-3 px-5 h-16 border-b border-line">
          <div className="h-9 w-9 rounded-xl overflow-hidden shrink-0 bg-canvas">
            <img
              src={mascotAvatar}
              alt="Ship Tổng Hợp"
              className="h-full w-full object-cover"
              referrerPolicy="no-referrer"
            />
          </div>
          <span className="text-base font-extrabold text-brand tracking-tight whitespace-nowrap shrink-0">
            Ship Tổng Hợp
          </span>
        </div>

        <nav aria-label="Điều hướng chính" className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 h-11 rounded-xl px-3.5 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-brand-soft text-brand'
                    : 'text-ink-secondary hover:bg-canvas hover:text-ink'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4.5 w-4.5 shrink-0" />
                  {item.label}
                </span>
                {item.id === 'ledger' && openCount > 0 && (
                  <span className="font-mono text-xs tabular-nums">{openCount}</span>
                )}
                {item.id === 'gomdon' && groupedOrders.filter((o) => o.status === 'pending').length > 0 && (
                  <span className="font-mono text-xs tabular-nums">
                    {groupedOrders.filter((o) => o.status === 'pending').length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-line">
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="w-full flex items-center gap-2.5 rounded-xl bg-canvas border border-line px-3.5 py-2.5 text-left text-xs hover:bg-surface-muted transition-colors cursor-pointer"
          >
            <Cloud className={`h-4 w-4 shrink-0 ${user ? 'text-ok' : 'text-ink-muted'}`} />
            <div className="min-w-0">
              <p className="font-semibold text-ink truncate">
                {user ? user.email : 'Lưu trên máy này'}
              </p>
              <p className="text-ink-muted truncate">
                {user ? (syncing ? 'Đang đồng bộ...' : 'Đã đồng bộ đám mây') : 'Đăng nhập Google để sao lưu'}
              </p>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 bg-surface/95 backdrop-blur-sm border-b border-line flex items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl overflow-hidden shrink-0 lg:hidden bg-canvas">
              <img
                src={mascotAvatar}
                alt="Ship Tổng Hợp"
                className="h-full w-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <h1 className="text-base sm:text-lg font-extrabold text-brand truncate">
              Ship Tổng Hợp
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setGlobalScannerOpen(true)}
              aria-label="Quét mã vận đơn"
              className="h-10 inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs sm:text-sm font-semibold text-ink hover:bg-canvas transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ScanLine className="h-4 w-4 text-brand shrink-0" />
              <span className="hidden sm:inline">Quét mã</span>
            </button>

            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              aria-label="Mở tài khoản đồng bộ"
              className="lg:hidden flex h-10 w-10 items-center justify-center rounded-xl text-ink-secondary hover:bg-canvas transition-colors cursor-pointer"
            >
              <Cloud className={`h-5 w-5 ${user ? 'text-ok' : 'text-ink-muted'}`} />
            </button>

            <button
              type="button"
              onClick={() => {
                if (activeTab === 'returns') {
                  setReturnInitialCode('');
                  setReturnVideoOpen(true);
                } else {
                  setEditingDebt(null);
                  setDebtFormOpen(true);
                }
              }}
              className="h-10 inline-flex items-center gap-1.5 rounded-xl bg-brand px-3.5 sm:px-4 text-xs sm:text-sm font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {activeTab === 'returns' ? (
                <>
                  <Video className="h-4 w-4 shrink-0" />
                  <span className="hidden sm:inline">Quay hàng hoàn</span>
                  <span className="sm:hidden">Quay</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4 shrink-0" />
                  <span className="hidden sm:inline">Ghi nợ mới</span>
                  <span className="sm:hidden">Ghi nợ</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-10">
          {activeTab === 'ledger' && (
            <LedgerView
              debts={debts}
              onOpenAssistant={() => setAssistantOpen(true)}
              onAddForCustomer={(c) => {
                setEditingDebt(null);
                setDebtPrefill(c);
                setDebtFormOpen(true);
              }}
              onAddNew={() => {
                setDebtPrefill(null);
                setEditingDebt(null);
                setDebtFormOpen(true);
              }}
              onEdit={(debt) => {
                setEditingDebt(debt);
                setDebtFormOpen(true);
              }}
              onCollect={(target) => setPaymentTarget(target)}
              onReopen={(debt) => void handleReopenDebt(debt)}
              onDelete={(debt) => void handleDeleteDebt(debt)}
              onRemindZalo={(target) => setZaloTarget(target)}
            />
          )}

          {activeTab === 'returns' && (
            <ReturnParcelsView
              parcels={returnParcels}
              activeCategory={activeReturnCategory}
              onCategoryChange={setActiveReturnCategory}
              onRecordNew={(code, category) => {
                setReturnInitialCode(code || '');
                if (category) setActiveReturnCategory(category);
                setReturnVideoOpen(true);
              }}
              onQuickScan={() => setGlobalScannerOpen(true)}
              onDelete={(parcel) => void handleDeleteReturnParcel(parcel)}
              onNotify={showToast}
            />
          )}

          {activeTab === 'cod' && (
            <CodSettlementView
              debts={debts}
              shifts={shifts}
              onSaveShift={handleSaveShift}
              onDeleteShift={handleDeleteShift}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              debts={debts}
              shifts={shifts}
              user={user}
              syncing={syncing}
              onSaveSettings={handleSaveSettings}
              onOpenAuth={() => setAuthModalOpen(true)}
              onSignOut={handleSignOut}
              onUploadLocalToCloud={handleUploadLocalToCloud}
              onImportBackup={handleImportBackup}
              onLoadSampleData={() => {
                const owner = user?.uid || 'local';
                setDebts(createSeedDebts(owner));
                setShifts(createSeedCodShifts(owner));
                showToast('Đã nạp lại dữ liệu mẫu.');
              }}
              onClearAllData={() => {
                setDebts([]);
                setShifts([]);
                showToast('Đã xóa toàn bộ sổ nợ trên máy.');
              }}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (5 tabs) */}
      <nav
        aria-label="Thanh điều hướng di động"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-surface/95 backdrop-blur-md border-t border-line grid grid-cols-5 items-center px-1"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 h-12 rounded-xl text-[10px] font-semibold transition-colors cursor-pointer ${
                active ? 'text-brand' : 'text-ink-secondary'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="whitespace-nowrap">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onGoogleSignIn={handleGoogleSignIn}
        loading={authLoading}
        error={authError}
      />

      <DebtFormModal
        open={debtFormOpen}
        editingDebt={editingDebt}
        prefill={debtPrefill}
        onClose={() => {
          setDebtFormOpen(false);
          setEditingDebt(null);
          setDebtPrefill(null);
        }}
        onSubmit={handleSaveDebtForm}
      />

      <DebtAssistantModal
        open={assistantOpen}
        incomingTexts={bubbleTexts}
        onIncomingHandled={() => setBubbleTexts([])}
        debts={debts}
        onClose={() => setAssistantOpen(false)}
        onCreateDebt={(c) =>
          handleSaveDebtForm({
            customerName: c.customerName,
            customerPhone: c.customerPhone,
            address: '',
            trackingCode: '',
            itemName: '',
            itemPhotoDataUrl: null,
            photoChanged: false,
            amount: c.amount,
            debtType: c.debtType,
            dueDate: '',
            note: c.note,
          })
        }
        onCollect={(c) =>
          handleConfirmPayment({
            target: { kind: 'group', customerName: c.customerName, customerPhone: c.customerPhone, debts: c.debts },
            amount: c.amount,
            method: 'cash',
            note: c.note,
          })
        }
      />

      <PaymentModal
        target={paymentTarget}
        onClose={() => setPaymentTarget(null)}
        onConfirmPayment={handleConfirmPayment}
      />

      <ZaloReminderModal
        target={zaloTarget}
        settings={settings}
        onClose={() => setZaloTarget(null)}
      />

      <ReturnVideoModal
        open={returnVideoOpen}
        initialTrackingCode={returnInitialCode}
        initialCategory={activeReturnCategory}
        onClose={() => setReturnVideoOpen(false)}
        onSave={handleSaveReturnParcel}
      />

      <BarcodeScannerModal
        open={globalScannerOpen}
        mode="batch"
        title="Quét mã vận đơn (QR & mã vạch)"
        batchItems={scannedBatch}
        onBatchChange={setScannedBatch}
        onUseCode={handleGlobalBarcodeDetected}
        onClose={() => setGlobalScannerOpen(false)}
        onDetected={handleGlobalBarcodeDetected}
      />

      {/* Lightweight Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 lg:top-20 right-4 lg:right-8 z-50 rounded-xl bg-ink px-4 py-2.5 text-xs font-semibold text-white shadow-lg max-w-[90vw] truncate"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ShipperApp />
    </ErrorBoundary>
  );
}
