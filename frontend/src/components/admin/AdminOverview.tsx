import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Users, Activity, ShieldCheck, Database, FileText } from 'lucide-react';
import { cn } from '../../utils/cn';
import { API_BASE_URL } from '../../config';
import LiveUserMap from './LiveUserMap';
import AdminProfile from './AdminProfile';

const AdminOverview: React.FC = () => {
    const [stats, setStats] = useState<any>(null);
    const [analytics, setAnalytics] = useState<{ labels: string[], values: number[] }>({ labels: [], values: [] });
    const [tasks, setTasks] = useState<any[]>([]);
    const [activeTab, setActiveTab] = useState<'overview' | 'map' | 'profile'>('overview');

    useEffect(() => {
        // Fetch KPI stats
        fetch(`${API_BASE_URL}/admin/stats`)
            .then(res => res.json())
            .then(data => setStats(data))
            .catch(err => console.error("Error fetching stats:", err));

        // Fetch analytics for charts
        fetch(`${API_BASE_URL}/admin/analytics`)
            .then(res => res.json())
            .then(data => setAnalytics({ labels: data.labels || [], values: data.values || [] }))
            .catch(err => console.error("Error fetching analytics:", err));

        // Fetch tasks
        fetch(`${API_BASE_URL}/admin/tasks`)
            .then(res => res.json())
            .then(data => setTasks(data.tasks || []))
            .catch(err => console.error("Error fetching tasks:", err));
    }, []);

    const kpiItems = [
        { label: 'Total Users', value: stats?.total_users || '0', change: '+2%', icon: Users, color: 'text-blue-600', bg: 'bg-blue-100' },
        { label: 'App Uptime', value: stats?.uptime || '99.9%', change: 'Stable', icon: Activity, color: 'text-emerald-600', bg: 'bg-emerald-100' },
        { label: 'Content Items', value: stats?.total_content || '0', change: '+5%', icon: FileText, color: 'text-purple-600', bg: 'bg-purple-100' },
        { label: 'Media Assets', value: stats?.total_media || '0', change: '+1%', icon: Database, color: 'text-amber-600', bg: 'bg-amber-100' },
    ];

    return (
        <div className="space-y-8">
            <div className="flex gap-4 mb-6">
                <button
                    onClick={() => setActiveTab('overview')}
                    className={cn("px-6 py-2 rounded-full font-bold transition-all", activeTab === 'overview' ? "bg-slate-800 text-white shadow-lg" : "bg-white text-slate-500 hover:bg-slate-50")}
                >
                    Overview
                </button>
                <button
                    onClick={() => setActiveTab('map')}
                    className={cn("px-6 py-2 rounded-full font-bold transition-all", activeTab === 'map' ? "bg-blue-600 text-white shadow-lg shadow-blue-200" : "bg-white text-slate-500 hover:bg-slate-50")}
                >
                    Live Map
                </button>
                <button
                    onClick={() => setActiveTab('profile')}
                    className={cn("px-6 py-2 rounded-full font-bold transition-all", activeTab === 'profile' ? "bg-purple-600 text-white shadow-lg shadow-purple-200" : "bg-white text-slate-500 hover:bg-slate-50")}
                >
                    Profile
                </button>
            </div>

            {activeTab === 'map' ? (
                <LiveUserMap />
            ) : activeTab === 'profile' ? (
                <AdminProfile />
            ) : (
                <>
                    {/* KPI Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        {kpiItems.map((kpi, idx) => (
                            <motion.div
                                key={kpi.label}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: idx * 0.1 }}
                                className="p-6 bg-white rounded-[2rem] border border-slate-100 shadow-xl hover:shadow-2xl transition-all group"
                            >
                                <div className="flex justify-between items-start mb-4">
                                    <div className={cn("p-4 rounded-2xl", kpi.bg, kpi.color)}>
                                        <kpi.icon className="w-6 h-6" />
                                    </div>
                                    <span className={cn("text-xs font-black px-2 py-1 rounded-lg",
                                        kpi.change.startsWith('+') ? "bg-emerald-50 text-emerald-600" : "bg-slate-50 text-slate-500"
                                    )}>
                                        {kpi.change}
                                    </span>
                                </div>
                                <h4 className="text-slate-400 font-bold text-xs uppercase tracking-widest">{kpi.label}</h4>
                                <div className="text-3xl font-black text-slate-800 mt-1">{kpi.value}</div>
                            </motion.div>
                        ))}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                        {/* Main Chart Section */}
                        <div className="lg:col-span-2 glass-card p-10 rounded-[3rem] bg-white border-sapphire-100 shadow-2xl relative overflow-hidden">
                            <div className="flex items-center justify-between mb-8">
                                <div>
                                    <h3 className="text-2xl font-black">Growth Analytics</h3>
                                    <p className="text-slate-400 font-bold">User engagement across last 30 days</p>
                                </div>
                                <select className="bg-slate-50 border-none outline-none font-bold text-xs px-4 py-2 rounded-xl text-slate-500">
                                    <option>Last 30 Days</option>
                                    <option>Last 7 Days</option>
                                </select>
                            </div>

                            <div className="h-64 w-full flex items-end justify-between gap-1 px-4">
                                {((analytics?.values?.length || 0) > 0 ? analytics.values : [20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20]).map((h, i) => (
                                    <motion.div
                                        key={i}
                                        initial={{ height: 0 }}
                                        animate={{ height: `${h}%` }}
                                        className="w-full bg-gradient-to-t from-sapphire-500 to-indigo-400 rounded-t-lg relative group cursor-pointer"
                                    >
                                        <div className="absolute -top-10 left-1/2 -translate-x-1/2 bg-slate-800 text-white text-[10px] px-2 py-1 rounded hidden group-hover:block whitespace-nowrap">
                                            {analytics?.labels?.[i] || `Day ${i + 1}`}: {h}%
                                        </div>
                                    </motion.div>
                                ))}
                            </div>
                            <div className="flex justify-between mt-4 text-[10px] font-black uppercase tracking-widest text-slate-300">
                                <span>{analytics?.labels?.[0] || 'Start'}</span>
                                <span>{analytics?.labels?.[Math.floor((analytics?.labels?.length || 0) / 2)] || 'Mid'}</span>
                                <span>{analytics?.labels?.[(analytics?.labels?.length || 1) - 1] || 'End'}</span>
                            </div>
                        </div>

                        {/* Action Center */}
                        <div className="space-y-6">
                            <div className="p-8 bg-slate-900 rounded-[3rem] text-white shadow-2xl relative overflow-hidden">
                                <ShieldCheck className="w-12 h-12 text-emerald-400 mb-4" />
                                <h3 className="text-xl font-black">System Status</h3>
                                <p className="text-slate-400 text-sm mt-2">All nodes are operational. Security score is at <span className="text-emerald-400">98%</span>.</p>
                                <div className="mt-6 flex gap-2">
                                    <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
                                        <div className="w-4/5 h-full bg-emerald-400" />
                                    </div>
                                </div>
                            </div>

                            <div className="p-8 bg-white border border-slate-100 rounded-[3rem] shadow-xl">
                                <h3 className="text-xl font-black mb-4">Quick Tasks</h3>
                                <div className="space-y-4">
                                    {((tasks?.length || 0) > 0 ? tasks : [
                                        { label: 'Loading tasks...', count: 0, highlight: false }
                                    ]).map((task, idx) => (
                                        <div key={task.label || idx} className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl hover:bg-slate-100 transition-colors cursor-pointer">
                                            <span className={cn("text-xs font-black", task.highlight && "text-red-500")}>{task.label}</span>
                                            <span className="bg-white px-2 py-1 rounded-lg text-[10px] font-black shadow-sm">{task.count}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default AdminOverview;
