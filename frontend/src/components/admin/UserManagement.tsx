import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Users, Search, UserX, UserCheck, Trash2, Loader2, Mail, Phone } from 'lucide-react';
import { cn } from '../../utils/cn';
import { API_BASE_URL } from '../../config';

const UserManagement: React.FC = () => {
    const [users, setUsers] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');

    useEffect(() => {
        fetch(`${API_BASE_URL}/admin/users`)
            .then(res => res.json())
            .then(data => {
                setUsers(data.users || []);
                setIsLoading(false);
            })
            .catch(err => {
                console.error("Error fetching users:", err);
                setIsLoading(false);
            });
    }, []);

    const handleBan = (userId: number, currentBanned: boolean) => {
        const action = currentBanned ? 'unban' : 'ban';
        const url = `${API_BASE_URL}/admin/users/${userId}/${action}?admin_id=1`;

        const fetchOptions = {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: action === 'ban' ? JSON.stringify({ days: 7, reason: "Administrative action" }) : undefined
        };

        fetch(url, fetchOptions)
            .then(res => res.json())
            .then(data => {
                if (data.success) {
                    setUsers(prev => prev.map(u =>
                        u.id === userId
                            ? { ...u, banned_until: action === 'ban' ? 'active' : null }
                            : u
                    ));
                }
            })
            .catch(err => console.error(`Error ${action}ning user:`, err));
    };

    const handleDelete = (userId: number) => {
        if (!confirm("Are you sure you want to permanently delete this user? This action cannot be undone.")) return;

        fetch(`${API_BASE_URL}/admin/users/${userId}?admin_id=1`, { method: 'DELETE' })
            .then(res => res.json())
            .then(data => {
                if (data.success) {
                    setUsers(prev => prev.filter(u => u.id !== userId));
                }
            })
            .catch(err => console.error("Error deleting user:", err));
    };

    const filteredUsers = users.filter(u =>
        u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.email.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h3 className="text-2xl font-black">User Center</h3>
                    <p className="text-slate-500 font-bold">Manage accounts, roles, and access control</p>
                </div>
                <div className="relative flex-1 max-w-md">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input
                        type="text"
                        placeholder="Search users by name or email..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-12 pr-4 py-4 bg-white border border-slate-100 rounded-2xl outline-none focus:ring-2 ring-sapphire-100 font-bold"
                    />
                </div>
            </div>

            <div className="bg-white rounded-[2.5rem] border border-slate-100 shadow-xl overflow-hidden relative min-h-[400px]">
                {isLoading ? (
                    <div className="absolute inset-0 flex items-center justify-center bg-white/80 z-10">
                        <Loader2 className="w-8 h-8 text-sapphire-600 animate-spin" />
                    </div>
                ) : filteredUsers.length === 0 ? (
                    <div className="p-20 text-center">
                        <Users className="w-12 h-12 text-slate-200 mx-auto mb-4" />
                        <h4 className="text-xl font-black text-slate-400">No users found</h4>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-slate-50 border-b border-slate-100">
                                    <th className="px-8 py-4 text-[10px] font-black uppercase text-slate-400 tracking-widest">User Profile</th>
                                    <th className="px-8 py-4 text-[10px] font-black uppercase text-slate-400 tracking-widest">Contact</th>
                                    <th className="px-8 py-4 text-[10px] font-black uppercase text-slate-400 tracking-widest">Role & Status</th>
                                    <th className="px-8 py-4 text-[10px] font-black uppercase text-slate-400 tracking-widest">Joined</th>
                                    <th className="px-8 py-4 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50">
                                {filteredUsers.map((user) => (
                                    <motion.tr
                                        key={user.id}
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        className="hover:bg-slate-50/50 transition-colors group"
                                    >
                                        <td className="px-8 py-6">
                                            <div className="flex items-center gap-4">
                                                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sapphire-500 to-indigo-600 flex items-center justify-center text-white font-black shadow-lg">
                                                    {user.name.charAt(0)}
                                                </div>
                                                <div>
                                                    <p className="font-black text-slate-800">{user.name}</p>
                                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">ID: #{user.id}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-8 py-6">
                                            <div className="space-y-1">
                                                <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                                                    <Mail className="w-3 h-3" />
                                                    {user.email}
                                                </div>
                                                <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                                                    <Phone className="w-3 h-3" />
                                                    {user.phone || 'No phone'}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-8 py-6">
                                            <div className="flex flex-col gap-2">
                                                <span className={cn("inline-block px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest w-fit",
                                                    user.role === 'admin' ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"
                                                )}>
                                                    {user.role}
                                                </span>
                                                <span className={cn("inline-block px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest w-fit",
                                                    user.banned_until ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"
                                                )}>
                                                    {user.banned_until ? 'BANNED' : 'ACTIVE'}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-8 py-6">
                                            <p className="text-xs font-bold text-slate-400">{new Date(user.created_at).toLocaleDateString()}</p>
                                        </td>
                                        <td className="px-8 py-6 text-right">
                                            <div className="flex items-center justify-end gap-2">
                                                <button
                                                    onClick={() => handleBan(user.id, !!user.banned_until)}
                                                    title={user.banned_until ? "Unban User" : "Ban User"}
                                                    className={cn("p-2 rounded-xl transition-all border border-slate-50",
                                                        user.banned_until ? "bg-emerald-50 text-emerald-600 hover:bg-emerald-100" : "bg-amber-50 text-amber-600 hover:bg-amber-100"
                                                    )}
                                                >
                                                    {user.banned_until ? <UserCheck className="w-5 h-5" /> : <UserX className="w-5 h-5" />}
                                                </button>
                                                <button
                                                    onClick={() => handleDelete(user.id)}
                                                    title="Delete User"
                                                    className="p-2 bg-red-50 text-red-600 hover:bg-red-100 rounded-xl transition-all border border-slate-50"
                                                >
                                                    <Trash2 className="w-5 h-5" />
                                                </button>
                                            </div>
                                        </td>
                                    </motion.tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};

export default UserManagement;
