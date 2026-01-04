import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Save, User, Lock, CheckCircle, AlertTriangle } from 'lucide-react';
import { API_BASE_URL } from '../../config';

const AdminProfile: React.FC = () => {
    const [email, setEmail] = useState('admin@elderlyguardian.com');
    const [password, setPassword] = useState('admin123');
    const [status, setStatus] = useState<'idle' | 'saving' | 'success' | 'error'>('idle');
    const [message, setMessage] = useState('');

    const handleUpdate = async (e: React.FormEvent) => {
        e.preventDefault();
        setStatus('saving');

        try {
            const user = JSON.parse(localStorage.getItem('user') || '{}');
            const userId = user.id || 1; // Default to 1 if not found for admin hackathon login

            const res = await fetch(`${API_BASE_URL}/api/admin/profile`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    user_id: userId,
                    email,
                    password
                })
            });

            if (res.ok) {
                setStatus('success');
                setMessage('Credentials updated successfully. Please re-login.');
            } else {
                setStatus('error');
                setMessage('Failed to update credentials. Please try again.');
            }
        } catch (error) {
            setStatus('error');
            setMessage('Network error. Check connection.');
        }
    };

    return (
        <div className="bg-white/90 backdrop-blur-xl rounded-[2rem] p-8 shadow-xl border border-white/50 max-w-2xl mx-auto mt-10">
            <div className="flex items-center gap-4 mb-8">
                <div className="p-4 bg-purple-100 text-purple-600 rounded-2xl">
                    <User className="w-8 h-8" />
                </div>
                <div>
                    <h2 className="text-2xl font-black text-slate-800">Admin Profile</h2>
                    <p className="text-slate-500 text-sm">Update your secure access credentials</p>
                </div>
            </div>

            <form onSubmit={handleUpdate} className="space-y-6">
                <div>
                    <label className="block text-slate-400 font-bold text-xs uppercase tracking-widest mb-2">Admin Email</label>
                    <div className="relative">
                        <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                        <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full pl-12 pr-4 py-3 bg-slate-50 rounded-xl font-bold text-slate-700 border border-slate-200 focus:border-purple-500 focus:ring-2 focus:ring-purple-200 transition-all outline-none"
                            placeholder="admin@example.com"
                        />
                    </div>
                </div>

                <div>
                    <label className="block text-slate-400 font-bold text-xs uppercase tracking-widest mb-2">New Password</label>
                    <div className="relative">
                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                        <input
                            type="password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full pl-12 pr-4 py-3 bg-slate-50 rounded-xl font-bold text-slate-700 border border-slate-200 focus:border-purple-500 focus:ring-2 focus:ring-purple-200 transition-all outline-none"
                            placeholder="Enter new password"
                        />
                    </div>
                </div>

                {status === 'success' && (
                    <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="p-4 bg-emerald-50 text-emerald-600 rounded-xl flex items-center gap-2"
                    >
                        <CheckCircle className="w-5 h-5" />
                        <span className="font-bold">{message}</span>
                    </motion.div>
                )}

                {status === 'error' && (
                    <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="p-4 bg-red-50 text-red-600 rounded-xl flex items-center gap-2"
                    >
                        <AlertTriangle className="w-5 h-5" />
                        <span className="font-bold">{message}</span>
                    </motion.div>
                )}

                <button
                    type="submit"
                    disabled={status === 'saving'}
                    className="w-full py-4 bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-black rounded-xl hover:shadow-lg hover:shadow-purple-200 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                    {status === 'saving' ? 'Saving...' : (
                        <>
                            <Save className="w-5 h-5" />
                            Update Credentials
                        </>
                    )}
                </button>
            </form>
        </div>
    );
};

export default AdminProfile;
