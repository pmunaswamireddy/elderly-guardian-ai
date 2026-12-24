import React, { useState } from 'react';
import { Upload, Check, Trash2, X, AlertCircle, Clock } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { cn } from '../utils/cn';
import type { OcrPrescriptionResponse, ReviewableOcrMedication } from '../types';

interface PrescriptionUploaderProps {
  userId: number;
  onSuccess?: () => void;
  speak?: (text: string) => void;
}

function extractTime(rawTiming: unknown): string {
  if (typeof rawTiming !== 'string') return '09:00';
  const match = rawTiming.match(/\b(\d{1,2}):(\d{2})\s*(am|pm)?\b/i);
  if (!match) return '09:00';
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const ampm = match[3]?.toLowerCase();
  if (ampm === 'pm' && hour < 12) hour += 12;
  if (ampm === 'am' && hour === 12) hour = 0;
  if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  }
  return '09:00';
}

function detectAfterMeal(rawTiming: unknown): boolean {
  if (typeof rawTiming !== 'string') return false;
  return /after/i.test(rawTiming);
}

const PrescriptionUploader: React.FC<PrescriptionUploaderProps> = ({
  userId,
  onSuccess,
  speak,
}) => {
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [pendingMeds, setPendingMeds] = useState<ReviewableOcrMedication[]>([]);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setError(null);
    setSuccessMessage(null);
    setPendingMeds([]);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const data = await apiFetch<OcrPrescriptionResponse>('/ocr/prescription', {
        method: 'POST',
        body: formData,
      });

      const extracted = Array.isArray(data.medications) ? data.medications : [];
      if (extracted.length === 0) {
        setError('No medications could be clearly read from this image. Please try a clearer photo or add them manually.');
        return;
      }

      const reviewList: ReviewableOcrMedication[] = extracted
        .filter((med) => med && typeof med.name === 'string' && med.name.trim().length > 0)
        .map((med, idx) => ({
          id: `${Date.now()}-${idx}`,
          name: med.name.trim(),
          dosage: typeof med.dosage === 'string' ? med.dosage.trim() : '',
          time: extractTime(med.timing),
          after_meal: detectAfterMeal(med.timing),
          timing: typeof med.timing === 'string' ? med.timing : '',
        }));

      if (reviewList.length === 0) {
        setError('No valid medications detected. Please try again or add them manually.');
        return;
      }

      setPendingMeds(reviewList);
      speak?.(
        `I found ${reviewList.length} medication${reviewList.length > 1 ? 's' : ''}. Please review and confirm them before saving.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Prescription parsing failed. Please try a clearer image.';
      setError(msg);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const updatePendingMed = <K extends keyof ReviewableOcrMedication>(
    id: string,
    field: K,
    value: ReviewableOcrMedication[K],
  ) => {
    setPendingMeds((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item)),
    );
  };

  const removePendingMed = (id: string) => {
    setPendingMeds((prev) => prev.filter((item) => item.id !== id));
  };

  const handleConfirmSave = async () => {
    const validMeds = pendingMeds.filter((m) => m.name.trim().length > 0 && m.dosage.trim().length > 0);
    if (validMeds.length === 0) {
      setError('Each medication needs at least a name and dosage before saving.');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      for (const med of validMeds) {
        await apiFetch('/medicines', {
          method: 'POST',
          json: {
            name: med.name.trim(),
            dosage: med.dosage.trim(),
            time: med.time || '09:00',
            after_meal: med.after_meal,
            frequency: 'daily',
            user_id: userId,
          },
        });
      }
      setPendingMeds([]);
      setSuccessMessage(`Saved ${validMeds.length} reviewed medication${validMeds.length > 1 ? 's' : ''} to your schedule.`);
      speak?.(`Saved ${validMeds.length} medication${validMeds.length > 1 ? 's' : ''} to your schedule.`);
      onSuccess?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save reviewed medications.';
      setError(msg);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        className="hidden"
        accept="image/*"
      />

      <div
        role="button"
        tabIndex={0}
        onClick={() => !isUploading && fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isUploading) {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        className="glass-card p-10 border-2 border-dashed border-sapphire-200 flex flex-col items-center justify-center cursor-pointer hover:border-sapphire-400 transition-all group"
      >
        <div className="p-4 bg-sapphire-50 rounded-full group-hover:scale-110 transition-transform">
          <Upload className={cn('w-10 h-10 text-sapphire-500', isUploading && 'animate-spin')} />
        </div>
        <h3 className="text-xl font-bold mt-4">
          {isUploading ? 'Scanning Prescription...' : 'Upload Prescription'}
        </h3>
        <p className="text-slate-600 text-center mt-2">
          Our AI extracts medications for you to review and confirm before saving.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-2xl text-sm font-semibold flex items-center gap-3"
        >
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-2xl text-sm font-semibold flex items-center gap-3"
        >
          <Check className="w-5 h-5 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {pendingMeds.length > 0 && (
        <div className="bg-white border-2 border-sapphire-200 rounded-3xl p-6 shadow-xl space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h4 className="text-lg font-black text-slate-900">
                Review Extracted Medications
              </h4>
              <p className="text-sm text-slate-600">
                Verify names, dosages, and times against your physical prescription before saving.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPendingMeds([])}
              aria-label="Discard scanned medications"
              className="p-2 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-3">
            {pendingMeds.map((med) => (
              <div
                key={med.id}
                className="p-4 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
              >
                <div className="md:col-span-4">
                  <label className="text-[11px] font-bold uppercase text-slate-500">Name</label>
                  <input
                    type="text"
                    value={med.name}
                    onChange={(e) => updatePendingMed(med.id, 'name', e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-white border border-slate-200 rounded-xl font-semibold text-slate-900"
                    placeholder="Medicine name"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="text-[11px] font-bold uppercase text-slate-500">Dosage</label>
                  <input
                    type="text"
                    value={med.dosage}
                    onChange={(e) => updatePendingMed(med.id, 'dosage', e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-white border border-slate-200 rounded-xl font-semibold text-slate-900"
                    placeholder="e.g. 500mg"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="text-[11px] font-bold uppercase text-slate-500 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Time
                  </label>
                  <input
                    type="time"
                    value={med.time}
                    onChange={(e) => updatePendingMed(med.id, 'time', e.target.value)}
                    className="w-full mt-1 px-3 py-2 bg-white border border-slate-200 rounded-xl font-semibold text-slate-900"
                  />
                </div>
                <div className="md:col-span-2 flex items-center gap-2 pt-4 md:pt-5">
                  <input
                    id={`after-meal-${med.id}`}
                    type="checkbox"
                    checked={med.after_meal}
                    onChange={(e) => updatePendingMed(med.id, 'after_meal', e.target.checked)}
                    className="w-4 h-4 rounded text-sapphire-600"
                  />
                  <label htmlFor={`after-meal-${med.id}`} className="text-sm font-medium text-slate-700">
                    After meal
                  </label>
                </div>
                <div className="md:col-span-1 flex justify-end pt-4 md:pt-5">
                  <button
                    type="button"
                    onClick={() => removePendingMed(med.id)}
                    aria-label={`Remove ${med.name}`}
                    className="p-2 text-red-500 hover:bg-red-50 rounded-xl"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setPendingMeds([])}
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-bold hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmSave}
              disabled={isSaving}
              className="px-6 py-2.5 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-700 shadow-lg flex items-center gap-2 disabled:opacity-50"
            >
              <Check className="w-5 h-5" />
              {isSaving ? 'Saving...' : `Confirm & Save (${pendingMeds.length})`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default PrescriptionUploader;
