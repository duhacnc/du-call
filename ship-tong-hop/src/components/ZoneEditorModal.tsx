import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react';
import { FIELD_LIMITS, type DeliveryZone } from '../types';
import { createSafeId } from '../utils/ledger';
import { suggestNextZoneCode } from '../utils/orderGrouping';

interface ZoneEditorModalProps {
  open: boolean;
  zones: DeliveryZone[];
  orderCountsByZone: Record<string, number>;
  onClose: () => void;
  onSaveZones: (nextZones: DeliveryZone[]) => void;
}

function parseKeywordsText(raw: string): string[] {
  return raw
    .split(',')
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 20);
}

export function ZoneEditorModal({
  open,
  zones,
  orderCountsByZone,
  onClose,
  onSaveZones,
}: ZoneEditorModalProps) {
  const [draftZones, setDraftZones] = useState<DeliveryZone[]>([]);
  const [keywordTexts, setKeywordTexts] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState('');
  const [newKeywords, setNewKeywords] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!open) return;
    const sorted = [...zones].sort((a, b) => a.sortOrder - b.sortOrder);
    const initialTexts: Record<string, string> = {};
    for (const z of sorted) {
      initialTexts[z.id] = (z.keywords || []).join(', ');
    }
    setDraftZones(sorted);
    setKeywordTexts(initialTexts);
    setNewName('');
    setNewKeywords('');
    setFormError('');
  }, [open, zones]);

  if (!open) return null;

  const handleAddZone = (e: FormEvent) => {
    e.preventDefault();
    const code = suggestNextZoneCode(draftZones);
    const name = newName.trim().slice(0, FIELD_LIMITS.zoneName);
    if (!name) {
      setFormError('Vui lòng nhập tên khu vực (VD: Bản Cọ, Trung Tâm).');
      return;
    }
    const keywords = parseKeywordsText(newKeywords);
    if (!keywords.includes(name.toLowerCase())) {
      keywords.unshift(name.toLowerCase());
    }
    const nextId = createSafeId('zone');
    const next: DeliveryZone = {
      id: nextId,
      ownerId: draftZones[0]?.ownerId || 'local',
      code,
      name,
      keywords: keywords.slice(0, 20),
      sortOrder: draftZones.length + 1,
      createdAt: new Date().toISOString(),
    };
    const updated = [...draftZones, next];
    setDraftZones(updated);
    setKeywordTexts((prev) => ({
      ...prev,
      [nextId]: next.keywords.join(', '),
    }));
    setNewName('');
    setNewKeywords('');
    setFormError('');
  };

  const handleUpdateField = (
    id: string,
    field: 'code' | 'name',
    value: string,
  ) => {
    setDraftZones((prev) =>
      prev.map((z) => {
        if (z.id !== id) return z;
        if (field === 'code') return { ...z, code: value.toUpperCase().slice(0, FIELD_LIMITS.zoneCode) };
        return { ...z, name: value.slice(0, FIELD_LIMITS.zoneName) };
      }),
    );
  };

  const handleUpdateKeywordText = (id: string, value: string) => {
    setKeywordTexts((prev) => ({
      ...prev,
      [id]: value.slice(0, FIELD_LIMITS.zoneKeywords),
    }));
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= draftZones.length) return;
    const copy = [...draftZones];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    setDraftZones(copy.map((z, i) => ({ ...z, sortOrder: i + 1 })));
  };

  const handleDelete = (id: string) => {
    setDraftZones((prev) =>
      prev.filter((z) => z.id !== id).map((z, i) => ({ ...z, sortOrder: i + 1 })),
    );
    setKeywordTexts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleSave = () => {
    const cleaned = draftZones
      .filter((z) => z.name.trim().length > 0)
      .map((z, idx) => {
        const trimmedName = z.name.trim();
        const rawKeywords = keywordTexts[z.id] ?? (z.keywords || []).join(', ');
        return {
          ...z,
          code:
            z.code.trim().toUpperCase().slice(0, FIELD_LIMITS.zoneCode) ||
            suggestNextZoneCode(draftZones.slice(0, idx)),
          name: trimmedName,
          keywords: parseKeywordsText(rawKeywords),
          sortOrder: idx + 1,
        };
      });
    onSaveZones(cleaned);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="zone-editor-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-surface p-5 sm:p-6 border border-line shadow-xl">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line sm:hidden" />
        <div className="flex items-center justify-between mb-4">
          <h2 id="zone-editor-title" className="text-lg font-bold text-ink">
            Sửa khu vực giao hàng
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại sửa khu vực"
            className="flex h-10 w-10 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-muted hover:text-ink cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Add new zone */}
        <form onSubmit={handleAddZone} className="rounded-2xl border border-line bg-canvas p-3.5 space-y-2.5 mb-4">
          <p className="text-xs font-bold text-ink">Thêm khu vực mới</p>
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={FIELD_LIMITS.zoneName}
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="Tên khu (VD: Bản Cọ, Trung Tâm)"
              aria-label="Tên khu vực mới"
              className="flex-1 min-w-0 h-10 rounded-xl border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
            />
            <button
              type="submit"
              className="h-10 inline-flex items-center gap-1 rounded-xl bg-brand px-3 text-xs font-semibold text-white hover:bg-brand-hover shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Thêm
            </button>
          </div>
          <input
            type="text"
            maxLength={FIELD_LIMITS.zoneKeywords}
            value={newKeywords}
            onChange={(e) => setNewKeywords(e.target.value)}
            placeholder="Từ khóa tự gom (cách nhau dấu phẩy, VD: tổ 1, chợ, bản cọ)"
            aria-label="Từ khóa tự động nhận diện khu vực mới"
            className="w-full h-9 rounded-xl border border-line bg-surface px-3 text-xs text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
          />
          {formError && <p className="text-xs font-medium text-danger">{formError}</p>}
        </form>

        {/* Existing zones list */}
        <div className="space-y-2.5 max-h-[42vh] overflow-y-auto pr-0.5">
          {draftZones.length === 0 ? (
            <p className="text-center text-sm text-ink-secondary py-6">
              Chưa có khu vực nào. Hãy thêm khu vực đầu tiên ở trên.
            </p>
          ) : (
            draftZones.map((zone, idx) => {
              const orderCount = orderCountsByZone[zone.id] || 0;
              return (
                <div key={zone.id} className="rounded-2xl border border-line bg-surface p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.zoneName}
                      value={zone.name}
                      onChange={(e) => handleUpdateField(zone.id, 'name', e.target.value)}
                      aria-label={`Tên khu ${zone.name}`}
                      className="flex-1 min-w-0 h-9 rounded-lg border border-line bg-canvas px-2.5 text-sm font-semibold text-ink focus:border-brand focus:bg-surface focus:outline-none"
                    />
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMove(idx, -1)}
                        aria-label={`Đưa khu ${zone.name} lên`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-muted disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draftZones.length - 1}
                        onClick={() => handleMove(idx, 1)}
                        aria-label={`Đưa khu ${zone.name} xuống`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-muted disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(zone.id)}
                        aria-label={`Xóa khu ${zone.name}`}
                        title={orderCount > 0 ? `Khu đang có ${orderCount} đơn` : 'Xóa khu'}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.zoneKeywords}
                    value={keywordTexts[zone.id] ?? ''}
                    onChange={(e) => handleUpdateKeywordText(zone.id, e.target.value)}
                    placeholder="Từ khóa tự nhận diện địa chỉ (VD: tổ 1, chợ, yên định)..."
                    aria-label={`Từ khóa khu ${zone.name}`}
                    className="w-full h-8 rounded-lg border border-line bg-canvas px-2.5 text-xs text-ink-secondary focus:border-brand focus:bg-surface focus:outline-none"
                  />
                  {orderCount > 0 && (
                    <p className="text-[11px] text-ink-muted">
                      Đang có {orderCount} đơn trong khu này.
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="flex gap-2.5 pt-4 mt-2 border-t border-line">
          <button
            type="button"
            onClick={onClose}
            className="h-11 flex-1 rounded-xl border border-line bg-surface text-sm font-semibold text-ink-secondary hover:bg-surface-muted hover:text-ink cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="h-11 flex-[1.6] rounded-xl bg-brand text-sm font-semibold text-white hover:bg-brand-hover cursor-pointer"
          >
            Lưu danh sách khu
          </button>
        </div>
      </div>
    </div>
  );
}
