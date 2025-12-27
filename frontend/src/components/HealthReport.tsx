import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { TrendingUp, Activity, Star, Calendar } from 'lucide-react';

interface HealthReportProps {
    userId: number;
    currentVitals?: any;
}

const HealthReport: React.FC<HealthReportProps> = ({ userId, currentVitals }) => {
    const [history, setHistory] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchHistory = async () => {
            try {
                const response = await fetch(`http://localhost:8000/vitals/history?user_id=${userId}&limit=7`);
                const data = await response.json();
                if (data.history) {
                    setHistory(data.history.reverse()); // Show oldest to newest
                }
            } catch (error) {
                console.error("Failed to fetch vitals history:", error);
            } finally {
                setLoading(false);
            }
        };

        if (userId) {
            fetchHistory();
        }
    }, [userId]);

    // Simple analysis based on current vitals
    const getAnalysisText = () => {
        const { systolic } = currentVitals.bp;
        const { level } = currentVitals.sugar;

        let text = "Your vitals are being monitored.";

        if (systolic > 130) {
            text = "Your blood pressure is slightly elevated. Consider reducing sodium intake and resting.";
        } else if (systolic < 100) {
            text = "Your blood pressure is a bit low. Ensure you are well hydrated.";
        } else {
            text = "Your blood pressure is within the healthy range. Great job maintaining your routine!";
        }

        if (level > 140) {
            text += " Sugar levels are high; avoid sweets today.";
        } else if (level < 70) {
            text += " Sugar levels are low; have a small snack.";
        }

        return text;
    };

    return (
        <div className="space-y-6">
            <div className="bg-gradient-to-br from-sapphire-600 to-emerald-600 p-8 rounded-3xl text-white shadow-2xl relative overflow-hidden">
                <div className="relative z-10">
                    <div className="flex items-center gap-2 mb-4">
                        <Star className="w-6 h-6 fill-yellow-400 text-yellow-400" />
                        <span className="text-sm font-bold uppercase tracking-widest text-emerald-100">AI Analysis</span>
                    </div>
                    <h2 className="text-3xl font-black mb-4">Weekly Health Report</h2>
                    <p className="text-lg text-emerald-50 leading-relaxed mb-6">
                        "{getAnalysisText()}"
                    </p>
                    <div className="flex gap-4">
                        <div className="bg-white/20 backdrop-blur-md p-3 rounded-xl">
                            <p className="text-[10px] uppercase font-bold opacity-60">Current BP</p>
                            <p className="text-lg font-bold">{currentVitals.bp.systolic}/{currentVitals.bp.diastolic}</p>
                        </div>
                        <div className="bg-white/20 backdrop-blur-md p-3 rounded-xl">
                            <p className="text-[10px] uppercase font-bold opacity-60">Sugar</p>
                            <p className="text-lg font-bold">{currentVitals.sugar.level}</p>
                        </div>
                        <div className="bg-white/20 backdrop-blur-md p-3 rounded-xl">
                            <p className="text-[10px] uppercase font-bold opacity-60">Heart Rate</p>
                            <p className="text-lg font-bold">{currentVitals.heartRate.bpm}</p>
                        </div>
                    </div>
                </div>
                <TrendingUp className="absolute bottom-[-20px] right-[-20px] w-64 h-64 text-white opacity-10 rotate-12" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="glass-card p-6">
                    <h4 className="font-bold text-slate-900 mb-4 flex items-center gap-2">
                        <Activity className="w-5 h-5 text-red-500" />
                        Vital Trends (Systolic BP)
                    </h4>
                    <div className="h-32 flex items-end justify-between gap-1">
                        {loading ? (
                            <div className="w-full h-full flex items-center justify-center text-slate-400">Loading history...</div>
                        ) : history.length > 0 ? (
                            history.map((record, i) => {
                                // Normalize systolic BP (approx 90-160 range) to 0-100% height
                                const height = Math.min(100, Math.max(10, ((record.bp_systolic - 90) / 70) * 100));
                                return (
                                    <motion.div
                                        key={i}
                                        initial={{ height: 0 }}
                                        animate={{ height: `${height}%` }}
                                        className="w-full bg-sapphire-100 rounded-t-md hover:bg-sapphire-500 transition-colors relative group"
                                        title={`${record.recorded_at}: ${record.bp_systolic}/${record.bp_diastolic}`}
                                    >
                                        <div className="opacity-0 group-hover:opacity-100 absolute bottom-full left-1/2 -translate-x-1/2 mb-1 text-xs bg-gray-800 text-white p-1 rounded">
                                            {record.bp_systolic}
                                        </div>
                                    </motion.div>
                                );
                            })
                        ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-400">No history available</div>
                        )}
                    </div>
                </div>

                <div className="glass-card p-6">
                    <h4 className="font-bold text-slate-900 mb-4 flex items-center gap-2">
                        <Calendar className="w-5 h-5 text-sapphire-500" />
                        Upcoming Targets
                    </h4>
                    <div className="space-y-3">
                        <div className="flex items-center gap-3">
                            <div className="w-2 h-2 rounded-full bg-emerald-500" />
                            <p className="text-sm font-medium">Daily Walk (30 mins)</p>
                        </div>
                        <div className="flex items-center gap-3">
                            <div className="w-2 h-2 rounded-full bg-sapphire-500" />
                            <p className="text-sm font-medium">BP Check (7:00 AM)</p>
                        </div>
                        <div className="flex items-center gap-3">
                            <div className="w-2 h-2 rounded-full bg-orange-500" />
                            <p className="text-sm font-medium">Sugar Level (Post dinner)</p>
                        </div>
                    </div>
                </div>
            </div>

            <div className="glass-card p-6">
                <h3 className="text-xl font-bold">Health Report</h3>
                <p className="text-sm text-slate-600">User ID: {userId}</p>
                {currentVitals ? (
                    <div className="mt-4 grid grid-cols-3 gap-4">
                        <div className="text-center">
                            <p className="font-black text-2xl">{currentVitals.bp?.systolic}/{currentVitals.bp?.diastolic}</p>
                            <p className="text-xs text-slate-500">Blood Pressure</p>
                        </div>
                        <div className="text-center">
                            <p className="font-black text-2xl">{currentVitals.sugar?.level} mg/dL</p>
                            <p className="text-xs text-slate-500">Sugar</p>
                        </div>
                        <div className="text-center">
                            <p className="font-black text-2xl">{currentVitals.heartRate?.bpm} bpm</p>
                            <p className="text-xs text-slate-500">Heart Rate</p>
                        </div>
                    </div>
                ) : (
                    <p className="text-sm text-slate-500 mt-4">No vitals available.</p>
                )}
            </div>
        </div>
    );
};

export default HealthReport;
