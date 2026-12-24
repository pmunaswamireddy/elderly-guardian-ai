import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, User, Bell, Mic, Smartphone, Globe, Save, Volume2 } from 'lucide-react';
import ToggleSwitch from './ToggleSwitch';

interface UserSettings {
	name?: string;
	phone?: string | null;
	emergency_contact_name?: string;
	emergency_contact_phone?: string;
	preferred_language?: string;
	voice_enabled?: boolean;
	ai_enabled?: boolean;
	voice_reminders_enabled?: boolean;
	ai_language?: string;
	preferred_voice_uri?: string;
	ai_always_active?: boolean;
	ai_voice_model?: string;
	ai_voice_pitch?: number;
	ai_voice_clarity?: number;
	location_sharing_enabled?: boolean;
	simple_mode?: boolean;
}

interface SettingsModalProps {
	isOpen: boolean;
	onClose: () => void;
	userSettings: UserSettings;
	onSave: (s: Partial<UserSettings>) => void;
	isSimpleMode?: boolean;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose, userSettings, onSave, isSimpleMode }) => {
	const [form, setForm] = useState<Partial<UserSettings>>({});
	const [activeSection, setActiveSection] = useState<'profile' | 'preferences'>('profile');
	const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

	useEffect(() => {
		const t = setTimeout(() => setForm(userSettings || {}), 0);
		return () => clearTimeout(t);
	}, [userSettings, isOpen]);

	useEffect(() => {
		const loadVoices = () => {
			const vs = window.speechSynthesis.getVoices();
			setVoices(vs);
		};
		loadVoices();
		window.speechSynthesis.onvoiceschanged = loadVoices;
		return () => { window.speechSynthesis.onvoiceschanged = null; };
	}, []);

	const filteredVoices = voices.filter(v =>
		v.lang.startsWith((form.preferred_language || 'en').split('-')[0]) ||
		v.lang.startsWith('en') // Always offer English fallback
	);

	if (!isOpen) return null;

	const handleSave = () => {
		onSave(form);
		onClose();
	};

	return (
		<AnimatePresence>
			{isOpen && (
				<div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ perspective: '1000px' }}>
					{/* Backdrop */}
					<motion.div
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						exit={{ opacity: 0 }}
						onClick={onClose}
						className="absolute inset-0 bg-black/60 backdrop-blur-sm"
					/>

					{/* Modal Content */}
					<motion.div
						initial={{ scale: 0.9, opacity: 0, rotateX: 10 }}
						animate={{ scale: 1, opacity: 1, rotateX: 0 }}
						exit={{ scale: 0.9, opacity: 0, rotateX: 10 }}
						transition={{ type: "spring", duration: 0.5 }}
						className="relative w-full max-w-2xl bg-white/80 backdrop-blur-xl border border-white/40 shadow-2xl rounded-3xl overflow-hidden flex flex-col md:flex-row max-h-[90vh] md:max-h-[600px]"
						onClick={(e) => e.stopPropagation()}
					>
						{/* Sidebar (Desktop) / Topbar (Mobile) */}
						<div className="bg-sapphire-50/50 p-6 md:w-64 border-b md:border-b-0 md:border-r border-white/20 flex flex-row md:flex-col gap-2 justify-between md:justify-start overflow-x-auto">
							<div>
								<h2 className="text-2xl font-bold bg-gradient-to-r from-sapphire-600 to-emerald-500 bg-clip-text text-transparent mb-1">Settings</h2>
								<p className="text-xs text-slate-500 hidden md:block mb-8">Personalize your experience</p>
							</div>

							<div className="flex flex-row md:flex-col gap-2">
								<button
									onClick={() => setActiveSection('profile')}
									className={`p-3 rounded-xl flex items-center gap-3 transition-all ${activeSection === 'profile' ? 'bg-white shadow-lg text-sapphire-600' : 'hover:bg-white/50 text-slate-600'}`}
								>
									<User className="w-5 h-5" />
									<span className="font-semibold">Profile</span>
								</button>
								<button
									onClick={() => setActiveSection('preferences')}
									className={`p-3 rounded-xl flex items-center gap-3 transition-all ${activeSection === 'preferences' ? 'bg-white shadow-lg text-sapphire-600' : 'hover:bg-white/50 text-slate-600'}`}
								>
									<Bell className="w-5 h-5" />
									<span className="font-semibold">Preferences</span>
								</button>
							</div>
						</div>

						{/* Main Content */}
						<div className="flex-1 p-6 md:p-8 overflow-y-auto bg-white/40">
							<div className="flex justify-between items-center mb-6">
								<h3 className="text-xl font-bold text-slate-800">
									{activeSection === 'profile' ? 'Profile Information' : 'App Preferences'}
								</h3>
								<button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
									<X className="w-6 h-6 text-slate-400" />
								</button>
							</div>

							<div className="space-y-6">
								{activeSection === 'profile' ? (
									<motion.div
										initial={{ opacity: 0, x: 20 }}
										animate={{ opacity: 1, x: 0 }}
										transition={{ duration: 0.3 }}
										className="space-y-4"
									>
										<div className="space-y-2">
											<label className="text-sm font-semibold text-slate-600 ml-1">Full Name</label>
											<div className="relative">
												<User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
												<input
													value={form.name || ''}
													onChange={(e) => setForm(s => ({ ...s, name: e.target.value }))}
													className="w-full pl-12 pr-4 py-3 bg-white/60 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-sapphire-500/20 focus:border-sapphire-500 outline-none transition-all"
													placeholder="John Doe"
												/>
											</div>
										</div>

										<div className="space-y-2">
											<label className="text-sm font-semibold text-slate-600 ml-1">Phone Number</label>
											<div className="relative">
												<Smartphone className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
												<input
													value={form.phone || ''}
													onChange={(e) => setForm(s => ({ ...s, phone: e.target.value }))}
													className="w-full pl-12 pr-4 py-3 bg-white/60 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-sapphire-500/20 focus:border-sapphire-500 outline-none transition-all"
													placeholder="+1 234 567 890"
												/>
											</div>
										</div>

										<div className="pt-4 border-t border-slate-200">
											<h4 className="text-sm font-bold text-red-500 uppercase tracking-wider mb-4">Emergency Contact</h4>
											<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
												<div className="space-y-2">
													<label className="text-xs font-semibold text-slate-500 ml-1">Contact Name</label>
													<input
														value={form.emergency_contact_name || ''}
														onChange={(e) => setForm(s => ({ ...s, emergency_contact_name: e.target.value }))}
														className="w-full px-4 py-3 bg-red-50/50 border border-red-100 rounded-2xl focus:ring-2 focus:ring-red-500/20 focus:border-red-500 outline-none transition-all"
														placeholder="Contact Name"
													/>
												</div>
												<div className="space-y-2">
													<label className="text-xs font-semibold text-slate-500 ml-1">Contact Phone</label>
													<input
														value={form.emergency_contact_phone || ''}
														onChange={(e) => setForm(s => ({ ...s, emergency_contact_phone: e.target.value }))}
														className="w-full px-4 py-3 bg-red-50/50 border border-red-100 rounded-2xl focus:ring-2 focus:ring-red-500/20 focus:border-red-500 outline-none transition-all"
														placeholder="Contact Phone"
													/>
												</div>
											</div>
										</div>
									</motion.div>
								) : (
									<motion.div
										initial={{ opacity: 0, x: 20 }}
										animate={{ opacity: 1, x: 0 }}
										transition={{ duration: 0.3 }}
										className="space-y-6"
									>
										<div className="space-y-2">
											<label className="text-sm font-semibold text-slate-600 ml-1">App Language</label>
											<div className="relative">
												<Globe className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
												<select
													value={form.preferred_language || 'en'}
													onChange={(e) => setForm(s => ({ ...s, preferred_language: e.target.value }))}
													className="w-full pl-12 pr-4 py-3 bg-white/60 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-sapphire-500/20 focus:border-sapphire-500 outline-none transition-all appearance-none cursor-pointer"
												>
													<option value="en">English (Default)</option>
													<option value="hi">Hindi (हिंदी)</option>
													<option value="ta">Tamil (தமிழ்)</option>
													<option value="te">Telugu (తెలుగు)</option>
													<option value="kn">Kannada (ಕನ್ನಡ)</option>
													<option value="ml">Malayalam (മലയാളം)</option>
													<option value="gu">Gujarati (ગુજરાતી)</option>
													<option value="bn">Bengali (বাংলা)</option>
													<option value="mr">Marathi (मराठी)</option>
													<option value="pa">Punjabi (ਪੰਜਾਬੀ)</option>
													<option value="ur">Urdu (اردو)</option>
													<option value="or">Odia (ଓଡ଼ିଆ)</option>
													<option value="bn">Bengali (বাংলা)</option>
													<option value="as">Assamese (অসমীয়া)</option>
													<option value="mai">Maithili (मैथिली)</option>
													<option value="sat">Santali (ᱥᱟᱱᱛᱟᱲᱤ)</option>
													<option value="ks">Kashmiri (کٲشُر)</option>
													<option value="ne">Nepali (नेपाली)</option>
													<option value="kok">Konkani (कोंकणी)</option>
													<option value="sd">Sindhi (سنڌي)</option>
													<option value="doi">Dogri (डोगरी)</option>
													<option value="mni">Manipuri (মণিপুরী)</option>
													<option value="brx">Bodo (बड़ो)</option>
													<option value="sa">Sanskrit (संस्कृतम्)</option>
												</select>
											</div>
										</div>

										{/* Always Active AI Toggle - Available in both modes */}
										<div className={`rounded-2xl border border-white transition-all duration-300 ${form.ai_always_active ? 'bg-emerald-50/50' : 'bg-white/60'}`}>
											<div className="flex items-center justify-between p-4">
												<div className="flex items-center gap-3">
													<div className="p-2 bg-emerald-100 text-emerald-600 rounded-xl">
														<Volume2 className="w-5 h-5" />
													</div>
													<div>
														<p className="font-bold text-slate-800">Always Active AI</p>
														<p className="text-xs text-slate-500">Keep AI assistant continuously listening</p>
													</div>
												</div>
												<ToggleSwitch
													isOn={!!form.ai_always_active}
													onToggle={() => setForm(s => ({ ...s, ai_always_active: !s.ai_always_active }))}
													color="bg-emerald-500"
												/>
											</div>
										</div>

										{/* AI Voice Settings - Available in both modes */}
										<div className="p-4 bg-white/60 rounded-2xl border border-white space-y-4">
											<div className="flex items-center gap-3 mb-3">
												<div className="p-2 bg-sapphire-100 text-sapphire-600 rounded-xl">
													<Volume2 className="w-5 h-5" />
												</div>
												<div>
													<p className="font-bold text-slate-800">AI Voice Settings</p>
													<p className="text-xs text-slate-500">Customize AI assistant voice quality</p>
												</div>
											</div>

											{/* Voice Model Selection */}
											<div className="space-y-2">
												<label className="text-xs font-semibold text-slate-600 ml-1">Voice Model</label>
												<select
													value={form.ai_voice_model || 'edge-neural'}
													onChange={(e) => setForm(s => ({ ...s, ai_voice_model: e.target.value }))}
													className="w-full px-3 py-2 bg-white rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-sapphire-500/20 outline-none cursor-pointer"
												>
													<option value="edge-neural">Edge Neural (Default)</option>
													<option value="edge-standard">Edge Standard</option>
													<option value="gemini-neural">Gemini Neural AI</option>
													<option value="gemini-enhanced">Gemini Enhanced HD</option>
												</select>
											</div>

											{/* Voice Pitch Control */}
											<div className="space-y-2">
												<div className="flex justify-between items-center">
													<label className="text-xs font-semibold text-slate-600 ml-1">Voice Pitch</label>
													<span className="text-xs text-slate-500">{form.ai_voice_pitch || 1.0}</span>
												</div>
												<input
													type="range"
													min="0.5"
													max="2.0"
													step="0.1"
													value={form.ai_voice_pitch || 1.0}
													onChange={(e) => setForm(s => ({ ...s, ai_voice_pitch: parseFloat(e.target.value) }))}
													className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-sapphire-500"
												/>
												<div className="flex justify-between text-xs text-slate-400">
													<span>Low</span>
													<span>Normal</span>
													<span>High</span>
												</div>
											</div>

											{/* Voice Clarity Control */}
											<div className="space-y-2">
												<div className="flex justify-between items-center">
													<label className="text-xs font-semibold text-slate-600 ml-1">Voice Clarity</label>
													<span className="text-xs text-slate-500">{form.ai_voice_clarity || 1.0}</span>
												</div>
												<input
													type="range"
													min="0.5"
													max="2.0"
													step="0.1"
													value={form.ai_voice_clarity || 1.0}
													onChange={(e) => setForm(s => ({ ...s, ai_voice_clarity: parseFloat(e.target.value) }))}
													className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-sapphire-500"
												/>
												<div className="flex justify-between text-xs text-slate-400">
													<span>Soft</span>
													<span>Clear</span>
													<span>Sharp</span>
												</div>
											</div>
										</div>

										{!isSimpleMode && (
											<div className="space-y-4">
												{/* Voice Selection - NEW */}
												<div className="space-y-2">
													<label className="text-sm font-semibold text-slate-600 ml-1">Preferred Voice</label>
													<div className="relative">
														<Volume2 className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
														<select
															value={form.preferred_voice_uri || ''}
															onChange={(e) => setForm(s => ({ ...s, preferred_voice_uri: e.target.value }))}
															className="w-full pl-12 pr-4 py-3 bg-white/60 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-sapphire-500/20 focus:border-sapphire-500 outline-none transition-all appearance-none cursor-pointer text-sm"
														>
															<option value="">Auto-Select Best Voice</option>
															{filteredVoices.map(v => (
																<option key={v.voiceURI} value={v.voiceURI}>
																	{v.name} ({v.lang})
																</option>
															))}
														</select>
													</div>
												</div>

												<div className="flex items-center justify-between p-4 bg-white/60 rounded-2xl border border-white">
													<div className="flex items-center gap-3">
														<div className="p-2 bg-emerald-100 text-emerald-600 rounded-xl">
															<Mic className="w-5 h-5" />
														</div>
														<div>
															<p className="font-bold text-slate-800">Voice Navigation</p>
															<p className="text-xs text-slate-500">Enable voice commands throughout the app</p>
														</div>
													</div>
													<ToggleSwitch
														isOn={!!form.voice_enabled}
														onToggle={() => setForm(s => ({ ...s, voice_enabled: !s.voice_enabled }))}
														color="bg-emerald-500"
													/>
												</div>

												<div className={`rounded-2xl border border-white transition-all duration-300 ${form.ai_enabled ? 'bg-sapphire-50/50' : 'bg-white/60'}`}>
													<div className="flex items-center justify-between p-4">
														<div className="flex items-center gap-3">
															<div className="p-2 bg-sapphire-100 text-sapphire-600 rounded-xl">
																<motion.div
																	animate={{ rotate: form.ai_enabled ? 360 : 0 }}
																	transition={{ duration: 2, repeat: form.ai_enabled ? Infinity : 0, ease: "linear" }}
																>
																	<Globe className="w-5 h-5" />
																</motion.div>
															</div>
															<div>
																<p className="font-bold text-slate-800">AI Assistant</p>
																<p className="text-xs text-slate-500">Enable Gemini-powered health insights</p>
															</div>
														</div>
														<ToggleSwitch
															isOn={!!form.ai_enabled}
															onToggle={() => setForm(s => ({ ...s, ai_enabled: !s.ai_enabled }))}
														/>
													</div>

													<AnimatePresence>
														{form.ai_enabled && (
															<motion.div
																initial={{ height: 0, opacity: 0 }}
																animate={{ height: 'auto', opacity: 1 }}
																exit={{ height: 0, opacity: 0 }}
																className="overflow-hidden"
															>
																<div className="px-4 pb-4 pt-0">
																	<div className="p-3 bg-white/50 rounded-xl border border-white/50 space-y-2">
																		<label className="text-xs font-semibold text-sapphire-700 ml-1">Assistant Language</label>
																		<select
																			value={form.ai_language || form.preferred_language || 'en'}
																			onChange={(e) => setForm(s => ({ ...s, ai_language: e.target.value }))}
																			className="w-full px-3 py-2 bg-white rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-sapphire-500/20 outline-none cursor-pointer"
																		>
																			<option value="en">English (Default)</option>
																			<option value="hi">Hindi (हिंदी)</option>
																			<option value="ta">Tamil (தமிழ்)</option>
																			<option value="te">Telugu (తెలుగు)</option>
																			<option value="kn">Kannada (ಕನ್ನಡ)</option>
																			<option value="ml">Malayalam (മലയാളം)</option>
																			<option value="gu">Gujarati (ગુજરાતી)</option>
																			<option value="bn">Bengali (বাংলা)</option>
																			<option value="mr">Marathi (मराठी)</option>
																			<option value="pa">Punjabi (ਪੰਜਾਬੀ)</option>
																			<option value="ur">Urdu (اردو)</option>
																			<option value="or">Odia (ଓଡ଼ିଆ)</option>
																			<option value="as">Assamese (অসমীয়া)</option>
																			<option value="mai">Maithili (मैथिली)</option>
																			<option value="sat">Santali (ᱥᱟᱱᱛᱟᱲᱤ)</option>
																			<option value="ks">Kashmiri (کٲشُر)</option>
																			<option value="ne">Nepali (नेपाली)</option>
																			<option value="kok">Konkani (कोंकणी)</option>
																			<option value="sd">Sindhi (سنڌي)</option>
																			<option value="doi">Dogri (डोगरी)</option>
																			<option value="mni">Manipuri (মণিপুরী)</option>
																			<option value="brx">Bodo (बड़ो)</option>
																			<option value="sa">Sanskrit (संस्कृतम्)</option>
																		</select>
																	</div>
																</div>
															</motion.div>
														)}
													</AnimatePresence>
												</div>

												<div className="flex items-center justify-between p-4 bg-white/60 rounded-2xl border border-white">
													<div className="flex items-center gap-3">
														<div className="p-2 bg-amber-100 text-amber-600 rounded-xl">
															<Bell className="w-5 h-5" />
														</div>
														<div>
															<p className="font-bold text-slate-800">Voice Reminders</p>
															<p className="text-xs text-slate-500">Speak out loud when medicines are due</p>
														</div>
													</div>
													<ToggleSwitch
														isOn={!!form.voice_reminders_enabled}
														onToggle={() => setForm(s => ({ ...s, voice_reminders_enabled: !s.voice_reminders_enabled }))}
														color="bg-amber-500"
													/>
												</div>

												<div className="flex items-center justify-between p-4 bg-white/60 rounded-2xl border border-white">
													<div>
														<p className="font-bold text-slate-800">Simple Mode</p>
														<p className="text-xs text-slate-500">Larger, higher-contrast layout for easier reading</p>
													</div>
													<ToggleSwitch
														isOn={form.simple_mode ?? true}
														onToggle={() => setForm(s => ({ ...s, simple_mode: !(s.simple_mode ?? true) }))}
														color="bg-sapphire-600"
													/>
												</div>

												<div className="flex items-center justify-between p-4 bg-white/60 rounded-2xl border border-white">
													<div>
														<p className="font-bold text-slate-800">Share Live Location (Opt-In)</p>
														<p className="text-xs text-slate-500">Allow caregivers/admins to see your location when active</p>
													</div>
													<ToggleSwitch
														isOn={!!form.location_sharing_enabled}
														onToggle={() => setForm(s => ({ ...s, location_sharing_enabled: !s.location_sharing_enabled }))}
														color="bg-emerald-600"
													/>
												</div>
											</div>
										)}
									</motion.div>
								)}
							</div>

							<div className="mt-8 pt-6 border-t border-slate-200/60 flex justify-end gap-3 sticky bottom-0 bg-white/0">
								<button
									onClick={onClose}
									className="px-6 py-3 text-slate-600 font-semibold hover:bg-slate-100 rounded-xl transition-colors"
								>
									Cancel
								</button>
								<button
									onClick={handleSave}
									className="px-8 py-3 bg-gradient-to-r from-sapphire-600 to-emerald-500 text-white font-bold rounded-xl shadow-lg shadow-sapphire-500/30 hover:shadow-xl hover:scale-105 transition-all flex items-center gap-2"
								>
									<Save className="w-5 h-5" />
									Save Changes
								</button>
							</div>
						</div>
					</motion.div>
				</div>
			)}
		</AnimatePresence>
	);
};

