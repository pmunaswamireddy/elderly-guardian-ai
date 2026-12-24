import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Cpu, Database, Network, Server, Thermometer, Zap, Clock, AlertTriangle, Loader2 } from 'lucide-react';
import { cn } from '../../utils/cn';
import { apiFetch } from '../../lib/api';
import type { SystemMonitorStats } from '../../types';

const SystemMonitor: React.FC = () => {
    const [stats, setStats] = useState<SystemMonitorStats | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const fetchStats = () => {
            apiFetch<SystemMonitorStats>('/admin/monitor')
                .then(data => {
                    setStats(data);
                    setIsLoading(false);
                })
                .catch(err => {
                    console.error("Error fetching monitor stats:", err);
                    setIsLoading(false);
                });
        };

        fetchStats();
        const interval = setInterval(fetchStats, 5000);
        return () => clearInterval(interval);
    }, []);

    if (isLoading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="w-12 h-12 text-sapphire-600 animate-spin" />
            </div>
        );
    }

    return (
        <div className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {/* CPU Monitoring */}
                <div className="glass-card p-10 bg-slate-900 border border-white/5 rounded-[3.5rem] relative overflow-hidden group">
                    <div className="flex justify-between items-start mb-8">
                        <div className="p-4 bg-blue-500/20 text-blue-400 rounded-3xl">
                            <Cpu className="w-8 h-8" />
                        </div>
                        <div className="text-right">
                            <span className="text-4xl font-black text-white/90">{stats?.cpu?.percent || 0}%</span>
                            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mt-1">CPU LOAD</p>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <div className="flex justify-between text-[10px] font-black text-slate-500 uppercase">
                            <span>Performance</span>
                            <span>{stats?.cpu?.cores || 0} Cores</span>
                        </div>
                        <div className="h-2 w-full bg-white/5 rounded-full overflow-hidden">
                            <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${stats?.cpu?.percent || 0}%` }}
                                className="h-full bg-blue-500"
                            />
                        </div>
                    </div>

                    <div className="mt-8 grid grid-cols-12 gap-1 h-12 items-end">
                        {(stats?.cpu?.history || []).map((h: number, i: number) => (
                            <motion.div
                                key={i}
                                initial={{ height: 0 }}
                                animate={{ height: `${h}%` }}
                                className="w-full bg-blue-500/40 rounded-sm"
                            />
                        ))}
                    </div>
                </div>

                {/* Database Monitoring */}
                <div className="glass-card p-10 bg-white border border-slate-100 rounded-[3.5rem] shadow-2xl relative overflow-hidden group">
                    <div className="flex justify-between items-start mb-8">
                        <div className="p-4 bg-emerald-100 text-emerald-600 rounded-3xl">
                            <Database className="w-8 h-8" />
                        </div>
                        <div className="text-right">
                            <span className="text-4xl font-black text-slate-800">{stats?.db?.latency || 0}ms</span>
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">DB LATENCY</p>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <div className="flex justify-between text-[10px] font-black text-slate-400 uppercase">
                            <span>Read/Write</span>
                            <span>{stats?.db?.rpm || 0} RPM</span>
                        </div>
                        <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                            <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${(stats?.db?.load || 0)}%` }}
                                className="h-full bg-emerald-500"
                            />
                        </div>
                    </div>

                    <div className="mt-8 flex items-center gap-4">
                        <div className="flex -space-x-2">
                            {[1, 2, 3].map(i => <div key={i} className="w-8 h-8 rounded-full border-2 border-white bg-slate-100" />)}
                        </div>
                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">+{stats?.db?.nodes || 0} Nodes</span>
                    </div>
                </div>

                {/* Network Monitoring */}
                <div className="glass-card p-10 bg-sapphire-600 border border-sapphire-500 rounded-[3.5rem] shadow-xl relative overflow-hidden group text-white">
                    <div className="flex justify-between items-start mb-8">
                        <div className="p-4 bg-white/20 text-white rounded-3xl">
                            <Network className="w-8 h-8" />
                        </div>
                        <div className="text-right">
                            <span className="text-4xl font-black">{stats?.network?.throughput || 0}GB/s</span>
                            <p className="text-[10px] font-black text-sapphire-100 uppercase tracking-widest mt-1">THROUGHPUT</p>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <div className="flex justify-between text-[10px] font-black text-sapphire-200 uppercase">
                            <span>Global CDN</span>
                            <span>{stats?.network?.nodes_online || 0} Nodes Online</span>
                        </div>
                        <div className="h-2 w-full bg-white/10 rounded-full overflow-hidden">
                            <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${(stats?.network?.load || 0)}%` }}
                                className="h-full bg-white"
                            />
                        </div>
                    </div>

                    <div className="mt-8 flex justify-between items-end">
                        <div className="space-y-1">
                            <div className="text-[20px] font-black">{stats?.network?.ping || 0}ms</div>
                            <div className="text-[10px] font-black text-sapphire-100 uppercase tracking-widest">Avg. Ping</div>
                        </div>
                        <Zap className="w-12 h-12 text-sapphire-400 opacity-50" />
                    </div>
                </div>
            </div>

            {/* Detailed Server Stats */}
            <div className="bg-white border border-slate-100 rounded-[3rem] p-10 shadow-xl">
                <div className="flex items-center gap-4 mb-8">
                    <Server className="w-6 h-6 text-slate-400" />
                    <h3 className="text-2xl font-black">Server Infrastructure</h3>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
                    {[
                        { label: 'Uptime', value: stats?.system?.uptime || 'N/A', icon: Clock, color: 'text-blue-500' },
                        { label: 'Temp', value: `${stats?.system?.temp || 0}°C`, icon: Thermometer, color: 'text-amber-500' },
                        { label: 'Requests', value: stats?.system?.requests || 0, icon: Zap, color: 'text-purple-500' },
                        { label: 'Errors', value: `${stats?.system?.error_rate || 0}%`, icon: AlertTriangle, color: 'text-emerald-500' },
                    ].map(stat => (
                        <div key={stat.label} className="p-6 bg-slate-50 rounded-[2rem] border border-slate-100">
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">{stat.label}</p>
                            <div className="flex items-baseline gap-2">
                                <span className="text-2xl font-black text-slate-800">{stat.value}</span>
                                <stat.icon className={cn("w-4 h-4", stat.color)} />
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default SystemMonitor;
