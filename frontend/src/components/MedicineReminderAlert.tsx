import React from 'react';
import type { Medicine } from '../types';
import { motion } from 'framer-motion';
import { Pill, X, Check, Clock, AlertCircle } from 'lucide-react';

interface MedicineReminderAlertProps {
    medicine: Medicine | null;
    onClose: () => void;
    onMarkAsTaken: (id: number) => void;
    onReplay?: () => void;
}

export const MedicineReminderAlert: React.FC<MedicineReminderAlertProps> = ({
    medicine,
    onClose,
    onMarkAsTaken,
    onReplay
}) => {
    if (!medicine) return null;

    return (
        <div className="fixed inset-x-0 top-10 z-[200] flex justify-center px-4 pointer-events-none">
            <motion.div
                initial={{ y: -100, opacity: 0, scale: 0.9 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                exit={{ y: -100, opacity: 0, scale: 0.9 }}
                className="w-full max-w-xl bg-white rounded-[2.5rem] shadow-[0_20px_50px_rgba(0,0,0,0.2)] overflow-hidden pointer-events-auto magic-tile"
            >
                <div className="bg-sapphire-500 p-6 text-white flex justify-between items-center">
                    <div className="flex items-center gap-4">
                        <div className="p-3 bg-white/20 rounded-2xl">
                            <Pill className="w-8 h-8" />
                        </div>
                        <div>
                            <h3 className="text-2xl font-black uppercase tracking-tighter italic">Time for Medication!</h3>
                            <p className="text-sapphire-100 text-sm font-bold flex items-center gap-2 text-white">
                                <Clock className="w-4 h-4" /> Scheduled at {medicine.time}
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 hover:bg-white/10 rounded-full transition-colors"
                    >
                        <X className="w-6 h-6" />
                    </button>
                </div>

                <div className="p-8">
                    <div className="flex items-start gap-6 mb-8">
                        <div className="flex-1">
                            <h4 className="text-4xl font-black text-slate-900 mb-2">{medicine.name}</h4>
                            <div className="flex flex-wrap gap-2">
                                <span className="px-4 py-1.5 bg-slate-100 text-slate-700 rounded-full text-sm font-black uppercase tracking-widest magic-tile">
                                    {medicine.dosage}
                                </span>
                                <span className="px-4 py-1.5 bg-emerald-50 text-emerald-600 rounded-full text-sm font-black uppercase tracking-widest magic-tile">
                                    {medicine.after_meal ? 'After Meal' : 'Before Meal'}
                                </span>
                                {onReplay && (
                                    <button onClick={onReplay} className="px-4 py-1.5 bg-blue-50 text-blue-600 rounded-full text-sm font-black uppercase tracking-widest flex items-center gap-2 hover:bg-blue-100 transition-colors magic-button">
                                        <AlertCircle className="w-4 h-4" /> Replay Voice
                                    </button>
                                )}
                            </div>
                        </div>
                        <div className="w-24 h-24 bg-sapphire-50 rounded-[2rem] flex items-center justify-center magic-tile">
                            <AlertCircle className="w-12 h-12 text-sapphire-500 animate-pulse" />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <button
                            onClick={() => onMarkAsTaken(medicine.id)}
                            className="bg-emerald-500 text-white p-5 rounded-3xl font-black uppercase tracking-widest shadow-lg shadow-emerald-200 hover:scale-[1.05] active:scale-95 transition-all text-lg flex items-center justify-center gap-3 magic-button"
                        >
                            <Check className="w-6 h-6" />
                            Mark as Taken
                        </button>
                        <button
                            onClick={onClose}
                            className="bg-slate-900 text-white p-5 rounded-3xl font-black uppercase tracking-widest shadow-lg shadow-slate-200 hover:scale-[1.02] active:scale-95 transition-all text-lg flex items-center justify-center gap-3 magic-button"
                        >
                            <Clock className="w-6 h-6" />
                            Snooze
                        </button>
                    </div>

                    <p className="mt-6 text-center text-slate-400 font-bold text-xs uppercase tracking-[0.2em]">
                        Your AI Assistant will remind you every 2 minutes until confirmed.
                    </p>
                </div>
            </motion.div>
        </div>
    );
};
