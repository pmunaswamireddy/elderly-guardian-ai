import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Settings,
  Bell,
  Calendar,
  Pill,
  Activity,
  PhoneCall,
  Camera,
  Heart,
  Brain,
  LogOut,
  BarChart2,
  AlertCircle,
  ChevronRight,
  Eye,
  EyeOff,
  Shield,
  Users,
  Lock,
  MessageSquare,
  BarChart3,
  FileText,
  Image as ImageIcon,
  Monitor,
  Layout,
  MapPin,
  Cpu,
  UserCheck
} from 'lucide-react';
import { cn } from './utils/cn';
import { UIAutomation } from './utils/uiAutomation';

import PrescriptionUploader from './components/PrescriptionUploader';
import HealthReport from './components/HealthReport';
import VoiceBooking from './components/VoiceBooking';
import FacialAnalysis from './components/FacialAnalysis';
import DiseasePrediction from './components/DiseasePrediction';
import { SettingsModal } from './components/SettingsModal';
import { NotificationDropdown } from './components/NotificationDropdown';
import { ConfirmationModal } from './components/ConfirmationModal';
import VitalsMonitor from './components/VitalsMonitor';
import VitalsInput from './components/VitalsInput';
import { MedicineEntryModal } from './components/MedicineEntryModal';
import { MedicineList } from './components/MedicineList';
import { NetworkHelpModal } from './components/NetworkHelpModal';
import { MedicineReminderAlert } from './components/MedicineReminderAlert';
import { AIAgentVisualizer } from './components/AIAgentVisualizer';
import LocationTracker from './components/LocationTracker';

import AdminOverview from './components/admin/AdminOverview';
import ContentManager from './components/admin/ContentManager';
import MediaLibrary from './components/admin/MediaLibrary';
import SystemSettings from './components/admin/SystemSettings';
import AuditLogs from './components/admin/AuditLogs';
import UserManagement from './components/admin/UserManagement';
import CommunityChat from './components/CommunityChat';
import SystemMonitor from './components/admin/SystemMonitor';
import ModerationPanel from './components/admin/ModerationPanel';
import EvolutionCenter from './components/admin/EvolutionCenter';
import LiveUserMap from './components/admin/LiveUserMap';
import AdminProfile from './components/admin/AdminProfile';

import { apiFetch, apiFetchBlob, setAuthToken, setUnauthorizedHandler } from './lib/api';
import type {
  AdminSubTab,
  AIChatResponse,
  AppTab,
  Appointment,
  AppointmentsListResponse,
  AuthResponse,
  ConfirmModalState,
  Medicine,
  MedicinesListResponse,
  SpeechRecognitionConstructor,
  SpeechRecognitionEventLike,
  SpeechRecognitionInstance,
  SupportedLang,
  User,
  UserSettings,
  UserStatusResponse,
  Vitals,
  WindowWithBrowserAPIs,
} from './types';

declare global {
  interface Window {
    currentRecognition: SpeechRecognitionInstance | null;
    forceAIResponse: boolean;
    speechRestartTimer: ReturnType<typeof setTimeout> | null;
    onAudioEnded?: () => void;
  }
}

const winBrowser = window as WindowWithBrowserAPIs;
const SpeechRecognition: SpeechRecognitionConstructor | undefined =
  winBrowser.SpeechRecognition || winBrowser.webkitSpeechRecognition;

let currentAudio: HTMLAudioElement | null = null;
let sharedAudioCtx: AudioContext | null = null;

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtor = window.AudioContext || (window as WindowWithBrowserAPIs).webkitAudioContext;
  if (!AudioCtor) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => undefined);
  }
  return sharedAudioCtx;
}

const playNeuralAudio = async (text: string, lang: string, userId?: number) => {
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.src = '';
    } catch { /* ignore audio cleanup */ }
  }

  try {
    const blob = await apiFetchBlob('/api/generate-speech', {
      method: 'POST',
      json: { text, language: lang, user_id: userId },
      skipAuthRedirect: true,
    });
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    currentAudio = audio;
    audio.onended = () => {
      if (currentAudio) URL.revokeObjectURL(currentAudio.src);
      currentAudio = null;
      window.onAudioEnded?.();
    };
    await audio.play();
    return true;
  } catch (e) {
    console.warn("Neural TTS failed, falling back to local:", e);
    return false;
  }
};

function detectLangFromText(text: string): SupportedLang {
  const lower = text.toLowerCase();
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta';
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn';
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml';
  if (/[\u0980-\u09FF]/.test(text)) return 'bn';
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu';
  if (/[\u0A00-\u0A7F]/.test(text)) return 'pa';
  if (/[\u0B00-\u0B7F]/.test(text)) return 'or';
  if (/[\u0600-\u06FF]/.test(text)) return 'ur';

  const hi_keywords = ['namaste', 'kaise', 'kya', 'hai', 'main', 'mujhe', 'karna', 'batao', 'dawa'];
  const ta_keywords = ['vanakkam', 'epdi', 'irukinga', 'saptinga', 'marundhu', 'mathirai'];
  const te_keywords = ['namaskaram', 'ela', 'unnavu', 'unnara', 'mandhu'];

  const scores = { hi: 0, ta: 0, te: 0, kn: 0, ml: 0, en: 0 };
  const words = lower.split(/\s+/);
  words.forEach(word => {
    if (hi_keywords.includes(word)) scores.hi += 2;
    if (ta_keywords.includes(word)) scores.ta += 2;
    if (te_keywords.includes(word)) scores.te += 2;
  });

  let maxScore = 0;
  let detected: SupportedLang = 'en';
  (Object.keys(scores) as (keyof typeof scores)[]).forEach(lang => {
    if (scores[lang] > maxScore) {
      maxScore = scores[lang];
      detected = lang as SupportedLang;
    }
  });
  return maxScore < 1 ? 'en' : detected;
}


const langToSpeechCode = (lang: SupportedLang): string => {
  const map: Record<SupportedLang, string> = {
    en: 'en-US', hi: 'hi-IN', ta: 'ta-IN', te: 'te-IN', kn: 'kn-IN', ml: 'ml-IN',
    bn: 'bn-IN', gu: 'gu-IN', mr: 'mr-IN', pa: 'pa-IN', or: 'or-IN', ur: 'ur-IN',
    as: 'as-IN', mai: 'hi-IN', sat: 'hi-IN', ks: 'ur-IN', ne: 'ne-IN', kok: 'kok-IN',
    sd: 'hi-IN', doi: 'hi-IN', mni: 'bn-IN', brx: 'hi-IN', sa: 'hi-IN'
  };
  return map[lang] || 'en-US';
};



const App: React.FC = () => {
  const [isSimpleMode, setIsSimpleMode] = useState(true);
  const [sosNotice, setSosNotice] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [adminSubTab, setAdminSubTab] = useState<AdminSubTab>('overview');
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [vitals, setVitals] = useState<Vitals>({
    bp: { systolic: 0, diastolic: 0, last_checked: 'Never' },
    sugar: { level: 0, last_checked: 'Never' },
    heart_rate: { bpm: 0, last_checked: 'Never' }
  });

  const fetchMedicines = async () => {
    if (!currentUser) return;
    try {
      const userId = currentUser.id ?? currentUser.user_id;
      const data = await apiFetch<MedicinesListResponse>('/medicines', { params: { user_id: userId } });
      setMedicines(Array.isArray(data.medicines) ? data.medicines : []);
    } catch (err) {
      console.error("Error fetching medicines:", err);
      setMedicines([]); // Set empty array on error
    }
  };

  const fetchAppointments = async () => {
    if (!currentUser) return;
    try {
      const userId = currentUser.id ?? currentUser.user_id;
      const data = await apiFetch<AppointmentsListResponse>('/appointments', { params: { user_id: userId } });
      setAppointments(Array.isArray(data.appointments) ? data.appointments : []);
    } catch { /* ignore transient fetch errors */ }
  };
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [continuousListening, setContinuousListening] = useState(false);
  const continuousListeningRef = useRef(false);
  const recognitionStateRef = useRef<'IDLE' | 'STARTING' | 'LISTENING' | 'STOPPING'>('IDLE');
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showVitalsForm, setShowVitalsForm] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '', phone: '' });
  const [authError, setAuthError] = useState('');
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [confirmModal, setConfirmModal] = useState<ConfirmModalState | null>(null);
  const [activeAlertMed, setActiveAlertMed] = useState<Medicine | null>(null);
  const activeAlertMedRef = useRef<Medicine | null>(null);
  useEffect(() => { activeAlertMedRef.current = activeAlertMed; }, [activeAlertMed]);
  const medicinesRef = useRef<Medicine[]>([]);
  useEffect(() => { medicinesRef.current = medicines; }, [medicines]);

  const [showMedModal, setShowMedModal] = useState(false);
  const [editingMed, setEditingMed] = useState<Medicine | null>(null);
  const [showNetworkHelp, setShowNetworkHelp] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const isSpeakingRef = useRef(false);
  useEffect(() => { isSpeakingRef.current = isSpeaking; }, [isSpeaking]);

  const [isProcessing, setIsProcessing] = useState(false);
  const [aiResponse, setAiResponse] = useState('');

  useEffect(() => {
    continuousListeningRef.current = continuousListening;
    if (continuousListening && !isListening) {
      startListening();
    } else if (!continuousListening && isListening) {
      stopListening();
    }
  }, [continuousListening]);

  useEffect(() => {
    if (currentUser?.ai_always_active !== undefined) {
      setContinuousListening(!!currentUser.ai_always_active);
    }
    if (currentUser?.simple_mode !== undefined) {
      setIsSimpleMode(!!currentUser.simple_mode);
    }
  }, [currentUser?.ai_always_active, currentUser?.simple_mode]);

  const handleLogout = () => {
    setAuthToken(null);
    localStorage.removeItem('user');
    setCurrentUser(null);
    setIsLoggedIn(false);
    setActiveTab('home');
    setIsInitialLoad(true);
  };

  useEffect(() => {
    setUnauthorizedHandler(() => {
      localStorage.removeItem('user');
      setCurrentUser(null);
      setIsLoggedIn(false);
      setAuthError('Your session expired. Please sign in again.');
    });
    try {
      const savedUser = localStorage.getItem('user');
      if (savedUser) {
        const parsed = JSON.parse(savedUser) as User;
        if (parsed && typeof parsed.id === 'number') {
          setCurrentUser(parsed);
          setIsLoggedIn(true);
        } else {
          localStorage.removeItem('user');
        }
      }
    } catch {
      localStorage.removeItem('user');
    }
    return () => setUnauthorizedHandler(null);
  }, []);

  // Poll for User Status Updates (Role changes)
  useEffect(() => {
    if (!currentUser) return;
    const interval = setInterval(async () => {
      try {
        const data = await apiFetch<UserStatusResponse>(`/api/users/${currentUser.id}/status`);
        if (data.role !== currentUser.role) {
          const updatedUser: User = { ...currentUser, role: data.role };
          setCurrentUser(updatedUser);
          localStorage.setItem('user', JSON.stringify(updatedUser));
        }
      } catch {
        // Suppress transient status polling noise
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [currentUser]);

  const fetchVitals = async () => {
    if (!currentUser) return;
    try {
      // Robust ID retrieval
      const userId = currentUser.id ?? currentUser.user_id;
      if (!userId) {
        console.error("No valid user ID found for fetching vitals");
        return;
      }

      const data = await apiFetch<Vitals>('/api/vitals', { params: { user_id: userId } });
      setVitals({
        bp: {
          systolic: Number(data.bp?.systolic ?? 0),
          diastolic: Number(data.bp?.diastolic ?? 0),
          last_checked: String(data.bp?.last_checked || 'Never'),
        },
        sugar: {
          level: Number(data.sugar?.level ?? 0),
          last_checked: String(data.sugar?.last_checked || 'Never'),
        },
        heart_rate: {
          bpm: Number(data.heart_rate?.bpm ?? 0),
          last_checked: String(data.heart_rate?.last_checked || 'Never'),
        },
      });
    } catch (e) {
      console.warn("Failed to fetch vitals:", e);
    }
  };

  useEffect(() => {
    if (isInitialLoad && currentUser) {
      setIsInitialLoad(false);
      fetchVitals();
      fetchMedicines();
      fetchAppointments();
      if (currentUser?.ai_always_active) {
        setContinuousListening(true);
        setTimeout(() => startListening(), 1000);
      }
    }
  }, [currentUser, isInitialLoad]);

  // Track processed reminder stages per day across re-renders/fetches to prevent duplicates
  const processedRemindersRef = useRef<Set<string>>(new Set());

  const checkReminders = () => {
    const meds = medicinesRef.current;
    if (!meds || meds.length === 0) return;

    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const todayStr = now.toDateString();

    meds.forEach((med) => {
      if (med.taken) return;
      const parts = med.time.split(':').map(Number);
      if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return;
      const diffMinutes = nowMinutes - (parts[0] * 60 + parts[1]);

      // Catch-up window handles browser tab sleep / late opens without skipping doses
      if (diffMinutes < 0 || diffMinutes >= 30) return;

      const dueKey = `${todayStr}_${med.id}_due`;
      const gentleKey = `${todayStr}_${med.id}_gentle`;
      const urgentKey = `${todayStr}_${med.id}_urgent`;
      const missedKey = `${todayStr}_${med.id}_missed`;

      if (diffMinutes >= 6 && !processedRemindersRef.current.has(missedKey)) {
        processedRemindersRef.current.add(missedKey);
        if (activeAlertMedRef.current?.id === med.id) setActiveAlertMed(null);
        void speak(`I haven't received confirmation for ${med.name}, so I am marking it as missed for now.`, 'en');
        void apiFetch(`/medicines/${med.id}/missed`, { method: 'POST' })
          .then(() => fetchMedicines())
          .catch(() => undefined);
      } else if (diffMinutes >= 4 && !processedRemindersRef.current.has(urgentKey)) {
        processedRemindersRef.current.add(urgentKey);
        setActiveAlertMed(med);
        playSound('alert');
        void speak(`Urgent reminder: You have not taken ${med.name} yet. Please take ${med.dosage} now.`, 'en');
      } else if (diffMinutes >= 2 && !processedRemindersRef.current.has(gentleKey)) {
        processedRemindersRef.current.add(gentleKey);
        setActiveAlertMed(med);
        playSound('alert');
        void speak(`Gentle reminder: You need to take ${med.name}. Remember, take ${med.dosage}.`, 'en');
      } else if (diffMinutes >= 0 && !processedRemindersRef.current.has(dueKey)) {
        processedRemindersRef.current.add(dueKey);
        setActiveAlertMed(med);
        playSound('alert');
        const mealText = med.after_meal ? 'after your meal' : 'before your meal';
        const greeting = currentUser?.name ? `Hello ${currentUser.name.split(' ')[0]}, ` : '';
        void speak(`${greeting}it is time for your medication. Please take ${med.dosage} of ${med.name}, ${mealText}.`, 'en');
      }
    });
  };

  useEffect(() => {
    if (!currentUser) return;
    const interval = setInterval(() => {
      void fetchVitals();
      void fetchMedicines();
      void fetchAppointments();
      checkReminders();
    }, 30000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id]);

  const playSound = (type: string) => {
    try {
      const audioContext = getSharedAudioContext();
      if (!audioContext) return;
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();
      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);
      switch (type) {
        case 'click': oscillator.frequency.value = 800; break;
        case 'success': oscillator.frequency.value = 1200; break;
        case 'alert': oscillator.frequency.value = 400; break;
        default: oscillator.frequency.value = 600;
      }
      gainNode.gain.value = 0.1;
      oscillator.start();
      oscillator.stop(audioContext.currentTime + 0.1);
    } catch { /* ignore audio playback failure */ }
  };

  const speak = async (text: string, language?: SupportedLang) => {
    if (currentAudio) { try { currentAudio.pause(); currentAudio.src = ''; } catch { /* ignore */ } }
    speechSynthesis.cancel();

    if (!text) return;
    const lang = language || 'en';
    const locale = langToSpeechCode(lang);

    console.log(`[SPEAK] ${text} (${lang})`);

    // Stop listening while speaking to prevent feedback
    if (window.currentRecognition) {
      try {
        recognitionStateRef.current = 'STOPPING';
        window.currentRecognition.stop();
      } catch { /* ignore */ }
    }

    setIsSpeaking(true);
    const success = await playNeuralAudio(text, lang, currentUser?.id);
    if (!success) {
      console.log(`[SPEAK] Falling back to Web Speech API`);
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = locale;
      utterance.rate = 1.0;
      utterance.onend = () => {
        setIsSpeaking(false);
        // Rely on recognition.onend for the restart loop
      };
      speechSynthesis.speak(utterance);
    } else {
      window.onAudioEnded = () => {
        setIsSpeaking(false);
        // Rely on recognition.onend for the restart loop
      };
    }
  };

  const startListening = async () => {
    if (!SpeechRecognition) {
      console.warn("[SPEECH] Web Speech API not supported");
      return;
    }

    // GUARD: Prevent overlapping recognition starts
    if (recognitionStateRef.current !== 'IDLE') {
      console.log(`[SPEECH] Cannot start: State is ${recognitionStateRef.current}`);
      return;
    }

    console.log(`[SPEECH] Starting fresh recognition instance...`);
    recognitionStateRef.current = 'STARTING';

    const recognition = new SpeechRecognition();
    window.currentRecognition = recognition;
    recognition.continuous = true;
    recognition.interimResults = true;

    // Standardize Language Code for Browser
    const preferredLang = (currentUser?.preferred_language as SupportedLang) || 'en';
    recognition.lang = langToSpeechCode(preferredLang);

    recognition.onstart = () => {
      console.log(`[SPEECH] Recognition Active`);
      recognitionStateRef.current = 'LISTENING';
      setIsListening(true);
    };

    recognition.onresult = async (event: SpeechRecognitionEventLike) => {
      let finalTranscript = '';
      let interimTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) finalTranscript += event.results[i][0].transcript;
        else interimTranscript += event.results[i][0].transcript;
      }

      if (interimTranscript) setAiResponse(interimTranscript);

      if (!finalTranscript) return;
      console.log(`[SPEECH] Final: "${finalTranscript}"`);

      const transcriptLower = finalTranscript.toLowerCase().trim();
      const wakeWords = ['hey g', 'hey guardian', 'गार्जियन', 'காப்பாளர்', 'గార్డియన్', 'assistant', 'guardian', 'hey g!'];
      const stopWords = ['stop', 'बंद करो', 'निकालो', 'exit', 'quit', 'stop listening'];

      if (stopWords.some(w => transcriptLower.includes(w))) {
        speak("Stopping assistant", 'en');
        stopListening();
        setAiResponse('');
        return;
      }

      // --- VOICE COMMAND FOR MEDICINE CONFIRMATION ---
      const takenKeywords = ['taken', 'took', 'done', 'consumed', 'finished', 'had it'];
      // FIX: Use Ref to access latest state inside callback closure
      if (activeAlertMedRef.current && takenKeywords.some(w => transcriptLower.includes(w))) {
        console.log("[VOICE] Detected medicine confirmation via voice");
        speak(`Great job taking your ${activeAlertMedRef.current.name}. Logging it now.`, 'en');

        // Call Backend
        void apiFetch(`/medicines/${activeAlertMedRef.current.id}/taken`, { method: 'POST' })
          .then(() => {
            setActiveAlertMed(null);
            void fetchMedicines();
          })
          .catch(() => undefined);
        return; // Stop processing, do not send to AI
      }

      const hasWakeWord = wakeWords.some(w => transcriptLower.includes(w)) || transcriptLower === 'g';
      const shouldProcess = !continuousListeningRef.current || window.forceAIResponse || hasWakeWord;

      if (shouldProcess) {
        window.forceAIResponse = false;
        setIsProcessing(true);
        setAiResponse('Thinking...');
        const detected = detectLangFromText(finalTranscript);

        try {
          const data = await apiFetch<AIChatResponse>('/ai/chat', {
            method: 'POST',
            json: {
              text: finalTranscript,
              user_id: currentUser?.id,
              language: detected,
            },
          });
          setIsProcessing(false);

          if (data.intent === 'navigate' || data.intent === 'ui_navigate') {
            const target = data.parameters?.target || data.parameters?.destination || data.parameters?.id;
            if (target) UIAutomation.navigate(target);
          } else if (data.intent === 'update_settings') {
            const newLang = data.parameters?.preferred_language;
            if (newLang && currentUser) {
              void handleUpdateSettings({ preferred_language: newLang });
            }
          } else if (data.intent === 'ui_click') {
            UIAutomation.clickElement(data.parameters?.identifier || data.parameters?.target || '');
          } else if (data.intent === 'ui_fill_form') {
            UIAutomation.fillField(data.parameters?.field_name || '', data.parameters?.value || '');
          }

          const responseText = data.response_text || data.response;
          setAiResponse(responseText);
          void speak(responseText, detected);
        } catch {
          setIsProcessing(false);
          setAiResponse('Sorry, I encountered an error.');
        }
      }
    };

    recognition.onerror = (event: { error: string }) => {
      console.error(`[SPEECH RECOGNITION ERROR] ${event.error}`);
      if (event.error === 'not-allowed') {
        const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
        if (!isLocalhost) {
          setShowNetworkHelp(true);
        } else {
          console.warn("Microphone access denied. If using non-localhost, ensure HTTPS is used.");
        }
        setContinuousListening(false);
        continuousListeningRef.current = false;
      }
    };

    recognition.onend = () => {
      console.log(`[SPEECH] Recognition ended. State was: ${recognitionStateRef.current}`);
      setIsListening(false);
      recognitionStateRef.current = 'IDLE';

      // Clear reference
      if (window.currentRecognition === recognition) {
        window.currentRecognition = null;
      }

      // Restart ONLY if continuous is ON and we are NOT speaking (uses ref to avoid stale closure)
      if (continuousListeningRef.current && !isSpeakingRef.current) {
        if (window.speechRestartTimer) clearTimeout(window.speechRestartTimer);
        const restartTimer = setTimeout(() => {
          if (continuousListeningRef.current && !isSpeakingRef.current && recognitionStateRef.current === 'IDLE') {
            void startListening();
          }
        }, 1500);
        window.speechRestartTimer = restartTimer;
      }
    };
    try { recognition.start(); } catch { setIsListening(false); recognitionStateRef.current = 'IDLE'; }
  };

  const stopListening = () => {
    setContinuousListening(false);
    setIsListening(false);
    if (window.speechRestartTimer) clearTimeout(window.speechRestartTimer);
    if (window.currentRecognition) {
      try { window.currentRecognition.stop(); } catch { /* ignore */ }
      window.currentRecognition = null;
    }
  };

  const handleEditMed = (med: Medicine) => {
    setEditingMed(med);
    setShowMedModal(true);
  };

  const handleDeleteMed = async (id: number) => {
    setConfirmModal({
      title: 'Delete Medicine?',
      message: 'This will remove it from your schedule permanently.',
      onConfirm: async () => {
        await apiFetch(`/medicines/${id}`, { method: 'DELETE' });
        await fetchMedicines();
        setConfirmModal(null);
        void speak('Medicine deleted.', 'en');
      },
      type: 'danger',
    });
  };

  const handleMarkTakenList = async (id: number) => {
    try {
      await apiFetch(`/medicines/${id}/taken`, { method: 'POST' });
      await fetchMedicines();
      void speak('Marked as taken.', 'en');
    } catch (err) {
      console.error('Failed to mark medicine taken:', err);
    }
  };

  const handleUpdateSettings = async (newSettings: Partial<UserSettings>) => {
    if (!currentUser) return;
    try {
      const updatedUser: User = { ...currentUser, ...newSettings };
      setCurrentUser(updatedUser);
      if (newSettings.simple_mode !== undefined) setIsSimpleMode(!!newSettings.simple_mode);
      localStorage.setItem('user', JSON.stringify(updatedUser));
      await apiFetch(`/api/settings/${currentUser.id}`, {
        method: 'PUT',
        json: newSettings,
      });
      setSosNotice(null);
    } catch (err) {
      console.error('Settings failed to sync:', err);
      setSosNotice('Settings saved locally, but failed to sync to the server.');
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsAuthenticating(true);
    setAuthError('');
    try {
      const endpoint = authMode === 'signin' ? '/api/login' : '/api/signup';
      const payload = authMode === 'signin'
        ? { name_or_email: authForm.email, password: authForm.password }
        : { name: authForm.name, email: authForm.email, password: authForm.password, phone: authForm.phone };

      const data = await apiFetch<AuthResponse>(endpoint, {
        method: 'POST',
        json: payload,
        skipAuth: true,
        skipAuthRedirect: true,
      });

      if (data.success) {
        if (authMode === 'signup') {
          setAuthMode('signin');
          setAuthError('Account created successfully! Please sign in.');
        } else {
          setAuthToken(data.access_token);
          setCurrentUser(data.user);
          setIsLoggedIn(true);
          localStorage.setItem('user', JSON.stringify(data.user));
          playSound('success');
        }
      } else {
        setAuthError(data.detail || 'Authentication failed');
      }
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Connection error. Is the backend running?');
    } finally {
      setIsAuthenticating(false);
    }
  };

  if (isLoggedIn && !currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!isLoggedIn) {
    return (
      <div className="min-h-screen flex flex-col md:flex-row bg-white overflow-hidden">
        {/* Left Panel: Branding */}
        <div className="flex-1 p-12 md:p-24 flex flex-col justify-between text-white relative overflow-hidden min-h-[40vh] md:min-h-screen">
          <div className="absolute inset-0 z-0 bg-gradient-to-br from-sapphire-700 via-sapphire-800 to-emerald-900" />

          {/* Decorative Orbs */}
          <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-emerald-400 rounded-full blur-[150px] opacity-20 animate-pulse" />
          <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-sapphire-400 rounded-full blur-[150px] opacity-20" />

          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="z-10 flex items-center gap-4"
          >
            <div className="w-14 h-14 bg-white/5 rounded-2xl flex items-center justify-center border border-white/10 shadow-2xl" style={{ backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)' }}>
              <Heart className="w-10 h-10 text-emerald-400 fill-emerald-400/20" />
            </div>
            <span className="text-3xl font-black tracking-tighter premium-text-display">EG AI</span>
          </motion.div>

          <div className="z-10 mt-auto">
            <motion.h1
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="text-6xl md:text-8xl font-black mb-8 leading-[0.9] premium-text-display"
            >
              Welcome<br />
              Back, <span className="premium-text-serif font-light text-emerald-300">Guardian.</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
              className="text-xl md:text-2xl text-white/70 max-w-md font-medium leading-relaxed"
            >
              Your health isn't just a number. It's our priority. Let's make today safe and simple together.
            </motion.p>
          </div>
        </div>

        {/* Right Panel: Auth Form */}
        <div className="flex-1 flex items-center justify-center p-8 bg-slate-50 relative">
          <motion.div
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            className="w-full max-w-md space-y-8 p-8"
          >
            <div className="space-y-2">
              <h2 className="text-5xl font-black text-slate-900 tracking-tight">
                {authMode === 'signin' ? 'Sign In' : 'Sign Up'}
              </h2>
              <p className="text-slate-500 font-medium text-lg">
                {authMode === 'signin' ? 'Access your health dashboard.' : 'Start your journey to better health.'}
              </p>
            </div>

            {authError && (
              <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="p-4 bg-red-50 border border-red-100 text-red-600 rounded-2xl text-sm font-bold flex items-center gap-3">
                <AlertCircle className="w-5 h-5" />
                {authError}
              </motion.div>
            )}

            <form onSubmit={handleAuth} className="space-y-6">
              <AnimatePresence mode="wait">
                {authMode === 'signup' && (
                  <motion.div
                    key="signup-fields"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="space-y-6 overflow-hidden"
                  >
                    <motion.div
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.1 }}
                      className="space-y-1"
                    >
                      <label className="text-xs font-black text-sapphire-600 uppercase tracking-widest ml-1">Full Name</label>
                      <input placeholder="e.g. John Doe" required className="glass-input-light w-full focus:ring-2 focus:ring-sapphire-500/20" value={authForm.name} onChange={e => setAuthForm({ ...authForm, name: e.target.value })} />
                    </motion.div>
                    <motion.div
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.2 }}
                      className="space-y-1"
                    >
                      <label className="text-xs font-black text-sapphire-600 uppercase tracking-widest ml-1">Phone</label>
                      <input placeholder="e.g. +91 98765 43210" required className="glass-input-light w-full focus:ring-2 focus:ring-sapphire-500/20" value={authForm.phone} onChange={e => setAuthForm({ ...authForm, phone: e.target.value })} />
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>

              <motion.div
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.3 }}
                className="space-y-1"
              >
                <label className="text-xs font-black text-sapphire-600 uppercase tracking-widest ml-1">Email Address</label>
                <input placeholder="Enter your registered email" type="text" required className="glass-input-light w-full focus:ring-2 focus:ring-sapphire-500/20" value={authForm.email} onChange={e => setAuthForm({ ...authForm, email: e.target.value })} />
              </motion.div>

              <motion.div
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.4 }}
                className="space-y-1 relative"
              >
                <label className="text-xs font-black text-sapphire-600 uppercase tracking-widest ml-1">Password</label>
                <div className="relative">
                  <input
                    placeholder="Enter your password"
                    type={showPassword ? "text" : "password"}
                    required
                    className="glass-input-light w-full text-2xl tracking-widest placeholder:text-lg placeholder:tracking-normal focus:ring-2 focus:ring-sapphire-500/20 pr-14"
                    value={authForm.password}
                    onChange={e => setAuthForm({ ...authForm, password: e.target.value })}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-sapphire-600 transition-colors p-2"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </motion.div>



              <button type="submit" disabled={isAuthenticating} className="btn-premium w-full py-6 text-2xl group shadow-2xl flex items-center justify-center gap-3">
                {isAuthenticating ? 'Authenticating...' : (authMode === 'signin' ? 'Sign In' : 'Sign Up')}
                {!isAuthenticating && <ChevronRight className="w-6 h-6 group-hover:translate-x-1 transition-transform" />}
              </button>
            </form>

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => { setAuthMode(authMode === 'signin' ? 'signup' : 'signin'); setAuthError(''); }}
              className="w-full text-center py-4 rounded-2xl border-2 border-emerald-500/20 bg-emerald-50/50 text-emerald-700 font-extrabold uppercase tracking-widest text-sm shadow-sm transition-all hover:border-emerald-500/40 hover:text-emerald-800 hover:bg-emerald-100/50"
            >
              {authMode === 'signin' ? "Don't have an account? Sign Up Now" : "Already have an account? Sign In"}
            </motion.button>
          </motion.div>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("min-h-screen transition-all duration-500 pb-24", isSimpleMode ? "bg-white" : "bg-sapphire-50")}>
      <header className="p-6 flex justify-between items-center max-w-5xl mx-auto w-full sticky top-0 bg-white/5 z-50" style={{ backdropFilter: 'blur(40px)', WebkitBackdropFilter: 'blur(40px)' }}>
        <div className="flex items-center gap-4 cursor-pointer" onClick={() => setActiveTab('home')}>
          <div className="w-12 h-12 bg-gradient-to-br from-sapphire-500 to-emerald-500 rounded-2xl flex items-center justify-center text-white font-bold shadow-lg">EG</div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Hello, {currentUser?.name?.split(' ')[0]}</h2>
            <p className="text-sm text-slate-600">How are you feeling today?</p>
          </div>
        </div>
        <div className="flex gap-4">
          <button onClick={() => setShowSettings(true)} className="p-3 bg-white shadow-md rounded-full border border-sapphire-100"><Settings className="w-6 h-6 text-sapphire-700" /></button>
          <button onClick={() => void handleUpdateSettings({ simple_mode: !isSimpleMode })} title="Toggle Simple Mode" className={cn('px-3 py-2 text-xs font-black rounded-full border shadow-sm', isSimpleMode ? 'bg-sapphire-600 text-white border-sapphire-600' : 'bg-white text-slate-600 border-sapphire-100')}>{isSimpleMode ? 'Simple' : 'Normal'}</button>
          <button onClick={handleLogout} title="Sign Out" className="p-3 bg-white shadow-md rounded-full border border-sapphire-100 text-red-500"><LogOut className="w-6 h-6" /></button>
          <button onClick={() => setShowNotifications(!showNotifications)} className="p-3 bg-white shadow-md rounded-full border border-sapphire-100 relative group">
            <Bell className="w-6 h-6 text-sapphire-700" />
            {((medicines?.filter(m => !m.taken)?.length || 0) + (appointments?.length || 0)) > 0 && (
              <span className="absolute top-0 right-0 w-4 h-4 bg-red-500 rounded-full border-2 border-white" />
            )}
          </button>
          <NotificationDropdown
            isOpen={showNotifications}
            onClose={() => setShowNotifications(false)}
            medicines={medicines}
            appointments={appointments}
            vitalsCheckedToday={vitals.heart_rate.last_checked !== 'Never'}
            isSimpleMode={isSimpleMode}
          />
        </div>
      </header>

      <main className={cn(
        "mx-auto pt-8 space-y-12 transition-all duration-300",
        activeTab === 'chat'
          ? "max-w-[95vw] px-4 pb-4"
          : "max-w-5xl px-6 pb-24"
      )}>
        <AnimatePresence mode="wait">
          {activeTab === 'home' && (
            <motion.div key="home" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="space-y-12">

              <AIAgentVisualizer
                state={
                  isSpeaking ? 'speaking' :
                    isProcessing ? 'processing' :
                      isListening ? 'listening' :
                        continuousListening ? 'continuous' : 'idle'
                }
                label={aiResponse}
                onClick={() => { window.forceAIResponse = true; void startListening(); }}
                onLogVitals={() => setShowVitalsForm(true)}
              />

              {currentUser && <HealthReport userId={currentUser.id} currentVitals={vitals} />}
            </motion.div>
          )}

          {activeTab === 'meds' && (
            <motion.div key="meds" className="space-y-8">
              <div className="flex justify-between items-center">
                <h2 className="text-4xl font-black">Medicines</h2>
                <button
                  onClick={() => { setEditingMed(null); setShowMedModal(true); }}
                  className="px-6 py-3 bg-slate-900 text-white rounded-2xl font-bold shadow-lg hover:scale-105 transition-transform flex items-center gap-2"
                >
                  <Pill className="w-5 h-5" /> Add New Medicine
                </button>
              </div>

              {currentUser && (
                <>
                  <PrescriptionUploader userId={currentUser.id} onSuccess={fetchMedicines} speak={(txt: string) => speak(txt)} />

                  <MedicineList
                    userId={currentUser.id}
                    medicines={medicines}
                    onDelete={handleDeleteMed}
                    onEdit={handleEditMed}
                    onMarkTaken={handleMarkTakenList}
                  />

                  <MedicineEntryModal
                    isOpen={showMedModal}
                    onClose={() => setShowMedModal(false)}
                    userId={currentUser.id}
                onSuccess={fetchMedicines}
                speak={(txt: string) => speak(txt)}
                    initialData={editingMed}
                  />
                </>
              )}
            </motion.div>
          )}

          {activeTab === 'chat' && (
            <motion.div key="chat" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
              {currentUser && <CommunityChat currentUser={currentUser} />}
            </motion.div>
          )}

          {activeTab === 'docs' && currentUser && <VoiceBooking userId={currentUser.id} onSuccess={fetchAppointments} />}
          {activeTab === 'predict' && <DiseasePrediction />}
          {activeTab === 'face' && <FacialAnalysis />}
          {activeTab === 'stats' && currentUser && <VitalsMonitor userId={currentUser.id} />}

          {activeTab === 'admin' && (
            <motion.div key="admin" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="space-y-8">
              <div className="flex flex-col lg:flex-row gap-8">
                {/* Admin Sidebar */}
                <div className="w-full lg:w-72 space-y-2">
                  <div className="p-6 mb-6 bg-slate-900 rounded-[2.5rem] text-white overflow-hidden relative group">
                    <div className="absolute inset-0 bg-blue-600/10 group-hover:bg-blue-600/20 transition-colors" />
                    <div className="relative z-10 flex items-center gap-4">
                      <div className="p-3 bg-white/10 rounded-2xl border border-white/20">
                        <Shield className="w-6 h-6 text-emerald-400" />
                      </div>
                      <div>
                        <h4 className="font-black text-sm uppercase tracking-widest">Admin Core</h4>
                        <p className="text-[10px] font-bold text-slate-400">System v2.4.0</p>
                      </div>
                    </div>
                  </div>

                  {[
                    { id: 'overview' as AdminSubTab, label: 'Overview', icon: BarChart3 },
                    { id: 'content' as AdminSubTab, label: 'CMS Manager', icon: FileText },
                    { id: 'media' as AdminSubTab, label: 'Media Assets', icon: ImageIcon },
                    { id: 'users' as AdminSubTab, label: 'User Center', icon: Users },
                    { id: 'moderation' as AdminSubTab, label: 'Moderation', icon: Shield },
                    { id: 'evolution' as AdminSubTab, label: 'AI Evolution', icon: Cpu },
                    { id: 'map' as AdminSubTab, label: 'Live Map', icon: MapPin },
                    { id: 'logs' as AdminSubTab, label: 'Security Logs', icon: Lock },
                    { id: 'monitor' as AdminSubTab, label: 'System Health', icon: Monitor },
                    { id: 'settings' as AdminSubTab, label: 'Site Config', icon: Layout },
                    { id: 'profile' as AdminSubTab, label: 'Admin Profile', icon: UserCheck },
                  ].map(tab => (
                    <button
                      key={tab.id}
                      id={`admin-subtab-${tab.id}`}
                      onClick={() => setAdminSubTab(tab.id)}
                      className={cn(
                        "w-full flex items-center gap-4 px-6 py-4 rounded-2xl font-black transition-all group",
                        adminSubTab === tab.id
                          ? "bg-sapphire-600 text-white shadow-xl shadow-sapphire-200"
                          : "text-slate-400 hover:text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      <tab.icon className={cn("w-5 h-5", adminSubTab === tab.id ? "text-white" : "group-hover:text-sapphire-600")} />
                      <span className="text-sm">{tab.label}</span>
                    </button>
                  ))}
                </div>

                {/* Main Admin Viewport */}
                <div className="flex-1 min-h-[600px] animate-in fade-in slide-in-from-right-8 duration-500">
                  {adminSubTab === 'overview' && <AdminOverview />}
                  {adminSubTab === 'content' && <ContentManager />}
                  {adminSubTab === 'media' && <MediaLibrary />}
                  {adminSubTab === 'users' && <UserManagement />}
                  {adminSubTab === 'moderation' && <ModerationPanel currentUser={currentUser} />}
                  {adminSubTab === 'evolution' && <EvolutionCenter />}
                  {adminSubTab === 'map' && <LiveUserMap />}
                  {adminSubTab === 'logs' && <AuditLogs />}
                  {adminSubTab === 'monitor' && <SystemMonitor />}
                  {adminSubTab === 'settings' && <SystemSettings />}
                  {adminSubTab === 'profile' && <AdminProfile />}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {sosNotice && (
          <div role="alert" className="p-4 bg-amber-50 border border-amber-200 text-amber-800 rounded-2xl text-sm font-semibold">
            {sosNotice}
          </div>
        )}
        <motion.button
          onClick={() => {
            const phone = currentUser?.emergency_contact_phone?.trim();
            if (!phone) {
              setSosNotice('No emergency contact phone number is set. Opening Settings so you can add one.');
              setShowSettings(true);
              return;
            }
            setSosNotice(null);
            window.location.href = `tel:${phone}`;
          }}
          className="w-full p-10 bg-gradient-to-r from-red-600 to-rose-700 text-white rounded-[3rem] shadow-2xl flex items-center justify-between group"
        >
          <div className="text-left"><h3 className="text-4xl font-black uppercase">Emergency SOS</h3><p className="opacity-70 font-bold">Call {currentUser?.emergency_contact_name || 'Emergency Contact'} {currentUser?.emergency_contact_phone ? `(${currentUser.emergency_contact_phone})` : ''}</p></div>
          <PhoneCall className="w-20 h-20 group-hover:rotate-12 transition-transform" />
        </motion.button>
      </main>

      <nav className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[96%] max-w-3xl rounded-[2.5rem] p-1.5 flex items-center gap-1 overflow-x-auto no-scrollbar z-50 shadow-[0_20px_50px_rgba(0,0,0,0.15)] bg-white/80 border border-white/40" style={{ backdropFilter: 'blur(40px)', WebkitBackdropFilter: 'blur(40px)' }}>
        {[
          { icon: Activity, label: 'Health', id: 'home' as AppTab },
          { icon: Pill, label: 'Meds', id: 'meds' as AppTab },
          { icon: MessageSquare, label: 'Chat', id: 'chat' as AppTab },
          { icon: BarChart2, label: 'Stats', id: 'stats' as AppTab },
          { icon: Calendar, label: 'Visits', id: 'docs' as AppTab },
          { icon: Camera, label: 'Scan', id: 'face' as AppTab },
          { icon: Brain, label: 'Predict', id: 'predict' as AppTab },
          ...(currentUser?.role === 'admin' ? [{ icon: Shield, label: 'Admin', id: 'admin' as AppTab }] : []),
        ].map(item => (
          <button
            key={item.id}
            id={`nav-tab-${item.id}`}
            onClick={() => { setActiveTab(item.id); playSound('click'); }}
            className={cn('flex-1 min-w-[60px] flex flex-col items-center px-2 py-2.5 sm:p-3 rounded-[2rem] transition-all shrink-0', activeTab === item.id ? 'bg-sapphire-600 text-white' : 'text-slate-500 hover:bg-slate-100')}
          >
            <item.icon className="w-5 h-5 sm:w-6 sm:h-6" />
            <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider mt-1">{item.label}</span>
          </button>
        ))}
      </nav>

      <SettingsModal isOpen={showSettings} onClose={() => setShowSettings(false)} userSettings={currentUser || {}} onSave={handleUpdateSettings} isSimpleMode={isSimpleMode} />

      <VitalsInput
        isOpen={showVitalsForm}
        onClose={() => setShowVitalsForm(false)}
        userId={currentUser?.id ?? 0}
        onVitalsUpdated={fetchVitals}
        lastRecordedVitals={vitals}
      />

      {confirmModal && (
        <ConfirmationModal
          isOpen={true}
          onClose={() => setConfirmModal(null)}
          title={confirmModal.title}
          message={confirmModal.message}
          onConfirm={confirmModal.onConfirm}
          type={confirmModal.type}
        />
      )}
      <MedicineReminderAlert
        medicine={activeAlertMed}
        onClose={() => setActiveAlertMed(null)}
        onReplay={() => {
          if (activeAlertMed) {
            const mealText = activeAlertMed.after_meal ? 'after your meal' : 'before your meal';
            const greeting = currentUser?.name ? `Hello ${currentUser.name.split(' ')[0]}, ` : '';
            speak(`${greeting}it is time for your medication. Please take ${activeAlertMed.dosage} of ${activeAlertMed.name}, ${mealText}.`, 'en');
          }
        }}
        onMarkAsTaken={async (id: number) => {
          try {
            await apiFetch(`/medicines/${id}/taken`, { method: 'POST' });
            setActiveAlertMed(null);
            await fetchMedicines();
            void speak('Thank you. I have marked your medicine as taken.', 'en');
          } catch (err) {
            console.error('Failed to mark reminder medicine taken:', err);
          }
        }}
      />
      <LocationTracker currentUser={currentUser} />
      <NetworkHelpModal isOpen={showNetworkHelp} onClose={() => setShowNetworkHelp(false)} />



    </div>
  );
};

export default App;
