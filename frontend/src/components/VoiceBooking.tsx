import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Mic, CheckCircle, User, Clock, MapPin } from 'lucide-react';

interface VoiceBookingProps {
    userId: number;
}

const VoiceBooking: React.FC<VoiceBookingProps> = ({ userId }) => {
    const [step, setStep] = useState(0);
    const [formData, setFormData] = useState({
        doctor: 'Dr. Sarah (Cardiologist)',
        time: 'Monday, 10:00 AM',
        location: 'City Hospital',
        reason: 'General Consultation'
    });

    const API_BASE_URL = 'http://localhost:8000';

    const handleVoiceClick = async () => {
        setStep(1);
        try {
            const response = await fetch(`${API_BASE_URL}/voice/parse`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: "Book a checkup with Dr. Smith for tomorrow", user_id: userId })
            });
            const data = await response.json();
            if (data.entities) {
                setFormData({
                    doctor: data.entities.doctor,
                    time: `${data.entities.date} ${data.entities.time}`,
                    location: 'Grand Medical Center',
                    reason: data.entities.reason
                });
            }
        } catch (error) {
            console.error("Voice parse error:", error);
        }
    };

    const handleConfirm = async () => {
        try {
            const response = await fetch(`${API_BASE_URL}/appointments`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    user_id: userId,
                    doctor_name: formData.doctor,
                    date: formData.time.split(' ')[0],
                    time: formData.time.split(' ')[1],
                    reason: formData.reason
                })
            });
            if (response.ok) {
                setStep(2);
            }
        } catch (error) {
            console.error("Error confirming booking:", error);
        }
    };

    return (
        <div className="glass-card p-8 text-center">
            <h3 className="text-2xl font-bold mb-2">Book Appointment</h3>
            <p className="text-slate-600 mb-8">Just say "Book a checkup with Dr. Sarah for Monday"</p>

            {step === 0 ? (
                <motion.button
                    onClick={handleVoiceClick}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="w-32 h-32 bg-sapphire-500 rounded-full flex items-center justify-center text-white shadow-xl mx-auto"
                >
                    <Mic className="w-12 h-12" />
                </motion.button>
            ) : step === 1 ? (
                <div className="space-y-6">
                    <div className="bg-sapphire-50 p-6 rounded-2xl text-left border border-sapphire-100">
                        <p className="text-xs font-bold text-sapphire-500 uppercase tracking-widest mb-4">Detected Details</p>
                        <div className="space-y-4">
                            <div className="flex items-center gap-3">
                                <User className="w-5 h-5 text-sapphire-400" />
                                <p className="font-bold">{formData.doctor}</p>
                            </div>
                            <div className="flex items-center gap-3">
                                <Clock className="w-5 h-5 text-sapphire-400" />
                                <p className="font-bold">{formData.time}</p>
                            </div>
                            <div className="flex items-center gap-3">
                                <MapPin className="w-5 h-5 text-sapphire-400" />
                                <p className="font-bold">{formData.location}</p>
                            </div>
                        </div>
                    </div>
                    <button
                        onClick={handleConfirm}
                        className="btn-primary w-full py-4 text-xl"
                    >
                        Confirm Booking
                    </button>
                </div>
            ) : (
                <motion.div
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="py-12"
                >
                    <CheckCircle className="w-20 h-20 text-emerald-500 mx-auto mb-4" />
                    <h4 className="text-2xl font-bold">Booking Confirmed!</h4>
                    <p className="text-slate-600">We've added this to your calendar and notified your family.</p>
                    <button onClick={() => setStep(0)} className="mt-8 text-sapphire-500 font-bold">Book another one</button>
                </motion.div>
            )}
        </div>
    );
};

export default VoiceBooking;
