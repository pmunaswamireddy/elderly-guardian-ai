import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, Brain, Volume2, Loader2, Sparkles, Star } from 'lucide-react';
import { cn } from '../utils/cn';

export type AIState = 'idle' | 'continuous' | 'listening' | 'processing' | 'speaking';

interface AIAgentVisualizerProps {
    state: AIState;
    onClick: () => void;
    onLogVitals?: () => void;
    label?: string;
}

export const AIAgentVisualizer: React.FC<AIAgentVisualizerProps> = ({ state, onClick, onLogVitals, label }) => {
    const isListening = state === 'listening';
    const isProcessing = state === 'processing';
    const isSpeaking = state === 'speaking';
    const isContinuous = state === 'continuous';

    return (
        <div className="flex flex-col items-center justify-center py-12 relative">
            <div className="relative group">
                {/* Background Glows */}
                <AnimatePresence>
                    {(isListening || isSpeaking) && (
                        <motion.div
                            initial={{ scale: 0.8, opacity: 0 }}
                            animate={{ scale: 1.5, opacity: 0.15 }}
                            exit={{ scale: 0.8, opacity: 0 }}
                            className={cn(
                                "absolute inset-0 rounded-full blur-3xl",
                                isListening ? "bg-red-500" : "bg-sapphire-500"
                            )}
                        />
                    )}
                </AnimatePresence>

                {/* Animated Rings for Listening */}
                {isListening && (
                    <>
                        <motion.div
                            animate={{ scale: [1, 1.5], opacity: [0.5, 0] }}
                            transition={{ duration: 2, repeat: Infinity, ease: "easeOut" }}
                            className="absolute inset-0 rounded-full border-4 border-red-500/30"
                        />
                        <motion.div
                            animate={{ scale: [1, 2], opacity: [0.3, 0] }}
                            transition={{ duration: 2, repeat: Infinity, ease: "easeOut", delay: 0.5 }}
                            className="absolute inset-0 rounded-full border-2 border-red-400/20"
                        />
                    </>
                )}

                {/* Main Orb */}
                <motion.div
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={onClick}
                    className={cn(
                        "relative z-10 w-48 h-48 rounded-full flex items-center justify-center text-white shadow-[0_20px_60px_-15px_rgba(0,0,0,0.3)] cursor-pointer transition-all duration-700 overflow-hidden",
                        isListening ? "bg-red-500 shadow-red-200" :
                            isProcessing ? "bg-slate-900 shadow-slate-200" :
                                isSpeaking ? "bg-emerald-500 shadow-emerald-200" :
                                    isContinuous ? "bg-sapphire-600 shadow-sapphire-200" :
                                        "bg-sapphire-500 shadow-sapphire-200"
                    )}
                >
                    {/* Breathing Animation for Continuous Mode */}
                    {isContinuous && !isListening && (
                        <motion.div
                            animate={{ opacity: [0.3, 0.6, 0.3] }}
                            transition={{ duration: 3, repeat: Infinity }}
                            className="absolute inset-0 bg-white/10"
                        />
                    )}

                    {/* Content based on state */}
                    <AnimatePresence mode="wait">
                        <motion.div
                            key={state}
                            initial={{ scale: 0.5, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.5, opacity: 0 }}
                            className="flex flex-col items-center"
                        >
                            {isListening && <Mic className="w-24 h-24 animate-pulse" />}
                            {isProcessing && <Loader2 className="w-24 h-24 animate-spin" />}
                            {isSpeaking && <Volume2 className="w-24 h-24" />}
                            {isContinuous && !isListening && !isProcessing && !isSpeaking && (
                                <div className="relative">
                                    <Brain className="w-24 h-24" />
                                    <Sparkles className="absolute -top-2 -right-2 w-8 h-8 text-yellow-300 animate-bounce" />
                                </div>
                            )}
                            {state === 'idle' && <Brain className="w-24 h-24" />}
                        </motion.div>
                    </AnimatePresence>

                    {/* Sound Waves for Speaking */}
                    {isSpeaking && (
                        <div className="absolute bottom-10 flex gap-1 items-end h-8">
                            {[0.4, 0.8, 0.6, 1, 0.7, 0.9, 0.5].map((h, i) => (
                                <motion.div
                                    key={i}
                                    animate={{ height: [`${h * 20}%`, `${h * 100}%`, `${h * 20}%`] }}
                                    transition={{ duration: 0.5, repeat: Infinity, delay: i * 0.1 }}
                                    className="w-1.5 bg-white rounded-full"
                                />
                            ))}
                        </div>
                    )}
                </motion.div>
            </div>

            {/* Labels */}
            <div className="mt-10 text-center">
                <AnimatePresence mode="wait">
                    <motion.div
                        key={state}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="space-y-2"
                    >
                        <span className={cn(
                            "px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-[0.2em] shadow-sm",
                            isListening ? "bg-red-100 text-red-600" :
                                isProcessing ? "bg-slate-100 text-slate-600" :
                                    isSpeaking ? "bg-emerald-100 text-emerald-600" :
                                        isContinuous ? "bg-sapphire-100 text-sapphire-600" :
                                            "bg-slate-50 text-slate-400"
                        )}>
                            {isListening ? "Listening..." :
                                isProcessing ? "Thinking..." :
                                    isSpeaking ? "Speaking..." :
                                        isContinuous ? "Always Active" : "Manual Mode"}
                        </span>

                        <p className="text-slate-400 font-bold max-w-sm mt-4">
                            {label || (
                                isListening ? "I'm listening, go ahead..." :
                                    isProcessing ? "Just a moment, processing your request..." :
                                        isSpeaking ? "Here's what I found..." :
                                            "Click the orb or say 'Hey Guardian' to start"
                            )}
                        </p>
                    </motion.div>
                </AnimatePresence>
            </div>

            {/* Quick Actions */}
            {onLogVitals && (
                <motion.button
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={onLogVitals}
                    className="mt-6 px-8 py-3 bg-red-50 hover:bg-red-100 text-red-600 rounded-2xl flex items-center gap-2 border-2 border-red-500/20 shadow-sm transition-all group"
                >
                    <div className="w-6 h-6 bg-red-500 rounded-lg flex items-center justify-center text-white scale-90 group-hover:scale-100 transition-transform">
                        <Star className="w-3.5 h-3.5 fill-white" />
                    </div>
                    <span className="text-xs font-black uppercase tracking-widest">Log My Vitals</span>
                </motion.button>
            )}
        </div>
    );
};
