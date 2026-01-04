import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, CheckCircle, User, Clock, Calendar, MessageSquare, Plus, ArrowLeft } from 'lucide-react';
import { API_BASE_URL } from '../config';

interface VoiceBookingProps {
    userId: number;
}

interface VoiceBookingProps {
    userId: number;
    onSuccess?: () => void;
}

const VoiceBooking: React.FC<VoiceBookingProps> = ({ userId, onSuccess }) => {
    const [mode, setMode] = useState<'selection' | 'voice' | 'manual'>('selection');
    const [appointments, setAppointments] = useState<any[]>([]);

    const fetchHistory = async () => {
        try {
            const response = await fetch(`${API_BASE_URL}/appointments?user_id=${userId}`);
            const data = await response.json();
            if (data.appointments) setAppointments(data.appointments);
        } catch (e) { }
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
        const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (!SpeechRecognition) {
            alert("Voice recognition is not supported in your browser.");
            return;
        }

        const recognition = new SpeechRecognition();
        recognition.lang = 'en-US';
        recognition.onstart = () => setIsListening(true);

        recognition.onresult = async (event: any) => {
            const transcript = event.results[0][0].transcript;
            setIsListening(false);

            try {
                const response = await fetch(`${API_BASE_URL}/voice/parse`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ text: transcript, user_id: userId })
                });
                const data = await response.json();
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
                console.error("Voice parse error:", error);
                alert("AI couldn't understand that. Switching to manual mode.");
                setMode('manual');
            }
        };

        recognition.onerror = () => {
            setIsListening(false);
            alert("Error recognizing speech. Please try manual entry.");
            setMode('manual');
        };

        recognition.start();
    };

    const handleConfirm = async () => {
        try {
            const response = await fetch(`${API_BASE_URL}/appointments`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    user_id: userId,
                    doctor_name: formData.doctor,
                    date: formData.date,
                    time: formData.time,
                    reason: formData.reason
                })
            });
            if (response.ok) {
                setStep(2);
                fetchHistory();
                if (onSuccess) onSuccess();
            }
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
                                            {new Date(appt.date).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })} • {appt.time}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={async () => {
                                        if (confirm("Cancel this appointment?")) {
                                            await fetch(`${API_BASE_URL}/appointments/${appt.id}`, { method: 'DELETE' });
                                            fetchHistory();
                                            if (onSuccess) onSuccess();
                                        }
                                    }}
                                    className="p-3 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all opacity-0 group-hover:opacity-100"
                                >
                                    <Plus className="w-5 h-5 rotate-45" />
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
