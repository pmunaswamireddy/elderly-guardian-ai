import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, CheckCircle, User, Clock, Calendar, MessageSquare, Plus, ArrowLeft } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { Appointment, AppointmentsListResponse, SpeechRecognitionEventLike, VoiceParseResponse, WindowWithBrowserAPIs } from '../types';

interface VoiceBookingProps {
    userId: number;
    onSuccess?: () => void;
}

const VoiceBooking: React.FC<VoiceBookingProps> = ({ userId, onSuccess }) => {
    const [mode, setMode] = useState<'selection' | 'voice' | 'manual'>('selection');
    const [appointments, setAppointments] = useState<Appointment[]>([]);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [pendingCancelId, setPendingCancelId] = useState<number | null>(null);

    const fetchHistory = async () => {
        try {
            const data = await apiFetch<AppointmentsListResponse>('/appointments', { params: { user_id: userId } });
            if (data.appointments) setAppointments(data.appointments);
        } catch { /* ignore history load failure */ }
    };

    React.useEffect(() => {
        fetchHistory();
    }, [userId]);
    const [step, setStep] = useState(0); // 0: input, 1: preview, 2: success
    const [isListening, setIsListening] = useState(false);
    const [formData, setFormData] = useState({
        doctor: 'General Physician',
        date: new Date().toISOString().split('T')[0],
        time: '10:00',
        reason: 'Regular Checkup'
    });

    const handleVoiceClick = async () => {
        const win = window as WindowWithBrowserAPIs;
        const SpeechRecognition = win.SpeechRecognition || win.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            setErrorMessage('Voice recognition is not supported in your browser. Please use manual entry.');
            setMode('manual');
            return;
        }

        const recognition = new SpeechRecognition();
        recognition.lang = 'en-US';
        recognition.onstart = () => setIsListening(true);

        recognition.onresult = async (event: SpeechRecognitionEventLike) => {
            const transcript = event.results[0][0].transcript;
            setIsListening(false);
            setErrorMessage(null);

            try {
                const data = await apiFetch<VoiceParseResponse>('/voice/parse', {
                    method: 'POST',
                    json: { text: transcript, user_id: userId },
                });
                if (data.entities) {
                    setFormData({
                        doctor: data.entities.doctor || 'General Physician',
                        date: data.entities.date || new Date().toISOString().split('T')[0],
                        time: data.entities.time || '10:00',
                        reason: data.entities.reason || 'Medical Checkup'
                    });
                    setStep(1);
                }
            } catch (error) {
                console.error('Voice parse error:', error);
                setErrorMessage("Couldn't parse that request. Switched to manual entry.");
                setMode('manual');
            }
        };

        recognition.onerror = () => {
            setIsListening(false);
            setErrorMessage('Error recognizing speech. Switched to manual entry.');
            setMode('manual');
        };

        recognition.start();
    };

    const handleConfirm = async () => {
        try {
            setErrorMessage(null);
            await apiFetch('/appointments', {
                method: 'POST',
                json: {
                    user_id: userId,
                    doctor_name: formData.doctor,
                    date: formData.date,
                    time: formData.time,
                    reason: formData.reason,
                },
            });
            setStep(2);
            void fetchHistory();
            onSuccess?.();
        } catch (error) {
            console.error("Error confirming booking:", error);
        }
    };

    return (
        <div className="glass-card p-10 min-h-[400px] flex flex-col justify-center relative overflow-hidden">
            {/* Background Decoration */}
            <div className="absolute top-0 right-0 w-64 h-64 bg-sapphire-500/5 rounded-full blur-3xl -mr-32 -mt-32" />

            <AnimatePresence mode="wait">
                {step === 2 ? (
                    <motion.div
                        key="success"
                        initial={{ scale: 0.8, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className="text-center py-12"
                    >
                        <div className="w-24 h-24 bg-emerald-500 rounded-full flex items-center justify-center text-white mx-auto mb-6 shadow-xl shadow-emerald-500/20">
                            <CheckCircle className="w-12 h-12" />
                        </div>
                        <h4 className="text-3xl font-black text-slate-900 uppercase">Booking Confirmed!</h4>
                        <p className="text-slate-500 mt-2 max-w-xs mx-auto">We've added this to your health calendar and notified your family.</p>
                        <button
                            onClick={() => { setStep(0); setMode('selection'); }}
                            className="mt-10 px-8 py-3 bg-slate-900 text-white rounded-2xl font-black uppercase tracking-widest hover:scale-105 transition-all"
                        >
                            Book Another
                        </button>
                    </motion.div>
                ) : mode === 'selection' ? (
                    <motion.div key="selection" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="text-center space-y-8">
                        <div>
                            <h3 className="text-3xl font-black text-slate-900 uppercase tracking-tighter">Book Appointment</h3>
                            <p className="text-slate-500 mt-2">How would you like to book today?</p>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <button
                                onClick={() => setMode('voice')}
                                className="group p-8 bg-sapphire-500 text-white rounded-[32px] hover:scale-[1.02] transition-all shadow-xl shadow-sapphire-500/20 text-left relative overflow-hidden"
                            >
                                <div className="relative z-10">
                                    <Mic className="w-10 h-10 mb-4" />
                                    <h4 className="text-xl font-black uppercase">Voice AI</h4>
                                    <p className="text-sapphire-100 text-sm mt-1">"Book a checkup with Dr. Smith next Monday"</p>
                                </div>
                                <div className="absolute top-4 right-4 text-sapphire-400 opacity-20 group-hover:opacity-40 transition-opacity">
                                    <Mic className="w-24 h-24" />
                                </div>
                            </button>
                            <button
                                onClick={() => setMode('manual')}
                                className="group p-8 bg-white border-2 border-slate-100 rounded-[32px] hover:border-sapphire-500 transition-all text-left relative overflow-hidden"
                            >
                                <Plus className="w-10 h-10 mb-4 text-sapphire-500" />
                                <h4 className="text-xl font-black text-slate-900 uppercase">Manual Entry</h4>
                                <p className="text-slate-500 text-sm mt-1">Fill in the details yourself using the form.</p>
                            </button>
                        </div>
                    </motion.div>
                ) : mode === 'voice' && step === 0 ? (
                    <motion.div key="voice-input" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center space-y-8">
                        <button
                            onClick={() => setMode('selection')}
                            className="absolute top-8 left-8 p-2 hover:bg-slate-100 rounded-full transition-colors flex items-center gap-2 text-xs font-black text-slate-400 uppercase tracking-widest"
                        >
                            <ArrowLeft className="w-4 h-4" /> Back
                        </button>

                        <div className="relative inline-block">
                            <motion.button
                                onClick={handleVoiceClick}
                                animate={isListening ? { scale: [1, 1.1, 1] } : {}}
                                transition={{ repeat: Infinity, duration: 2 }}
                                className={`w-40 h-40 rounded-full flex items-center justify-center text-white shadow-2xl mx-auto transition-colors ${isListening ? 'bg-red-500' : 'bg-sapphire-500'}`}
                            >
                                <Mic className="w-16 h-16" />
                            </motion.button>
                            {isListening && (
                                <div className="absolute inset-0 rounded-full border-4 border-red-500 animate-ping opacity-20" />
                            )}
                        </div>

                        <div>
                            <h4 className="text-2xl font-black text-slate-900 uppercase">{isListening ? 'Listening...' : 'Tap Mic to Speak'}</h4>
                            <p className="text-slate-500 mt-2">Example: "Book me an appointment with Dr. Sarah for tomorrow morning at 10 AM"</p>
                        </div>
                    </motion.div>
                ) : (
                    <motion.div key="form" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-6">
                        <div className="flex justify-between items-center mb-4">
                            <h4 className="text-xl font-black text-slate-900 uppercase tracking-tighter">
                                {step === 1 ? 'Verify Details' : 'Manual Appointment'}
                            </h4>
                            <button onClick={() => { setMode('selection'); setStep(0); }} className="text-xs font-black text-slate-400 uppercase tracking-widest hover:text-sapphire-500">
                                {step === 1 ? 'Cancel' : 'Change Mode'}
                            </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                    <User className="w-3 h-3 text-sapphire-500" /> Doctor Name
                                </label>
                                <input
                                    type="text"
                                    value={formData.doctor}
                                    onChange={(e) => setFormData({ ...formData, doctor: e.target.value })}
                                    className="w-full p-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold ring-sapphire-500/10 focus:ring-4 outline-none"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                    <Calendar className="w-3 h-3 text-sapphire-500" /> Date
                                </label>
                                <input
                                    type="date"
                                    value={formData.date}
                                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                                    className="w-full p-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold ring-sapphire-500/10 focus:ring-4 outline-none"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                    <Clock className="w-3 h-3 text-sapphire-500" /> Time
                                </label>
                                <input
                                    type="time"
                                    value={formData.time}
                                    onChange={(e) => setFormData({ ...formData, time: e.target.value })}
                                    className="w-full p-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold ring-sapphire-500/10 focus:ring-4 outline-none"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                    <MessageSquare className="w-3 h-3 text-sapphire-500" /> Reason
                                </label>
                                <input
                                    type="text"
                                    value={formData.reason}
                                    onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                                    className="w-full p-4 bg-slate-50 border border-slate-100 rounded-2xl font-bold ring-sapphire-500/10 focus:ring-4 outline-none"
                                />
                            </div>
                        </div>

                        <button
                            onClick={handleConfirm}
                            className="w-full py-5 bg-sapphire-500 text-white rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-sapphire-500/20 hover:scale-[1.02] active:scale-95 transition-all text-lg"
                        >
                            {step === 1 ? 'Confirm Details' : 'Book Appointment'}
                        </button>
                    </motion.div>
                )}
            </AnimatePresence>

            {errorMessage && (
                <div role="alert" className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded-2xl text-sm font-semibold">
                    {errorMessage}
                </div>
            )}

            {/* Upcoming Appointments List */}
            {mode === 'selection' && (
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                    className="space-y-4 mt-8"
                >
                    <div className="flex items-center justify-between px-2">
                        <h4 className="text-sm font-black text-slate-400 uppercase tracking-widest">Upcoming Appointments</h4>
                        <span className="bg-sapphire-50 text-sapphire-600 px-3 py-1 rounded-full text-[10px] font-black uppercase">
                            {appointments.length} Scheduled
                        </span>
                    </div>

                    <div className="space-y-3">
                        {appointments.map((appt, i) => (
                            <div key={appt.id || i} className="p-5 bg-white border border-slate-100 rounded-3xl flex items-center justify-between group hover:border-sapphire-200 transition-all shadow-sm">
                                <div className="flex items-center gap-4">
                                    <div className="w-12 h-12 bg-sapphire-50 rounded-2xl flex items-center justify-center text-sapphire-500">
                                        <Calendar className="w-6 h-6" />
                                    </div>
                                    <div>
                                        <p className="font-black text-slate-900">{appt.doctor_name}</p>
                                        <p className="text-xs text-slate-500 font-bold">
                                            {new Date(appt.date).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })} ÔÇó {appt.time}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={async () => {
                                        if (pendingCancelId !== appt.id) {
                                            setPendingCancelId(appt.id);
                                            return;
                                        }
                                        try {
                                            await apiFetch(`/appointments/${appt.id}`, { method: 'DELETE' });
                                            setPendingCancelId(null);
                                            void fetchHistory();
                                            onSuccess?.();
                                        } catch (err) {
                                            setErrorMessage(err instanceof Error ? err.message : 'Failed to cancel appointment.');
                                        }
                                    }}
                                    title={pendingCancelId === appt.id ? 'Click again to confirm cancellation' : 'Cancel appointment'}
                                    className={pendingCancelId === appt.id ? 'px-3 py-2 bg-red-600 text-white text-xs font-bold rounded-xl' : 'p-3 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all'}
                                >
                                    {pendingCancelId === appt.id ? 'Confirm Cancel' : <Plus className="w-5 h-5 rotate-45" />}
                                </button>
                            </div>
                        ))}

                        {appointments.length === 0 && (
                            <div className="py-12 bg-slate-50/50 border-2 border-dashed border-slate-100 rounded-[2.5rem] text-center">
                                <p className="text-slate-400 font-bold text-sm">No upcoming appointments</p>
                            </div>
                        )}
                    </div>
                </motion.div>
            )}
        </div>
    );
};

export default VoiceBooking;
