import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Heart, Droplet, Activity, Calendar, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { VitalsHistoryResponse } from '../types';

interface VitalsRecord {
    bp_systolic: number;
    bp_diastolic: number;
    sugar_level: number;
    heart_rate: number;
    notes: string;
    recorded_at: string;
}

interface VitalsMonitorProps {
    userId: number;
}

const VitalsMonitor: React.FC<VitalsMonitorProps> = ({ userId }) => {
    const [history, setHistory] = useState<VitalsRecord[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchHistory = async () => {
            try {
                const data = await apiFetch<VitalsHistoryResponse>('/api/vitals/history', { params: { user_id: userId, days: 30 } });
                if (data.history) {
                    setHistory(data.history);
                }
            } catch (error) {
                console.error("Failed to fetch vitals history:", error);
            } finally {
                setLoading(false);
            }
        };

        if (userId) fetchHistory();
    }, [userId]);

    const getTrendIcon = (current: number, previous: number) => {
        if (!previous) return <Minus className="w-4 h-4 text-slate-400" />;
        if (current > previous) return <TrendingUp className="w-4 h-4 text-red-500" />;
        if (current < previous) return <TrendingDown className="w-4 h-4 text-emerald-500" />;
        return <Minus className="w-4 h-4 text-slate-400" />;
    };

    const Sparkline = ({ data, color }: { data: number[], color: string }) => {
        if (data.length < 2) return <div className="h-8 w-24 bg-slate-100 rounded animate-pulse" />;
        const min = Math.min(...data);
        const max = Math.max(...data);
        const range = max - min || 1;
        const width = 100;
        const height = 30;
        const points = data.map((d, i) => {
            const x = (i / (data.length - 1)) * width;
            const y = height - ((d - min) / range) * height;
            return `${x},${y}`;
        }).join(' ');

        return (
            <svg width={width} height={height} className="overflow-visible">
                <polyline
                    fill="none"
                    stroke={color}
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={points}
                />
            </svg>
        );
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center p-24">
                <div className="w-12 h-12 border-4 border-sapphire-500/30 border-t-sapphire-500 rounded-full animate-spin" />
            </div>
        );
    }

    const latest = history[0];
    const previous = history[1];

    return (
        <div className="space-y-8 pb-12">
            {/* Header / Summary */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {[
                    { label: 'Blood Pressure', value: latest ? `${latest.bp_systolic}/${latest.bp_diastolic}` : '--', icon: Heart, color: 'text-red-500', bg: 'bg-red-50', data: history.map(h => h.bp_systolic).reverse() },
                    { label: 'Sugar Level', value: latest ? latest.sugar_level : '--', icon: Droplet, color: 'text-amber-500', bg: 'bg-amber-50', data: history.map(h => h.sugar_level).reverse() },
                    { label: 'Heart Rate', value: latest ? latest.heart_rate : '--', icon: Activity, color: 'text-emerald-500', bg: 'bg-emerald-50', data: history.map(h => h.heart_rate).reverse() }
                ].map((stat, i) => (
                    <motion.div
                        key={i}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.1 }}
                        className="glass-card p-6"
                    >
                        <div className="flex justify-between items-start mb-4">
                            <div className={`p-3 ${stat.bg} rounded-2xl`}>
                                <stat.icon className={`w-6 h-6 ${stat.color}`} />
                            </div>
                            <Sparkline data={stat.data} color={stat.color.replace('text-', '#').replace('500', '600')} />
                        </div>
                        <h4 className="text-sm font-black text-slate-400 uppercase tracking-widest">{stat.label}</h4>
                        <div className="flex items-center gap-2">
                            <p className="text-3xl font-black text-slate-900">{stat.value}</p>
                            {latest && previous && getTrendIcon(
                                stat.label === 'Blood Pressure' ? latest.bp_systolic : (stat.label === 'Sugar Level' ? latest.sugar_level : latest.heart_rate),
                                stat.label === 'Blood Pressure' ? previous.bp_systolic : (stat.label === 'Sugar Level' ? previous.sugar_level : previous.heart_rate)
                            )}
                        </div>
                    </motion.div>
                ))}
            </div>

            {/* History Table */}
            <div className="glass-card overflow-hidden">
                <div className="p-6 border-b border-slate-100 flex justify-between items-center">
                    <h3 className="text-xl font-black text-slate-900 uppercase tracking-tighter flex items-center gap-3">
                        <Calendar className="w-6 h-6 text-sapphire-500" />
                        30-Day Health History
                    </h3>
                    <span className="px-4 py-1.5 bg-sapphire-50 text-sapphire-600 rounded-full text-[10px] font-black uppercase tracking-widest">
                        {history.length} Records found
                    </span>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead>
                            <tr className="bg-slate-50/50">
                                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Date & Time</th>
                                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">BP (Sys/Dia)</th>
                                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Sugar</th>
                                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Heart Rate</th>
                                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Notes</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {history.map((record, i) => (
                                <motion.tr
                                    key={i}
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    transition={{ delay: i * 0.05 }}
                                    className="hover:bg-slate-50/50 transition-colors"
                                >
                                    <td className="px-6 py-4">
                                        <p className="font-bold text-slate-700">{new Date(record.recorded_at).toLocaleDateString()}</p>
                                        <p className="text-[10px] text-slate-400 font-bold">{new Date(record.recorded_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                                    </td>
                                    <td className="px-6 py-4">
                                        <span className={`px-3 py-1 rounded-full text-xs font-black ${record.bp_systolic > 140 ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'}`}>
                                            {record.bp_systolic}/{record.bp_diastolic}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4">
                                        <span className="font-black text-slate-700">{record.sugar_level}</span>
                                        <span className="text-[10px] font-bold text-slate-400 ml-1">mg/dL</span>
                                    </td>
                                    <td className="px-6 py-4 font-black text-slate-700">{record.heart_rate} bpm</td>
                                    <td className="px-6 py-4">
                                        <p className="text-sm italic text-slate-500 max-w-xs">{record.notes || 'No notes added'}</p>
                                    </td>
                                </motion.tr>
                            ))}
                        </tbody>
                    </table>
                    {history.length === 0 && (
                        <div className="p-12 text-center text-slate-400">
                            <Activity className="w-12 h-12 mx-auto mb-4 opacity-20" />
                            <p className="font-bold uppercase text-xs tracking-widest">No vitals history yet</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default VitalsMonitor;
