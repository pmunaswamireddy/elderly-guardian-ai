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
  Layout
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

import { API_BASE_URL } from './config';

declare global {
  interface Window {
    currentRecognition: any;
    forceAIResponse: boolean;
    speechRestartTimer: any;
    onAudioEnded?: () => void;
  }
}

const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

let currentAudio: HTMLAudioElement | null = null;

const playNeuralAudio = async (text: string, lang: string, userId?: number) => {
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.src = '';
    } catch (e) { }
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/generate-speech`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, language: lang, user_id: userId })
    });

    if (!response.ok) throw new Error("TTS Generation failed");
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    currentAudio = audio;
    audio.onended = () => {
      if (currentAudio) URL.revokeObjectURL(currentAudio.src);
      currentAudio = null;
      (window as any).onAudioEnded?.();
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

  let scores = { hi: 0, ta: 0, te: 0, kn: 0, ml: 0, en: 0 };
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

type SupportedLang =
  | 'en' | 'hi' | 'ta' | 'te' | 'kn' | 'ml' | 'bn' | 'gu' | 'mr' | 'pa' | 'or'
  | 'ur' | 'as' | 'mai' | 'sat' | 'ks' | 'ne' | 'kok' | 'sd' | 'doi' | 'mni' | 'brx' | 'sa';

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
  const [isSimpleMode] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [activeTab, setActiveTab] = useState<'home' | 'meds' | 'docs' | 'stats' | 'face' | 'predict' | 'admin' | 'chat'>('home');
  const [adminSubTab, setAdminSubTab] = useState<'overview' | 'content' | 'media' | 'users' | 'settings' | 'logs' | 'monitor'>('overview');
  const [medicines, setMedicines] = useState<any[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [vitals, setVitals] = useState({
    bp: { systolic: 0, diastolic: 0, last_checked: 'Never' },
    sugar: { level: 0, last_checked: 'Never' },
    heart_rate: { bpm: 0, last_checked: 'Never' }
  });

  const fetchMedicines = async () => {
    if (!currentUser) return;
    try {
      const userId = currentUser.id || currentUser.user_id;
      const res = await fetch(`${API_BASE_URL}/medicines?user_id=${userId}`);
      if (res.ok) {
        const data = await res.json();
        // Ensure medicines is always an array
        setMedicines(Array.isArray(data.medicines) ? data.medicines : []);
      } else {
        setMedicines([]);
      }
    } catch (err) {
      console.error("Error fetching medicines:", err);
      setMedicines([]); // Set empty array on error
    }
  };

  const fetchAppointments = async () => {
    if (!currentUser) return;
    try {
      const userId = currentUser.id || currentUser.user_id;
      const res = await fetch(`${API_BASE_URL}/appointments?user_id=${userId}`);
      if (res.ok) {
        const data = await res.json();
        setAppointments(data.appointments || []);
      }
    } catch (err) { }
  };
  const [currentUser, setCurrentUser] = useState<any>(null);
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
  const [confirmModal, setConfirmModal] = useState<any>(null);
  const [activeAlertMed, setActiveAlertMed] = useState<any>(null);
  const activeAlertMedRef = useRef(activeAlertMed);
  useEffect(() => { activeAlertMedRef.current = activeAlertMed; }, [activeAlertMed]);

  const [showMedModal, setShowMedModal] = useState(false);
  const [editingMed, setEditingMed] = useState<any>(null);
  const [showNetworkHelp, setShowNetworkHelp] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);


  const [isProcessing, setIsProcessing] = useState(false);
  const [aiResponse, setAiResponse] = useState('');
  const lastReminderTimeRef = useRef<number>(0);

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
  }, [currentUser?.ai_always_active]);

  useEffect(() => {
    const savedUser = localStorage.getItem('user');
    if (savedUser) {
      const user = JSON.parse(savedUser);
      setCurrentUser(user);
      setIsLoggedIn(true);
    }
  }, []);

  // Poll for User Status Updates (Role changes)
  useEffect(() => {
    if (!currentUser) return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/users/${currentUser.id}/status`);
        if (res.ok) {
          const data = await res.json();
          if (data.role !== currentUser.role) {
            console.log(`Role updated: ${currentUser.role} -> ${data.role}`);
            const updatedUser = { ...currentUser, role: data.role };
            setCurrentUser(updatedUser);
            localStorage.setItem('user', JSON.stringify(updatedUser));
          }
        }
      } catch (e) {
        console.error("Failed to poll user status", e);
      }
    }, 2000); // Check every 2 seconds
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

      const res = await fetch(`${API_BASE_URL}/api/vitals?user_id=${userId}`);
      if (res.ok) {
        const data = await res.json();
        console.log("[App] Fetched vitals data:", data);

        // Deep parsing with fallback to existing state if null to avoid flicker
        // But here we want to trust the backend. If backend sends 0, it means 0.

        setVitals({
          bp: {
            systolic: Number(data.bp?.systolic ?? data.bp_systolic ?? 0),
            diastolic: Number(data.bp?.diastolic ?? data.bp_diastolic ?? 0),
            last_checked: String(data.bp?.last_checked || data.recorded_at || 'Never')
          },
          sugar: {
            level: Number(data.sugar?.level ?? data.sugar_level ?? 0),
            last_checked: String(data.sugar?.last_checked || data.recorded_at || 'Never')
          },
          heart_rate: {
            // Handle both nested object and direct number formats
            bpm: typeof data.heart_rate === 'object' ?
              Number(data.heart_rate.bpm?.bpm ?? data.heart_rate.bpm ?? 0) :
              Number(data.heart_rate ?? 0),
            last_checked: typeof data.heart_rate === 'object' ?
              String(data.heart_rate.last_checked || 'Never') :
              String(data.recorded_at || 'Never')
          }
        });
      }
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

  useEffect(() => {
    if (currentUser) {
      const interval = setInterval(() => {
        fetchVitals();
        fetchMedicines();
        fetchAppointments();
        checkReminders();
      }, 30000); // Check every 30s for more precision
      return () => clearInterval(interval);
    }
  }, [currentUser, medicines]); // Include medicines as dependency to check against current state

  // FIX: Track processed reminders across re-renders/fetches to prevent duplicates
  const processedRemindersRef = useRef<Set<string>>(new Set());

  const checkReminders = () => {
    if (!medicines || !Array.isArray(medicines) || medicines.length === 0) return;

    const now = new Date();
    const currentTimeStr = now.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' });
    const [nowH, nowM] = currentTimeStr.split(':').map(Number);
    const todayStr = now.toDateString(); // Ensure keys are unique per day

    medicines.forEach(med => {
      if (med.taken) return;

      const [medH, medM] = med.time.split(':').map(Number);
      const diffMinutes = (nowH * 60 + nowM) - (medH * 60 + medM);

      // Create a unique key for this specific reminder instance
      // Format: Date_MedID_DiffTime (e.g. "Mon Jan 01 2026_123_0")
      const reminderKey = `${todayStr}_${med.id}_${diffMinutes}`;

      // Debug: Log if we are hitting a valid window but skipping due to processed ref
      // if (diffMinutes >= 0 && diffMinutes <= 6 && processedRemindersRef.current.has(reminderKey)) {
      //   console.log(`[REMINDER] Skipping duplicate for ${med.name} at T+${diffMinutes}`);
      // }

      if (processedRemindersRef.current.has(reminderKey)) return;

      // REMOVED: T - 5 Minutes alarm (User requested less noise)

      // T = 0 Minutes: Alarm + Voice + Modal
      if (diffMinutes === 0) {
        processedRemindersRef.current.add(reminderKey);
        setActiveAlertMed(med);
        playSound('alert');
        const mealText = med.after_meal ? 'after your meal' : 'before your meal';
        const greeting = currentUser?.name ? `Hello ${currentUser.name.split(' ')[0]}, ` : '';
        speak(`${greeting}it is time for your medication. Please take ${med.dosage} of ${med.name}, ${mealText}.`, 'en');
        return;
      }

      // T + 2 Minutes: Alarm + Voice
      if (diffMinutes === 2) {
        processedRemindersRef.current.add(reminderKey);
        setActiveAlertMed(med);
        playSound('alert');
        speak(`Gentle reminder: You need to take ${med.name}. Remember, take ${med.dosage}.`, 'en');
        return;
      }

      // T + 4 Minutes: Alarm + Voice (Urgent)
      if (diffMinutes === 4) {
        processedRemindersRef.current.add(reminderKey);
        setActiveAlertMed(med);
        playSound('alert');
        speak(`Urgent reminder: You have not used ${med.name} yet. It is important for your health. Please use it now.`, 'en');
        return;
      }

      // T + 6 Minutes: Mark as Missed automatically
      if (diffMinutes === 6) {
        processedRemindersRef.current.add(reminderKey);
        if (activeAlertMed?.id === med.id) setActiveAlertMed(null);

        speak(`I haven't received confirmation for ${med.name}, so I am marking it as missed for now.`, 'en');
        fetch(`${API_BASE_URL}/medicines/${med.id}/missed`, { method: 'POST' }).then(() => {
          fetchMedicines();
        });
      }
    });
  };

  const playSound = (type: string) => {
    try {
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();
      oscillator.connect(gainNode); gainNode.connect(audioContext.destination);
      switch (type) {
        case 'click': oscillator.frequency.value = 800; break;
        case 'success': oscillator.frequency.value = 1200; break;
        case 'alert': oscillator.frequency.value = 400; break;
        default: oscillator.frequency.value = 600;
      }
      gainNode.gain.value = 0.1;
      oscillator.start(); oscillator.stop(audioContext.currentTime + 0.1);
    } catch (e) { }
  };

  const speak = async (text: string, language?: SupportedLang, _options: any = {}) => {
    if (currentAudio) { try { currentAudio.pause(); currentAudio.src = ''; } catch (e) { } }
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
      } catch (e) { }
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
      (window as any).onAudioEnded = () => {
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

    recognition.onresult = async (event: any) => {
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
        fetch(`${API_BASE_URL}/medicines/${activeAlertMedRef.current.id}/taken`, { method: 'POST' }).then(() => {
          setActiveAlertMed(null);
          fetchMedicines(); // Refresh UI
        });
        return; // Stop processing, do not send to AI
      }

      const hasWakeWord = wakeWords.some(w => transcriptLower.includes(w)) || transcriptLower === 'g';
      const shouldProcess = !continuousListeningRef.current || (window as any).forceAIResponse || hasWakeWord;

      if (shouldProcess) {
        (window as any).forceAIResponse = false;
        setIsProcessing(true);
        setAiResponse('Thinking...');
        const detected = detectLangFromText(finalTranscript);
        console.log(`[AI] Command: ${finalTranscript} (${detected})`);

        try {
          const res = await fetch(`${API_BASE_URL}/ai/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: finalTranscript,
              user_id: currentUser?.id,
              language: detected
            })
          });
          const data = await res.json();
          setIsProcessing(false);

          if (data.intent === 'navigate' || data.intent === 'ui_navigate') {
            const target = data.parameters?.target || data.parameters?.destination || data.parameters?.id;
            if (target) {
              UIAutomation.navigate(target);
            }
          } else if (data.intent === 'update_settings') {
            const newLang = data.parameters?.preferred_language;
            if (newLang && currentUser) {
              handleUpdateSettings({ preferred_language: newLang });
            }
          } else if (data.intent === 'ui_click') {
            UIAutomation.clickElement(data.parameters?.identifier || data.parameters?.target);
          } else if (data.intent === 'ui_fill_form') {
            UIAutomation.fillField(data.parameters?.field_name, data.parameters?.value);
          }

          const responseText = data.response_text || data.response;
          setAiResponse(responseText);
          speak(responseText, detected, { type: 'ai' });
        } catch (e) {
          setIsProcessing(false);
          setAiResponse('Sorry, I encountered an error.');
        }
      }
    };

    recognition.onerror = (event: any) => {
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

      // Restart ONLY if continuous is ON and we are NOT speaking
      if (continuousListeningRef.current && !isSpeaking) {
        if (window.speechRestartTimer) clearTimeout(window.speechRestartTimer);
        const restartTimer = setTimeout(() => {
          // Double check conditions after delay
          if (continuousListeningRef.current && !isSpeaking && recognitionStateRef.current === 'IDLE') {
            console.log(`[SPEECH] Triggering auto-restart...`);
            startListening();
          }
        }, 1500); // 1.5s delay to let the system fully release the mic
        window.speechRestartTimer = restartTimer;
      }
    };
    try { recognition.start(); } catch (e) { setIsListening(false); }
  };

  const stopListening = () => {
    setContinuousListening(false);
    setIsListening(false);
    if (window.speechRestartTimer) clearTimeout(window.speechRestartTimer);
    if (window.currentRecognition) {
      try { window.currentRecognition.stop(); } catch (e) { }
      window.currentRecognition = null;
    }
  };

  const handleEditMed = (med: any) => {
    setEditingMed(med);
    setShowMedModal(true);
  };

  const handleDeleteMed = async (id: number) => {
    setConfirmModal({
      title: "Delete Medicine?",
      message: "This will remove it from your schedule permanently.",
      onConfirm: async () => {
        await fetch(`${API_BASE_URL}/medicines/${id}`, { method: 'DELETE' });
        fetchMedicines();
        setConfirmModal(null);
        speak("Medicine deleted.", 'en');
      },
      type: 'danger'
    });
  };

  const handleMarkTakenList = async (id: number) => {
    const res = await fetch(`${API_BASE_URL}/medicines/${id}/taken`, { method: 'POST' });
    if (res.ok) {
      fetchMedicines();
      speak("Marked as taken.", 'en');
    }
  };

  const handleUpdateSettings = async (newSettings: any) => {
    if (!currentUser) return;
    try {
      const updatedUser = { ...currentUser, ...newSettings };
      setCurrentUser(updatedUser);
      localStorage.setItem('user', JSON.stringify(updatedUser));
      await fetch(`${API_BASE_URL}/api/settings/${currentUser.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSettings)
      });
    } catch (e) { alert("Note: Settings failed to sync."); }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsAuthenticating(true);
    setAuthError('');
    try {
      const endpoint = authMode === 'signin' ? '/api/login' : '/api/signup';
      const body = authMode === 'signin'
        ? { name_or_email: authForm.email, password: authForm.password }
        : { name: authForm.name, email: authForm.email, password: authForm.password, phone: authForm.phone };

      console.log(`[AUTH] Calling ${endpoint}...`);
      const res = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.detail || `Server error: ${res.status}`);
      }

      const data = await res.json();
      if (data.success) {
        if (authMode === 'signup') {
          setAuthMode('signin');
          setAuthError('Account created successfully! Please sign in.');
        } else {
          setCurrentUser(data.user);
          setIsLoggedIn(true);
          localStorage.setItem('user', JSON.stringify(data.user));
          playSound('success');
        }
      } else {
        setAuthError(data.detail || 'Authentication failed');
      }
    } catch (e: any) {
      console.error("[AUTH ERROR]", e);
      setAuthError(e.message || 'Connection error. Is the backend running?');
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
          <button onClick={() => { localStorage.removeItem('user'); window.location.reload(); }} className="p-3 bg-white shadow-md rounded-full border border-sapphire-100 text-red-500"><LogOut className="w-6 h-6" /></button>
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
                onClick={() => { (window as any).forceAIResponse = true; startListening(); }}
                onLogVitals={() => setShowVitalsForm(true)}
              />

              <HealthReport userId={currentUser.id || currentUser.user_id} currentVitals={vitals} />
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
            </motion.div>
          )}

          {activeTab === 'chat' && (
            <motion.div key="chat" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
              <CommunityChat currentUser={currentUser} />
            </motion.div>
          )}

          {activeTab === 'docs' && <VoiceBooking userId={currentUser.id} onSuccess={fetchAppointments} />}
          {activeTab === 'predict' && <DiseasePrediction />}
          {activeTab === 'face' && <FacialAnalysis />}
          {activeTab === 'stats' && <VitalsMonitor userId={currentUser.id} />}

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
                    { id: 'overview', label: 'Overview', icon: BarChart3 },
                    { id: 'content', label: 'CMS Manager', icon: FileText },
                    { id: 'media', label: 'Media Assets', icon: ImageIcon },
                    { id: 'users', label: 'User Center', icon: Users },
                    { id: 'logs', label: 'Security Logs', icon: Lock },
                    { id: 'monitor', label: 'System Health', icon: Monitor },
                    { id: 'settings', label: 'Site Config', icon: Layout },
                  ].map(tab => (
                    <button
                      key={tab.id}
                      id={`admin-subtab-${tab.id}`}
                      onClick={() => setAdminSubTab(tab.id as any)}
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
                  {adminSubTab === 'logs' && <AuditLogs />}
                  {adminSubTab === 'monitor' && <SystemMonitor />}
                  {adminSubTab === 'settings' && <SystemSettings />}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.button onClick={() => window.location.href = `tel:${currentUser?.emergency_contact_phone || ''}`} className="w-full p-10 bg-gradient-to-r from-red-600 to-rose-700 text-white rounded-[3rem] shadow-2xl flex items-center justify-between group">
          <div className="text-left"><h3 className="text-4xl font-black uppercase">Emergency SOS</h3><p className="opacity-70 font-bold">Call {currentUser?.emergency_contact_name || 'Emergency Contact'} {currentUser?.emergency_contact_phone ? `(${currentUser.emergency_contact_phone})` : ''}</p></div>
          <PhoneCall className="w-20 h-20 group-hover:rotate-12 transition-transform" />
        </motion.button>
      </main>

      <nav className="fixed bottom-6 left-1/2 -translate-x-1/2 w-[94%] max-w-2xl rounded-[3rem] p-2 flex justify-around items-center z-50 shadow-[0_20px_50px_rgba(0,0,0,0.15)] bg-white/5 border border-white/10" style={{ backdropFilter: 'blur(60px)', WebkitBackdropFilter: 'blur(60px)' }}>
        {[
          { icon: Activity, label: 'Health', id: 'home' },
          { icon: Pill, label: 'Meds', id: 'meds' },
          { icon: MessageSquare, label: 'Community', id: 'chat' },
          { icon: BarChart2, label: 'Stats', id: 'stats' },
          { icon: Calendar, label: 'Visits', id: 'docs' },
          { icon: Camera, label: 'Scan', id: 'face' },
          { icon: Brain, label: 'Predict', id: 'predict' },
          // Admin Tab (Visible only to admins)
          ...(currentUser?.role === 'admin' ? [{ icon: Shield, label: 'Admin', id: 'admin' }] : [])
        ].map(item => (
          <button
            key={item.id}
            id={`nav-tab-${item.id}`}
            onClick={() => { setActiveTab(item.id as any); playSound('click'); }}
            className={cn("flex flex-col items-center p-4 rounded-[2rem] transition-all", activeTab === item.id ? "bg-sapphire-600 text-white" : "text-slate-400")}
          >
            <item.icon className="w-6 h-6" />
            <span className="text-[10px] font-black uppercase tracking-widest mt-1">{item.label}</span>
          </button>
        ))}
      </nav>

      <SettingsModal isOpen={showSettings} onClose={() => setShowSettings(false)} userSettings={currentUser || {}} onSave={handleUpdateSettings} isSimpleMode={isSimpleMode} />

      <VitalsInput
        isOpen={showVitalsForm}
        onClose={() => setShowVitalsForm(false)}
        userId={currentUser?.id || currentUser?.user_id}
        onVitalsUpdated={fetchVitals}
        lastRecordedVitals={vitals}
      />

      <ConfirmationModal isOpen={!!confirmModal} onClose={() => setConfirmModal(null)} {...confirmModal} />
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
          const res = await fetch(`${API_BASE_URL}/medicines/${id}/taken`, { method: 'POST' });
          if (res.ok) {
            setActiveAlertMed(null);
            fetchMedicines();
            speak("Thank you. I have marked your medicine as taken.", 'en');
          }
        }}
      />
      <LocationTracker currentUser={currentUser} />
      <NetworkHelpModal isOpen={showNetworkHelp} onClose={() => setShowNetworkHelp(false)} />



    </div>
  );
};

export default App;
