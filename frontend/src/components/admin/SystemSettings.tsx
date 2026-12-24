import React, { useEffect, useState } from 'react';
import { Save, Globe, Palette, Shield, Zap, Mail, Link as LinkIcon, Loader2 } from 'lucide-react';
import { cn } from '../../utils/cn';
import { apiFetch } from '../../lib/api';
import type { ApiSuccessResponse, SiteSettings } from '../../types';

const SystemSettings: React.FC = () => {
    const [activeTab, setActiveTab] = useState<'branding' | 'security' | 'integrations'>('branding');
    const [settings, setSettings] = useState<SiteSettings | null>(null);
    const [saveMessage, setSaveMessage] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        apiFetch<SiteSettings>('/admin/settings')
            .then(data => {
                setSettings(data);
                setIsLoading(false);
            })
            .catch(err => {
                console.error("Error fetching settings:", err);
                setIsLoading(false);
            });
    }, []);

    const handleSave = () => {
        setIsSaving(true);
        if (!settings) { setIsSaving(false); return; }
        setSaveMessage(null);
        apiFetch<ApiSuccessResponse>('/admin/settings', {
            method: 'PUT',
            json: {
                branding: settings.branding,
                config: settings.config,
            },
        })
            .then(data => {
                if (data.success) {
                    setSaveMessage('Settings saved successfully!');
                }
                setIsSaving(false);
            })
            .catch(err => {
                console.error("Error saving settings:", err);
                setIsSaving(false);
            });
    };

    const updateBranding = (field: string, value: string) => {
        setSettings((prev) => ({
            branding: { ...(prev?.branding || {}), [field]: value },
            config: prev?.config || {},
        }));
    };

    const updateConfig = (field: string, value: boolean) => {
        setSettings((prev) => ({
            branding: prev?.branding || {},
            config: { ...(prev?.config || {}), [field]: value },
        }));
    };

    return (
        <div className="space-y-8">
            <div className="flex justify-between items-center">
                <div>
                    <h3 className="text-2xl font-black">System Control</h3>
                    <p className="text-slate-500 font-bold">Configure core platform behaviors and aesthetics</p>
                </div>
                <button
                    onClick={handleSave}
                    disabled={isSaving || isLoading}
                    className="px-8 py-4 bg-emerald-600 text-white rounded-2xl font-black flex items-center gap-2 hover:bg-emerald-700 transition-all shadow-xl shadow-emerald-200 disabled:opacity-50"
                >
                    {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                    {isSaving ? 'Saving...' : 'Save Changes'}
                </button>
            </div>

            <div className="flex gap-8 relative">
                {isLoading && (
                    <div className="absolute inset-0 bg-white/50 backdrop-blur-sm z-20 flex items-center justify-center rounded-[3rem]">
                        <Loader2 className="w-12 h-12 text-sapphire-600 animate-spin" />
                    </div>
                )}
                {saveMessage && (
                <div role="status" className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl text-sm font-bold">
                    {saveMessage}
                </div>
            )}

            {/* Navigation Sidebar */}
                <div className="w-64 space-y-2">
                    {[
                        { id: 'branding', label: 'Branding', icon: Palette },
                        { id: 'security', label: 'Security', icon: Shield },
                        { id: 'integrations', label: 'Integrations', icon: Zap },
                    ].map(tab => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id as 'branding' | 'security' | 'integrations')}
                            className={cn(
                                "w-full flex items-center gap-4 px-6 py-4 rounded-2xl font-black transition-all",
                                activeTab === tab.id ? "bg-white text-sapphire-600 shadow-xl" : "text-slate-400 hover:text-slate-600 hover:bg-slate-50"
                            )}
                        >
                            <tab.icon className="w-5 h-5" />
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* Content Area */}
                <div className="flex-1 glass-card p-10 bg-white border border-slate-100 rounded-[3rem] shadow-2xl min-h-[500px]">
                    {settings && activeTab === 'branding' && (
                        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                            <div>
                                <h4 className="text-xl font-black mb-6">Visual Identity</h4>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                    <div className="space-y-4">
                                        <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Site Name</label>
                                        <input
                                            type="text"
                                            value={settings.branding?.site_name || ''}
                                            onChange={(e) => updateBranding('site_name', e.target.value)}
                                            className="w-full p-4 bg-slate-50 border-none rounded-2xl font-bold focus:ring-2 ring-emerald-100 outline-none"
                                        />
                                    </div>
                                    <div className="space-y-4">
                                        <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Support Email</label>
                                        <input
                                            type="email"
                                            value={settings.branding?.email || ''}
                                            onChange={(e) => updateBranding('email', e.target.value)}
                                            className="w-full p-4 bg-slate-50 border-none rounded-2xl font-bold focus:ring-2 ring-emerald-100 outline-none"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div>
                                <h5 className="font-black text-slate-800 mb-4">Color Palette</h5>
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                    {[
                                        { label: 'Primary', field: 'primary_color', default: '#0ea5e9' },
                                        { label: 'Secondary', field: 'secondary_color', default: '#10b981' },
                                        { label: 'Surface', field: 'surface_color', default: '#f8fafc' },
                                        { label: 'Accent', field: 'accent_color', default: '#6366f1' },
                                    ].map(c => (
                                        <div key={c.label} className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                                            <div className="w-full h-12 rounded-xl mb-3" style={{ backgroundColor: settings.branding?.[c.field] || c.default }} />
                                            <span className="text-[10px] font-black uppercase text-slate-400">{c.label}</span>
                                            <input
                                                type="text"
                                                value={settings.branding?.[c.field] || c.default}
                                                onChange={(e) => updateBranding(c.field, e.target.value)}
                                                className="w-full bg-transparent border-none p-0 font-black text-xs text-slate-700 outline-none"
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {settings && activeTab === 'security' && (
                        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                            <h4 className="text-xl font-black">Security Protocols</h4>
                            <div className="space-y-4">
                                {[
                                    { label: 'Two-Factor Authentication', field: 'two_factor_enforced', desc: 'Enforce 2FA for all administrator accounts' },
                                    { label: 'Session Timeout', field: 'session_timeout_enabled', desc: 'Auto log-out after 30 minutes of inactivity' },
                                    { label: 'IP Whitelisting', field: 'ip_whitelist_enabled', desc: 'Restrict admin access to specific IP ranges' },
                                    { label: 'Audit Logging', field: 'audit_logging_enabled', desc: 'Detailed tracking of all system modifications' },
                                ].map(item => (
                                    <div key={item.label} className="flex items-center justify-between p-6 bg-slate-50 rounded-[2rem] border border-slate-100">
                                        <div>
                                            <p className="font-black text-slate-800">{item.label}</p>
                                            <p className="text-xs font-bold text-slate-400">{item.desc}</p>
                                        </div>
                                        <div
                                            onClick={() => updateConfig(item.field, !settings.config?.[item.field])}
                                            className={cn(
                                                "w-12 h-6 rounded-full relative transition-colors cursor-pointer",
                                                settings.config?.[item.field] ? "bg-emerald-500" : "bg-slate-300"
                                            )}
                                        >
                                            <div className={cn("absolute top-1 bg-white w-4 h-4 rounded-full transition-all", settings.config?.[item.field] ? "right-1" : "left-1")} />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {settings && activeTab === 'integrations' && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                            {[
                                { name: 'Google Analytics', field: 'google_analytics_active', desc: 'Track visitor traffic and user behavior', icon: Globe },
                                { name: 'SendGrid', field: 'sendgrid_active', desc: 'Transactional email automation', icon: Mail },
                                { name: 'Slack Notifications', field: 'slack_notifications_active', desc: 'Real-time system alerts to #ops channel', icon: Zap },
                                { name: 'Project CRM', field: 'project_crm_active', desc: 'Sync health data with clinical CRM', icon: LinkIcon },
                            ].map(item => (
                                <div key={item.name} className="p-8 bg-slate-50 rounded-[2.5rem] border border-slate-100 group">
                                    <div className="flex justify-between items-start mb-4">
                                        <div className="p-4 bg-white rounded-2xl shadow-sm text-slate-400 group-hover:text-sapphire-600 transition-colors">
                                            <item.icon className="w-6 h-6" />
                                        </div>
                                        <span
                                            onClick={() => updateConfig(item.field, !settings.config?.[item.field])}
                                            className={cn("text-[10px] font-black px-2 py-1 rounded-lg cursor-pointer transition-all",
                                                settings.config?.[item.field] ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-500"
                                            )}
                                        >
                                            {settings.config?.[item.field] ? 'ACTIVE' : 'DISABLED'}
                                        </span>
                                    </div>
                                    <h4 className="font-black text-slate-800">{item.name}</h4>
                                    <p className="text-xs font-bold text-slate-400 mt-1">{item.desc}</p>
                                    <button className="w-full mt-6 py-3 bg-white border border-slate-200 rounded-xl font-black text-xs hover:bg-slate-100 transition-all">Configure</button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default SystemSettings;
