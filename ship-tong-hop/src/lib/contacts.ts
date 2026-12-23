import { Capacitor, registerPlugin } from '@capacitor/core';

export interface PhoneContact {
  name: string;
  phone: string;
}

interface ShipContactsPlugin {
  loadAll(): Promise<{ contacts: PhoneContact[] }>;
}

const Native = registerPlugin<ShipContactsPlugin>('ShipContacts');

let cache: PhoneContact[] | null = null;
let loading: Promise<PhoneContact[]> | null = null;

export function fold(s: string): string {
  return s
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function digitsOf(s: string): string {
  return s.replace(/\D/g, '').replace(/^84/, '0');
}

export async function loadContacts(): Promise<PhoneContact[]> {
  if (cache) return cache;
  let isNative = false;
  try {
    isNative = Capacitor.isNativePlatform();
  } catch {
    isNative = false;
  }
  if (!isNative) return [];
  if (!loading) {
    loading = Native.loadAll()
      .then((r) => {
        const seen = new Set<string>();
        const out: PhoneContact[] = [];
        for (const c of r.contacts || []) {
          const key = `${fold(c.name)}|${digitsOf(c.phone)}`;
          if (!seen.has(key)) {
            seen.add(key);
            out.push({ name: c.name, phone: digitsOf(c.phone) });
          }
        }
        cache = out;
        return out;
      })
      .catch(() => {
        loading = null;
        return [] as PhoneContact[];
      });
  }
  return loading;
}

export function searchContacts(list: PhoneContact[], query: string, limit = 5): PhoneContact[] {
  const q = fold(query);
  const qd = digitsOf(query);
  if (q.length < 2 && qd.length < 3) return [];
  const out: PhoneContact[] = [];
  for (const c of list) {
    const byName = q.length >= 2 && fold(c.name).includes(q);
    const byPhone = qd.length >= 3 && c.phone.includes(qd);
    if (byName || byPhone) out.push(c);
    if (out.length >= limit) break;
  }
  return out;
}

export function findContactPhone(list: PhoneContact[], name: string): string {
  const f = fold(name);
  const hits = list.filter((c) => fold(c.name) === f);
  return hits.length === 1 ? hits[0].phone : '';
}
