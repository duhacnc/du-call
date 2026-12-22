/**
 * Lightweight IndexedDB store for return parcel video blobs and thumbnail posters.
 * Video files are kept locally on-device so localStorage and Firestore stay fast and tiny.
 */

const DB_NAME = 'sonoshipper_media_v1';
const DB_VERSION = 3;
const STORE_NAME = 'return_videos';
const PHOTO_STORE_NAME = 'debt_photos';
const RETURN_PHOTOS_STORE_NAME = 'return_photos';

export interface StoredReturnVideo {
  id: string;
  blob: Blob;
  mimeType: string;
  thumbnailDataUrl: string;
  savedAt: string;
}

export interface StoredReturnPhotoItem {
  id: string;
  dataUrl: string;
  fileName: string;
  takenAt: string;
}

export interface StoredReturnPhotos {
  id: string; // parcel id
  photos: StoredReturnPhotoItem[];
  savedAt: string;
}

export interface StoredDebtPhoto {
  id: string;
  dataUrl: string;
  savedAt: string;
}

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Trình duyệt không hỗ trợ lưu video cục bộ (IndexedDB).'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(PHOTO_STORE_NAME)) {
        db.createObjectStore(PHOTO_STORE_NAME, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(RETURN_PHOTOS_STORE_NAME)) {
        db.createObjectStore(RETURN_PHOTOS_STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Không thể mở bộ nhớ video.'));
  });
}

export async function saveReturnVideo(entry: StoredReturnVideo): Promise<void> {
  const db = await openMediaDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(entry);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Không thể lưu video vào bộ nhớ máy.'));
    };
  });
}

export async function getReturnVideo(id: string): Promise<StoredReturnVideo | null> {
  try {
    const db = await openMediaDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as StoredReturnVideo | undefined) || null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return null;
  }
}

export async function deleteReturnVideo(id: string): Promise<void> {
  try {
    const db = await openMediaDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Ignore storage cleanup failures
  }
}

export async function saveDebtPhoto(entry: StoredDebtPhoto): Promise<void> {
  const db = await openMediaDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PHOTO_STORE_NAME, 'readwrite');
    tx.objectStore(PHOTO_STORE_NAME).put(entry);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Không thể lưu ảnh mặt hàng vào bộ nhớ máy.'));
    };
  });
}

export async function getDebtPhoto(id: string): Promise<StoredDebtPhoto | null> {
  try {
    const db = await openMediaDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(PHOTO_STORE_NAME, 'readonly');
      const req = tx.objectStore(PHOTO_STORE_NAME).get(id);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as StoredDebtPhoto | undefined) || null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return null;
  }
}

export async function deleteDebtPhoto(id: string): Promise<void> {
  try {
    const db = await openMediaDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(PHOTO_STORE_NAME, 'readwrite');
      tx.objectStore(PHOTO_STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Ignore photo cleanup failures
  }
}

export async function saveReturnPhotos(entry: StoredReturnPhotos): Promise<void> {
  const db = await openMediaDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(RETURN_PHOTOS_STORE_NAME, 'readwrite');
    tx.objectStore(RETURN_PHOTOS_STORE_NAME).put(entry);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Không thể lưu ảnh chụp kèm đơn hàng.'));
    };
  });
}

export async function getReturnPhotos(id: string): Promise<StoredReturnPhotoItem[]> {
  try {
    const db = await openMediaDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(RETURN_PHOTOS_STORE_NAME, 'readonly');
      const req = tx.objectStore(RETURN_PHOTOS_STORE_NAME).get(id);
      req.onsuccess = () => {
        db.close();
        const result = req.result as StoredReturnPhotos | undefined;
        resolve(result?.photos || []);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return [];
  }
}

export async function deleteReturnPhotos(id: string): Promise<void> {
  try {
    const db = await openMediaDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(RETURN_PHOTOS_STORE_NAME, 'readwrite');
      tx.objectStore(RETURN_PHOTOS_STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Ignore photo cleanup failures
  }
}

export async function capturePosterFromVideoBlob(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = url;

    const cleanup = () => {
      URL.revokeObjectURL(url);
    };

    const timer = window.setTimeout(() => {
      cleanup();
      resolve('');
    }, 3000);

    video.onloadeddata = () => {
      try {
        video.currentTime = Math.min(0.2, (video.duration || 0) / 2);
      } catch {
        // Fallback immediately
      }
    };

    video.onseeked = () => {
      try {
        const w = Math.min(360, video.videoWidth || 360);
        const ratio = (video.videoHeight || 640) / (video.videoWidth || 360);
        const h = Math.round(w * ratio);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
          window.clearTimeout(timer);
          cleanup();
          resolve(dataUrl);
          return;
        }
      } catch {
        // Ignore
      }
      window.clearTimeout(timer);
      cleanup();
      resolve('');
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      resolve('');
    };
  });
}
