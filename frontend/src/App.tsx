import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Mic,
  Settings,
  Bell,
  Calendar,
  Pill,
  Activity,
  PhoneCall,
  Camera,
  Heart,
  ChevronRight,
  ShieldCheck,
  Zap,
  Clock,
  Plus,
  Brain,
  AlertCircle,
  Droplet,
  Thermometer,
  Volume2,
  Trash2,
  LogOut,
  X,
  Shield
} from 'lucide-react';
import { cn } from './utils/cn';

import PrescriptionUploader from './components/PrescriptionUploader';
import HealthReport from './components/HealthReport';
import VoiceBooking from './components/VoiceBooking';
import FacialAnalysis from './components/FacialAnalysis';
import DiseasePrediction from './components/DiseasePrediction';
import { SettingsModal } from './components/SettingsModal';
import { NotificationDropdown } from './components/NotificationDropdown';
import { ConfirmationModal } from './components/ConfirmationModal';

const API_BASE_URL = 'http://localhost:8000';

let currentAudio: HTMLAudioElement | null = null;

const playNeuralAudio = async (text: string, lang: string) => {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/generate-speech`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, language: lang })
    });

    if (!response.ok) throw new Error("TTS Generation failed");

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    currentAudio = audio;

    audio.onended = () => {
      URL.revokeObjectURL(url);
      currentAudio = null;
    };

    await audio.play();
    return true;
  } catch (e) {
    console.warn("Neural TTS failed, falling back to local:", e);
    return false;
  }
};



function parseTimeToMinutes(timeStr: string): number | null {
  const t = (timeStr || '').trim();
  if (!t) return null;

  const ampm = t.toLowerCase().includes('am') || t.toLowerCase().includes('pm');
  if (ampm) {
    const match = t.match(/(\d{1,2}):(\d{2})\s*(am|pm)/i);
    if (!match) return null;
    let h = Number(match[1]);
    const m = Number(match[2]);
    const ap = match[3].toLowerCase();
    if (ap === 'pm' && h !== 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    return h * 60 + m;
  }

  const match24 = t.match(/^(\d{1,2}):(\d{2})$/);
  if (!match24) return null;
  const h = Number(match24[1]);
  const m = Number(match24[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

function detectLangFromText(text: string): SupportedLang {
  const lower = text.toLowerCase();

  // 1. Script Detection (Most Accurate)
  if (/[\u0900-\u097F]/.test(text)) return 'hi'; // Devanagari (Hindi/Marathi)
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta'; // Tamil
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te'; // Telugu
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn'; // Kannada
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml'; // Malayalam
  if (/[\u0980-\u09FF]/.test(text)) return 'bn'; // Bengali
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu'; // Gujarati
  if (/[\u0A00-\u0A7F]/.test(text)) return 'pa'; // Punjabi
  if (/[\u0B00-\u0B7F]/.test(text)) return 'or'; // Odia

  // 2. Transliterated Keyword Detection (Hinglish/Tanglish etc.)
  const words = lower.split(/\s+/);

  // Common Hindi/Hinglish/Urdu Words
  const hi_keywords = [
    'namaste', 'kaise', 'kya', 'hai', 'main', 'mujhe', 'karna', 'batao', 'dawa', 'goli', 'bukhar',
    'dard', 'sar', 'pet', 'khana', 'sako', 'madad', 'bachao', 'swasthya', 'tabiyat', 'theek',
    'acha', 'bura', 'subah', 'shaam', 'raat', 'aaj', 'kal', 'doctor', 'hospital', 'ilaj',
    'kripya', 'dhanyavad', 'shukriya', 'haan', 'nahi', 'suniye', 'dekho', 'kahan', 'kab',
    'aap', 'tum', 'mera', 'tumhara', 'chahiye', 'lelo', 'dedo', 'ruko', 'chalo', 'pucho',
    'dawai', 'dawaiya', 'medicine', 'medicines', 'appointment', 'appoint', 'book', 'booking'
  ];

  // Common Tamil/Tanglish Words
  const ta_keywords = [
    'vanakkam', 'epdi', 'irukinga', 'saptinga', 'marundhu', 'mathirai', 'udambu', 'vali', 'thala',
    'vayiru', 'kaal', 'kai', 'mudiyala', 'udhavi', 'kaapathunga', 'nalama', 'nalla', 'seri',
    'illai', 'ama', 'podhum', 'venum', 'eppo', 'enga', 'doctor', 'aatru', 'nandri',
    'sollunga', 'keli', 'paaru', 'vaanga', 'ponga', 'sappidu', 'thoungu', 'kalai', 'maalai', 'iravu',
    'ippo', 'naalai', 'netru', 'ingu', 'angu', 'engu', 'yaar', 'enna', 'edhu'
  ];

  // Common Telugu Words
  const te_keywords = [
    'namaskaram', 'ela', 'unnavu', 'unnara', 'bagunnara', 'mandhu', 'goli', 'thala', 'noppi',
    'kadupu', 'ontlo', 'baledu', 'sahayam', 'kapadandi', 'arogyam', 'manchiga', 'avunu', 'kadhu',
    'vaddhu', 'kavali', 'epudu', 'ekada', 'doctor', 'dhanyavadamulu', 'cheppu', 'chudu',
    'randi', 'velli', 'thinu', 'paduko', 'udayam', 'sayantram', 'rathri', 'ippudu', 'repu',
    'ninna', 'ekkada', 'yevvaru', 'emiti', 'edhi'
  ];

  // Common Kannada Words
  const kn_keywords = [
    'namaskara', 'hegiddira', 'chennagiddira', 'aushadhi', 'mathre', 'thale', 'noovu', 'hotte',
    'kshamisi', 'sahaya', 'kaapaadi', 'arogya', 'chennagi', 'houdu', 'illa', 'beda', 'beku',
    'yaavaga', 'elli', 'doctor', 'dhanyavada', 'heli', 'nodi', 'banni', 'hogi', 'oota',
    'malagu', 'beligge', 'sanje', 'raatri', 'eega', 'naale', 'ninnne', 'yelli', 'yaaru', 'enu', 'yavudhu'
  ];

  // Common Malayalam Words
  const ml_keywords = [
    'namaskaram', 'sukhamaano', 'marunnu', 'guliga', 'thala', 'vedana', 'vayar', 'deham',
    'sahayam', 'rakshikku', 'arogyam', 'nalle', 'athe', 'alla', 'venda', 'venam', 'eppol',
    'evide', 'doctor', 'nanni', 'parayu', 'noku', 'varu', 'poyu', 'kashikku', 'urangan',
    'ravile', 'vaikiit', 'raatri', 'ippol', 'naale', 'innale', 'evide', 'aara', 'entha', 'ethu',
    'sugam', 'pani', 'chum'
  ];

  // Heuristic Scoring
  let scores = { hi: 0, ta: 0, te: 0, kn: 0, ml: 0, en: 0 };

  words.forEach(word => {
    // Exact matches get higher score
    if (hi_keywords.includes(word)) scores.hi += 2;
    else if (hi_keywords.some(k => word.includes(k))) scores.hi += 0.5;

    if (ta_keywords.includes(word)) scores.ta += 2;
    else if (ta_keywords.some(k => word.includes(k))) scores.ta += 0.5;

    if (te_keywords.includes(word)) scores.te += 2;
    else if (te_keywords.some(k => word.includes(k))) scores.te += 0.5;

    if (kn_keywords.includes(word)) scores.kn += 2;
    else if (kn_keywords.some(k => word.includes(k))) scores.kn += 0.5;

    if (ml_keywords.includes(word)) scores.ml += 2;
    else if (ml_keywords.some(k => word.includes(k))) scores.ml += 0.5;
  });

  // Find max score
  let maxScore = 0;
  let detected: SupportedLang = 'en';

  (Object.keys(scores) as (keyof typeof scores)[]).forEach(lang => {
    if (scores[lang] > maxScore) {
      maxScore = scores[lang];
      detected = lang as SupportedLang;
    }
  });

  // Threshold: If no significant keyword match, default 'en' (or keep current if possible, but pure function returns strict)
  if (maxScore < 1) return 'en';

  return detected;
}


// Language Maps
type SupportedLang =
  | 'en' | 'hi' | 'ta' | 'te' | 'kn' | 'ml' | 'bn' | 'gu' | 'mr' | 'pa' | 'or'
  | 'ur' | 'as' | 'mai' | 'sat' | 'ks' | 'ne' | 'kok' | 'sd' | 'doi' | 'mni' | 'brx' | 'sa';

const langToSpeechCode = (lang: SupportedLang): string => {
  const map: Record<SupportedLang, string> = {
    en: 'en-US',
    hi: 'hi-IN',
    ta: 'ta-IN',
    te: 'te-IN',
    kn: 'kn-IN',
    ml: 'ml-IN',
    bn: 'bn-IN',
    gu: 'gu-IN',
    mr: 'mr-IN',
    pa: 'pa-IN',
    or: 'or-IN',
    ur: 'ur-IN',
    as: 'as-IN',
    mai: 'hi-IN', // Maithili often uses Hindi voice
    sat: 'hi-IN', // Santali often uses Hindi voice
    ks: 'ur-IN',  // Kashmiri often uses Urdu/Hindi voice
    ne: 'ne-IN',
    kok: 'kok-IN',
    sd: 'hi-IN', // Sindhi often uses Hindi voice
    doi: 'hi-IN', // Dogri often uses Hindi voice
    mni: 'bn-IN', // Manipuri often uses Bengali voice
    brx: 'hi-IN', // Bodo often uses Hindi voice
    sa: 'hi-IN'   // Sanskrit often uses Hindi voice
  };
  return map[lang] || 'en-US';
};

function t(
  key:
    | 'medicine_taken'
    | 'medicine_added'
    | 'medicine_reminder'
    | 'vitals_reminder',
  params: Record<string, string | number | boolean>,
  lang: SupportedLang
): string {
  const afterMealText = params.afterMeal ? {
    en: 'Remember to take it after your meal.',
    hi: 'खाने के बाद लेना याद रखें।',
    ta: 'சாப்பிட்ட பிறகு எடுத்துக்கொள்ளவும்.',
    te: 'భోజనం తర్వాత తీసుకోవాలని గుర్తుంచుకోండి.',
    kn: 'ಊಟದ ನಂತರ ತೆಗೆದುಕೊಳ್ಳುವುದು ನೆನಪಿರಲಿ.',
    ml: 'ഭക്ഷണം കഴിഞ്ഞ് കഴിക്കുക.',
    bn: 'খাবারের পরে খেতে মনে রাখবেন।',
    gu: 'ભોજન પછી લેવાનું યાદ રાખો.',
    mr: 'जेवणानंतर घेणे लक्षात ठेवा.',
    pa: 'ਖਾਣੇ ਤੋਂ ਬਾਅਦ ਲੈਣਾ ਯਾਦ ਰੱਖੋ।',
    or: 'ଭୋଜନ ପରେ ନିଅନ୍ତୁ।',
    ur: 'کھانے کے بعد لینا یاد رکھیں۔',
    as: 'আহাৰৰ পিছত লবলৈ মনত ৰাখিব।',
    mai: 'भोजनक बाद लेब याद राखू।',
    sat: 'दका जोम तायोम हताव दोहोय में।',
    ks: 'کھین پتہ چھ یاد تھو۔',
    ne: 'खाना पछि लिन सम्झनुहोस्।',
    kok: 'जेवणा उपरांत घेवपाक याद दवरात।',
    sd: 'ڪائڻ کان پوءِ وٺڻ ياد رکجو.',
    doi: 'रोटी खाने दे बाद लेना चेता रक्खेयो।',
    mni: 'चाक चाबा मतुंगदा लौबा निरु।',
    brx: 'जानायनि उनाव लागोन गोसोखां।',
    sa: 'भोजनानन्तरं स्वीकर्तुं स्मरतु।'
  }[lang] : {
    en: 'This should be taken before your meal.',
    hi: 'यह भोजन से पहले लेना है।',
    ta: 'சாப்பாட்டுக்கு முன் எடுத்துக்கொள்ளவும்.',
    te: 'ఇది భోజనం ముందు తీసుకోవాలి.',
    kn: 'ಇದು ಊಟದ ಮೊದಲು ತೆಗೆದುಕೊಳ್ಳಬೇಕು.',
    ml: 'ഇത് ഭക്ഷണം മുമ്പ് കഴിക്കണം.',
    bn: 'এটা খাবারের আগে খেতে হবে।',
    gu: 'આ ભોજન પહેલાં લેવું.',
    mr: 'हे जेवणापूर्वी घ्यावे.',
    pa: 'ਇਹ ਖਾਣੇ ਤੋਂ ਪਹਿਲਾਂ ਲੈਣਾ ਹੈ।',
    or: 'ଏହା ଭୋଜନ ପୂର୍ବରୁ ନିଅନ୍ତୁ।',
    ur: 'یہ کھانے سے پہلے لینا ہے۔',
    as: 'এয়া আহাৰৰ আগত লব লাগে।',
    mai: 'ई भोजन सँ पहिने लेबाक अछि।',
    sat: 'नोवा दका जोम लहा रे हताव हुयुग आ।',
    ks: 'یہ چھ کھین भ्रोह निउन।',
    ne: 'यो खाना अघि लिनु पर्छ।',
    kok: 'हे जेवणा पयलीं घेवपाक जाय.',
    sd: 'هي کائڻ کان اڳ وٺڻ گهرجي.',
    doi: 'एह रोटी खाने शा पहले लेना ऐ।',
    mni: 'मसि चाक चाद्रिङैदा लौगदबनि।',
    brx: 'बेखौ जानायनि सिगां लानाथारनांगोन।',
    sa: 'इदं भोजनात् पूर्वं स्वीकरणीयम्।'
  }[lang];

  switch (key) {
    case 'medicine_taken':
      return {
        en: `Great job! I've marked ${params.name} ${params.dosage} as taken.`,
        hi: `बहुत बढ़िया! मैंने ${params.name} ${params.dosage} को लिया हुआ चिह्नित किया है।`,
        ta: `நன்றாக செய்தீர்கள்! ${params.name} ${params.dosage} எடுத்ததாக குறித்துவிட்டேன்.`,
        te: `చాలా బాగా చేశారు! ${params.name} ${params.dosage} తీసుకున్నట్లు గుర్తించాను.`,
        kn: `ಚೆನ್ನಾಗಿದೆ! ${params.name} ${params.dosage} ತೆಗೆದುಕೊಂಡಂತೆ ಗುರುತಿಸಿದೆ.`,
        ml: `നന്നായി! ${params.name} ${params.dosage} എടുത്തതായി അടയാളപ്പെടുത്തി.`,
        bn: `দারুণ! ${params.name} ${params.dosage} নেওয়া হয়েছে বলে চিহ্নিত করেছি।`,
        gu: `શાબાશ! મેં ${params.name} ${params.dosage} લીધું એમ માર્ક કર્યું છે.`,
        mr: `छान! मी ${params.name} ${params.dosage} घेतल्याचे चिन्हांकित केले आहे.`,
        pa: `ਵਧੀਆ! ਮੈਂ ${params.name} ${params.dosage} ਲਿਆ ਹੋਇਆ ਮਾਰਕ ਕਰ ਦਿੱਤਾ ਹੈ।`,
        or: `ଭଲ! ମୁଁ ${params.name} ${params.dosage} ନିଆଯାଇଛି ବୋଲି ଚିହ୍ନିତ କରିଛି।`,
        ur: `بہت اچھا! میں نے ${params.name} ${params.dosage} کو نشان زد کر دیا ہے۔`,
        as: `বঢ়িয়া! মই ${params.name} ${params.dosage} লোৱা বুলি চিহ্নিত কৰিছো।`,
        mai: `बहुत नीक! हम ${params.name} ${params.dosage} कें लेल गेल चिन्हित कएने छी।`,
        sat: `बेस्ट! ${params.name} ${params.dosage} हताव अकाद में मेंते मार्क् केदा उञ।`,
        ks: `असल! ${params.name} ${params.dosage} निमुत निशान कोरुम।`,
        ne: `राम्रो! मैले ${params.name} ${params.dosage} लिएको चिन्ह लगाएँ।`,
        kok: `बरे! हांवें ${params.name} ${params.dosage} घेतलां अशें मार्क केलां.`,
        sd: `تمام سٺو! مون ${params.name} ${params.dosage} کي ورتل نشان ڪيو آهي.`,
        doi: `बडा शै! मैं ${params.name} ${params.dosage} गी लैदा निशान लाया ऐ।`,
        mni: `अफबा! इना ${params.name} ${params.dosage} लौरे खन् दुना मर्क तौरे।`,
        brx: `मोजां! आं ${params.name} ${params.dosage} खौ लाबाय होनना सिन होबाय।`,
        sa: `उत्तमम्! मया ${params.name} ${params.dosage} स्वीकृतमिति चिह्नितम्।`
      }[lang];
    case 'medicine_added':
      return {
        en: `I've added ${params.name} ${params.dosage} to your schedule for ${params.time}. ${afterMealText}`,
        hi: `मैंने ${params.name} ${params.dosage} को ${params.time} के लिए जोड़ दिया है। ${afterMealText}`,
        ta: `${params.name} ${params.dosage} மருந்தை ${params.time} க்கு சேர்த்துவிட்டேன். ${afterMealText}`,
        te: `${params.name} ${params.dosage} ను ${params.time} కి షెడ్యూల్‌లో జోడించాను. ${afterMealText}`,
        kn: `${params.name} ${params.dosage} ಅನ್ನು ${params.time} ಗೆ ವೇಳಾಪಟ್ಟಿಗೆ ಸೇರಿಸಿದ್ದೇನೆ. ${afterMealText}`,
        ml: `${params.name} ${params.dosage} ${params.time} ന് ഷെഡ്യൂളിൽ ചേർത്തു. ${afterMealText}`,
        bn: `${params.name} ${params.dosage} ${params.time} এর জন্য তালিকায় যোগ করেছি। ${afterMealText}`,
        gu: `${params.name} ${params.dosage} ને ${params.time} માટે ઉમેર્યું છે। ${afterMealText}`,
        mr: `मी ${params.name} ${params.dosage} ला ${params.time} साठी शेड्यूलमध्ये जोडले आहे. ${afterMealText}`,
        pa: `ਮੈਂ ${params.name} ${params.dosage} ਨੂੰ ${params.time} ਲਈ ਸ਼ੈਡਿਊਲ ਵਿੱਚ ਜੋੜ ਦਿੱਤਾ ਹੈ। ${afterMealText}`,
        or: `ମୁଁ ${params.name} ${params.dosage} କୁ ${params.time} ପାଇଁ ଯୋଡିଛି। ${afterMealText}`,
        ur: `میں نے ${params.name} ${params.dosage} کو ${params.time} کے لیے شیڈول میں شامل کیا ہے۔ ${afterMealText}`,
        as: `মই ${params.name} ${params.dosage} ক ${params.time} ৰ বাবে অনুসূচীত যোগ কৰিছো। ${afterMealText}`,
        mai: `हम ${params.name} ${params.dosage} कें ${params.time} लेल समय सारणी मे जोड़ि देल अछि। ${afterMealText}`,
        sat: `इञ ${params.name} ${params.dosage} दो ${params.time} लगित सेतेड लेदा। ${afterMealText}`,
        ks: `میں کور ${params.name} ${params.dosage} ${params.time} ختر शेड्युलस मंज़ शामिळ। ${afterMealText}`,
        ne: `मैले ${params.name} ${params.dosage} लाई ${params.time} को लागि तालिकामा थपेको छु। ${afterMealText}`,
        kok: `हांवें ${params.name} ${params.dosage} क ${params.time} खातीर वेळापत्रकांत जोडलां. ${afterMealText}`,
        sd: `مون ${params.name} ${params.dosage} کي ${params.time} لاءِ شيڊول ۾ شامل ڪيو آهي. ${afterMealText}`,
        doi: `मैं ${params.name} ${params.dosage} गी ${params.time} आस्तै टेम-टेबल च शामल कीता ऐ। ${afterMealText}`,
        mni: `इना ${params.name} ${params.dosage} बु ${params.time} गि दक थबक्थुरम्दा हप् चिल्ले। ${afterMealText}`,
        brx: `आं ${params.name} ${params.dosage} खौ ${params.time} नि थाखाय फारिलाइयाव दाजाबबाय। ${afterMealText}`,
        sa: `मया ${params.name} ${params.dosage} ${params.time} कृते समयसारिण्यां योजितम्। ${afterMealText}`
      }[lang];
    case 'medicine_reminder':
      return {
        en: `Reminder: It's time to take ${params.name} ${params.dosage}. ${afterMealText}`,
        hi: `रिमाइंडर: ${params.name} ${params.dosage} लेने का समय है। ${afterMealText}`,
        ta: `நினைவூட்டு: ${params.name} ${params.dosage} எடுத்துக்கொள்ள வேண்டிய நேரம். ${afterMealText}`,
        te: `గుర్తు: ${params.name} ${params.dosage} తీసుకునే సమయం. ${afterMealText}`,
        kn: `ಜ್ಞಾಪನೆ: ${params.name} ${params.dosage} ತೆಗೆದುಕೊಳ್ಳುವ ಸಮಯ. ${afterMealText}`,
        ml: `റിമൈൻഡർ: ${params.name} ${params.dosage} കഴിക്കേണ്ട സമയം. ${afterMealText}`,
        bn: `রিমাইন্ডার: ${params.name} ${params.dosage} খাওয়ার সময়। ${afterMealText}`,
        gu: `રીમાઈન્ડર: ${params.name} ${params.dosage} લેવાનો સમય છે. ${afterMealText}`,
        mr: `रिमाइंडर: ${params.name} ${params.dosage} घेण्याची वेळ झाली आहे. ${afterMealText}`,
        pa: `ਰੀਮਾਈਂਡਰ: ${params.name} ${params.dosage} ਲੈਣ ਦਾ ਸਮਾਂ ਹੈ। ${afterMealText}`,
        or: `ସ୍ମରଣ: ${params.name} ${params.dosage} ନିବା ସମୟ। ${afterMealText}`,
        ur: `یاد دہانی: ${params.name} ${params.dosage} لینے کا وقت ہے۔ ${afterMealText}`,
        as: `সোঁৱৰণি: ${params.name} ${params.dosage} লোৱাৰ সময় হ'ল। ${afterMealText}`,
        mai: `स्मरण: ${params.name} ${params.dosage} लेबाक समय भ गेल अछि। ${afterMealText}`,
        sat: `दिशौ: ${params.name} ${params.dosage} हताव रेयाक् ओक्तो हुयेना। ${afterMealText}`,
        ks: `یاد-دہانی: ${params.name} ${params.dosage} نینوک وخت गोबर۔ ${afterMealText}`,
        ne: `रिमाइन्डर: ${params.name} ${params.dosage} लिने समय भयो। ${afterMealText}`,
        kok: `याद: ${params.name} ${params.dosage} घेवपाचो वेळ जाला. ${afterMealText}`,
        sd: `يادگيري: ${params.name} ${params.dosage} وٺڻ جو وقت ٿيو آهي. ${afterMealText}`,
        doi: `चेतो: ${params.name} ${params.dosage} लेने दा टैम होई गया ऐ। ${afterMealText}`,
        mni: `निंशिंगहन्b: ${params.name} ${params.dosage} लौбгि मतम् ओइре। ${afterMealText}`,
        brx: `गोसोखां: ${params.name} ${params.dosage} खौ लानायनि सम जाबाय। ${afterMealText}`,
        sa: `स्मारकम्: ${params.name} ${params.dosage} स्वीकरणस्य समयः अस्ति। ${afterMealText}`
      }[lang];
    case 'vitals_reminder':
      return {
        en: 'Daily health check reminder: Please check your blood pressure and sugar levels now.',
        hi: 'दैनिक स्वास्थ्य जांच: कृपया अभी अपना ब्लड प्रेशर और शुगर जांचें।',
        ta: 'தினசரி உடல்நலம் சோதனை: இரத்த அழுத்தம் மற்றும் சர்க்கரையை இப்போது சரிபார்க்கவும்.',
        te: 'రోజువారీ ఆరోగ్య గుర్తు: ఇప్పుడు బీపీ మరియు షుగర్ స్థాయిలను చెక్ చేయండి.',
        kn: 'ದೈನಂದಿನ ಆರೋಗ್ಯ ಜ್ಞಾಪನೆ: ಈಗ ರಕ್ತದೊತ್ತಡ ಮತ್ತು ಸಕ್ಕರೆ ಮಟ್ಟವನ್ನು ಪರಿಶೀಲಿಸಿ.',
        ml: 'ദൈനംദിന ആരോഗ്യ പരിശോധന: ഇപ്പോൾ ബ്ലഡ് പ്രഷറും ഷുഗറും പരിശോധിക്കുക.',
        bn: 'দৈনিক স্বাস্থ্য পরীক্ষা: এখনই রক্তচাপ এবং সুগার পরীক্ষা করুন।',
        gu: 'દૈનિક આરોગ્ય તપાસ: હવે બ્લડ પ્રેશર અને સુગર તપાસો.',
        mr: 'दैनिक आरोग्य तपासणी: कृपया आता तुमचा रक्तदाब आणि साखर तपासा.',
        pa: 'ਰੋਜ਼ਾਨਾ ਸਿਹਤ ਜਾਂਚ: ਹੁਣੇ ਬਲੱਡ ਪ੍ਰੈਸ਼ਰ ਅਤੇ ਸ਼ੂਗਰ ਚੈੱਕ ਕਰੋ.',
        or: 'ଦୈନିକ ସ୍ୱାସ୍ଥ୍ୟ ଯାଞ୍ଚ: ଏବେ ରକ୍ତଚାପ ଏବଂ ସୁଗର ଯାଞ୍ଚ କରନ୍ତୁ।',
        ur: 'روزانہ صحت کی جانچ: براہ کرم اب اپنا بلڈ پریشر اور شوگر چیک کریں۔',
        as: 'দৈনিক স্বাস্থ্য পৰীক্ষা: অনুগ্ৰহ কৰি আপোনাৰ ব্লাড প্ৰেচাৰ আৰু চুগাৰ পৰীক্ষা কৰক।',
        mai: 'दैनिक स्वास्थ्य जाँच: कृपा कऽ अपना रक्तचाप आ चीनी कऽ स्तर कऽ जाँच करू।',
        sat: 'दिनम हिलक् सांवार् ञेल: दया काते बीपी आर सुगार चेक में।',
        ks: 'دوه دیش صحتچ جانچ: मेहरबानी करित पनुन बीपी त शुगर चेक।',
        ne: 'दैनिक स्वास्थ्य जाँच: कृपया अब आफ्नो रक्तचाप र चिनीको स्तर जाँच गर्नुहोस्।',
        kok: 'दिसपट्टी भलायकी तपासणी: उपकार करून तुमचो रक्तदाब आनी साकर आतां तपासात.',
        sd: 'روزاني صحت جي چڪاس: مھرباني ڪري ھاڻي پنھنجي بلڊ پريشر ۽ شوگر چيڪ ڪريو.',
        doi: 'रोज दी सेहत परख: किरपा करियै एह्ले अपनी बीपी ते शूगर परखो।',
        mni: 'नुमित् खुदिंगगि हकशेल येन्shिनब: चन्बिदुना हौजिक् नहक्कि बी पी अमसुंग सुगर लेवल येन्गउ।',
        brx: 'सानफ्रोमबो देहा नायबिजिरनाय: अननानै दा नोंनि थौ-दिदोम आरो चिनी नि थाखोखौ नायबिजिर।',
        sa: 'दैनिक-स्वास्थ्य-परीक्षणम्: कृपया इदानीं स्वस्य रक्तचापम् शर्करास्तरं च परीक्षताम्।'
      }[lang];
  }
}

const App: React.FC = () => {
  const [isSimpleMode, setIsSimpleMode] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [activeTab, setActiveTab] = useState<'home' | 'meds' | 'docs' | 'stats' | 'face' | 'predict' | 'admin'>('home');
  const [medicines, setMedicines] = useState<any[]>([]);
  const [vitals, setVitals] = useState({
    bp: { systolic: 118, diastolic: 79, lastChecked: '2 hours ago' },
    sugar: { level: 95, lastChecked: '1 hour ago' },
    heartRate: { bpm: 72, lastChecked: 'just now' }
  });
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [adminUsers, setAdminUsers] = useState<any[]>([]);
  const [adminUsersLoading, setAdminUsersLoading] = useState(false);
  const [adminUsersError, setAdminUsersError] = useState('');
  const [adminSelectedUser, setAdminSelectedUser] = useState<any>(null);
  const [adminVitalsLoading, setAdminVitalsLoading] = useState(false);
  const [adminVitalsError, setAdminVitalsError] = useState('');
  const [adminVitalsHistory, setAdminVitalsHistory] = useState<any[]>([]);
  const [aiResponse, setAiResponse] = useState('');
  const [continuousListening, setContinuousListening] = useState(true); // Default Always Active

  const [reminderQueue, setReminderQueue] = useState<string[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [lastMedicineReminderAt, setLastMedicineReminderAt] = useState<Record<number, number>>({});
  const [lastPreReminderAt, setLastPreReminderAt] = useState<Record<number, number>>({});

  const [showSettings, setShowSettings] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showMedicineForm, setShowMedicineForm] = useState(false); // Added this state

  // New Auth States
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '', phone: '' });
  const [authError, setAuthError] = useState('');
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [confirmModal, setConfirmModal] = useState<{ isOpen: boolean, title: string, message: string, onConfirm: () => void } | null>(null);

  // Fetch initial data from backend & Load Session
  useEffect(() => {
    // Load session from local storage
    const savedUser = localStorage.getItem('user');
    if (savedUser) {
      try {
        const user = JSON.parse(savedUser);
        setCurrentUser(user);
        setIsLoggedIn(true);
      } catch (e) {
        console.error("Error parsing saved user", e);
        localStorage.removeItem('user');
      }
    }
  }, []);

  useEffect(() => {
    if (!isLoggedIn || !currentUser) return;

    const fetchData = async () => {
      try {
        const medsRes = await fetch(`${API_BASE_URL}/medicines?user_id=${currentUser.id}`);
        const medsData = await medsRes.json();
        if (medsData.medicines) {
          // Normalize after_meal to afterMeal
          setMedicines(medsData.medicines.map((m: any) => ({
            ...m,
            afterMeal: m.after_meal
          })));
        }

        const vitalsRes = await fetch(`${API_BASE_URL}/vitals?user_id=${currentUser.id}`);
        const vitalsData = await vitalsRes.json();
        setVitals({
          bp: {
            systolic: vitalsData.bp.systolic,
            diastolic: vitalsData.bp.diastolic,
            lastChecked: vitalsData.bp.last_checked
          },
          sugar: {
            level: vitalsData.sugar.level,
            lastChecked: vitalsData.sugar.last_checked
          },
          heartRate: {
            bpm: vitalsData.heart_rate.bpm,
            lastChecked: vitalsData.heart_rate.last_checked
          }
        });
      } catch (error) {
        console.error("Error fetching data:", error);
      }
    };
    fetchData();
  }, [isLoggedIn, currentUser]);

  const refreshAdminUsers = async () => {
    if (!currentUser || currentUser.role !== 'admin') return;
    setAdminUsersLoading(true);
    setAdminUsersError('');
    try {
      const res = await fetch(`${API_BASE_URL}/admin/users`);
      const data = await res.json();
      if (!res.ok) {
        setAdminUsersError(data.detail || 'Failed to load users');
        return;
      }
      setAdminUsers(Array.isArray(data.users) ? data.users : []);
    } catch (e) {
      setAdminUsersError('Failed to load users');
    } finally {
      setAdminUsersLoading(false);
    }
  };

  useEffect(() => {
    if (!isLoggedIn || !currentUser) return;
    if (currentUser.role !== 'admin') return;
    if (activeTab !== 'admin') return;
    refreshAdminUsers();
  }, [activeTab, isLoggedIn, currentUser]);

  const adminBanUser = async (userId: number) => {
    const daysStr = window.prompt('Ban how many days?', '7');
    if (!daysStr) return;
    const days = Number(daysStr);
    if (!Number.isFinite(days) || days <= 0) return;
    const reason = window.prompt('Ban reason?', 'Admin action') || 'Admin action';

    try {
      const res = await fetch(`${API_BASE_URL}/admin/users/ban`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId, days, reason })
      });
      if (res.ok) {
        await refreshAdminUsers();
      }
    } catch {
    }
  };

  const adminLoadVitals = async (user: any) => {
    if (!user) return;
    setAdminSelectedUser(user);
    setAdminVitalsLoading(true);
    setAdminVitalsError('');
    try {
      const res = await fetch(`${API_BASE_URL}/admin/users/${user.id}/vitals?limit=50`);
      const data = await res.json();
      if (!res.ok) {
        setAdminVitalsError(data.detail || 'Failed to load vitals');
        setAdminVitalsHistory([]);
        return;
      }
      setAdminVitalsHistory(Array.isArray(data.history) ? data.history : []);
    } catch {
      setAdminVitalsError('Failed to load vitals');
      setAdminVitalsHistory([]);
    } finally {
      setAdminVitalsLoading(false);
    }
  };

  const adminUnbanUser = async (userId: number) => {
    try {
      const res = await fetch(`${API_BASE_URL}/admin/users/unban`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId })
      });
      if (res.ok) {
        await refreshAdminUsers();
      }
    } catch {
    }
  };

  const adminDeleteUser = async (userId: number) => {
    setConfirmModal({
      title: 'Delete User',
      message: 'This will permanently remove their medicines, appointments, and vitals. Are you sure?',
      onConfirm: async () => {
        try {
          const res = await fetch(`${API_BASE_URL}/admin/users/${userId}`, {
            method: 'DELETE'
          });
          if (res.ok) {
            await refreshAdminUsers();
            playSound('success');
          }
        } catch (e) {
          console.error("Delete user failed", e);
        }
      }
    });
  };

  const adminSetUserLanguage = async (userId: number, language: SupportedLang) => {
    try {
      const res = await fetch(`${API_BASE_URL}/admin/users/language`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId, language })
      });
      if (res.ok) {
        await refreshAdminUsers();
      }
    } catch {
    }
  };

  const speak = (text: string, language?: SupportedLang, options: { type?: 'ai' | 'reminder' } = {}) => {
    if ('speechSynthesis' in window) {
      if (currentUser) {
        if (options.type === 'reminder' && currentUser.voice_reminders_enabled === false) return;
        if (options.type === 'ai' && currentUser.ai_enabled === false) return;
        if (options.type !== 'reminder' && options.type !== 'ai' && currentUser.voice_enabled === false) return;
      }

      setIsSpeaking(true);
      speechSynthesis.cancel();

      // Determine Language
      let lang: SupportedLang;
      if (options.type === 'ai' && currentUser?.ai_language) {
        lang = currentUser.ai_language as SupportedLang;
      } else {
        lang = language || (currentUser?.preferred_language as SupportedLang) || detectLangFromText(text);
      }
      const locale = langToSpeechCode(lang);

      // --- NEURAL TTS (Server-Side) ---
      playNeuralAudio(text, lang).then(success => {
        if (success) {
          if (currentAudio) {
            currentAudio.onended = () => { setIsSpeaking(false); URL.revokeObjectURL(currentAudio!.src); currentAudio = null; };
          }
        } else {
          // --- FALLBACK: LOCAL TTS ---
          speakLocal(text, locale, lang);
        }
      });
    }
  };

  const speakLocal = (text: string, locale: string, lang: SupportedLang) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = locale;

    // Dynamic Rate Adjustment for Indic Languages to prevent word merging
    const isIndic = ['hi', 'te', 'ta', 'kn', 'ml', 'gu', 'bn', 'mr', 'pa'].some(l => locale.startsWith(l));
    utterance.rate = isIndic ? 0.8 : 0.9;
    utterance.pitch = 1;
    utterance.volume = 1.0;

    let voices = speechSynthesis.getVoices();
    if (voices.length === 0) {
      speechSynthesis.onvoiceschanged = () => { voices = speechSynthesis.getVoices(); };
    }

    let selectedVoice: SpeechSynthesisVoice | undefined;

    // 0. Manual User Preference (Highest Priority)
    if (currentUser?.preferred_voice_uri) {
      selectedVoice = voices.find(v => v.voiceURI === currentUser.preferred_voice_uri);
      if (selectedVoice) {
        console.log(`[Voice] Using user preferred voice: ${selectedVoice.name}`);
      }
    }

    if (!selectedVoice) {
      // 1. Exact match with preferred characteristics (Google/Neural/Female/Natural)
      selectedVoice = voices.find(v =>
        v.lang === locale &&
        (v.name.includes('Google') || v.name.includes('Neural') || v.name.includes('Natural') || v.name.includes('Female') || v.name.includes('Kalpana'))
      );
    }

    // 2. Exact match any voice
    if (!selectedVoice) {
      selectedVoice = voices.find(v => v.lang === locale);
    }

    // 3. Fuzzy match (e.g. 'hi' matches 'hi-IN')
    if (!selectedVoice) {
      const shortLang = locale.split('-')[0];
      selectedVoice = voices.find(v => v.lang.startsWith(shortLang) && v.name.includes('Google'));

      if (!selectedVoice) {
        selectedVoice = voices.find(v => v.lang.startsWith(shortLang));
      }
    }

    if (selectedVoice) {
      utterance.voice = selectedVoice;
      console.log(`[Voice] Speaking with ${selectedVoice.name} (${selectedVoice.lang})`);
    } else {
      console.warn(`[Voice] No voice found for ${locale}. Using system default.`);
    }

    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = (e) => {
      console.error("Speech error", e);
      setIsSpeaking(false);
    };

    speechSynthesis.speak(utterance);
  };

  const handleUpdateSettings = async (newSettings: any) => {
    if (!currentUser) return;

    // Validate settings object
    if (!newSettings || typeof newSettings !== 'object' || Object.keys(newSettings).length === 0) {
      console.warn("[Settings] No valid settings provided, skipping update");
      return;
    }

    try {
      // Optimistic Update
      const updatedUser = { ...currentUser, ...newSettings };
      setCurrentUser(updatedUser);
      localStorage.setItem('user', JSON.stringify(updatedUser)); // Persist update

      const res = await fetch(`${API_BASE_URL}/api/settings/${currentUser.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSettings)
      });

      if (!res.ok) {
        throw new Error(`Server rejected settings update: ${res.status}`);
      }

      console.log("[Settings] Settings updated successfully");
    } catch (e) {
      console.error("Failed to update settings", e);
      alert("Note: Settings saved locally but failed to sync with server. Please check connection.");
    }
  };

  const checkReminders = () => {
    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    // Check medicine reminders
    const preferredLang: SupportedLang = (currentUser?.preferred_language as SupportedLang) || 'en';

    medicines.forEach(med => {
      if (!med.taken) {
        const medMinutes = parseTimeToMinutes(med.time);
        if (medMinutes === null) return;

        const isDue = currentMinutes >= medMinutes;
        if (!isDue) return;

        const lastAt = lastMedicineReminderAt[med.id] || 0;
        const repeatEveryMs = 5 * 60 * 1000;
        if (Date.now() - lastAt < repeatEveryMs) return;

        // Check if medicine has expired (end_date)
        if (med.end_date) {
          const today = new Date().toISOString().split('T')[0];
          if (today > med.end_date) return;
        }

        const reminder = t(
          'medicine_reminder',
          { name: med.name, dosage: med.dosage, afterMeal: !!med.afterMeal },
          preferredLang
        );
        setReminderQueue(prev => [...prev, reminder]);
        speak(reminder, preferredLang, { type: 'reminder' });
        setLastMedicineReminderAt(prev => ({ ...prev, [med.id]: Date.now() }));
      } else {
        // Pre-reminder Check: Beep 3 minutes before
        const medMinutes = parseTimeToMinutes(med.time);
        if (medMinutes !== null) {
          const diff = medMinutes - currentMinutes;
          const lastPre = lastPreReminderAt[med.id] || 0;
          // Trigger 3 mins before, allowing a 1-minute window
          if (diff === 3 && (Date.now() - lastPre > 60000)) {
            console.log(`[Pre-Reminder] Beeping for ${med.name}`);
            playSound('alert');
            setLastPreReminderAt(prev => ({ ...prev, [med.id]: Date.now() }));
          }
        }
      }
    });

    // Check vitals reminders
    const vitalsCheckTimes = [8 * 60, 14 * 60, 20 * 60];
    if (vitalsCheckTimes.includes(currentMinutes)) {
      const reminder = t('vitals_reminder', {}, preferredLang);
      setReminderQueue(prev => [...prev, reminder]);
      speak(reminder, preferredLang, { type: 'reminder' });
    }
  };

  // Check for reminders every minute
  useEffect(() => {
    const interval = setInterval(checkReminders, 60000); // Check every minute
    return () => clearInterval(interval);
  }, [medicines]);

  const playSound = (type: string) => {
    const audio = new Audio();
    switch (type) {
      case 'click':
        audio.src = 'data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBSuBzvLZiTYIG2m98OScTgwOUarm7blmFgU7k9n1unEiBC13yO/eizEIHWq+8+OWT';
        break;
      case 'success':
        audio.src = 'data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHf8N2QQAoUXrTp66hVFApGn+DyvmwhBSuBzvLZiTYIG2m98OScTgwOUarm7blmFgU7k9n1unEiBC13yO/eizEIHWq+8+OWT';
        break;
      case 'alert':
        audio.src = 'data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBSuBzvLZiTYIG2m98OScTgwOUarm7blmFgU7k9n1unEiBC13yO/eizEIHWq+8+OWT';
        break;
    }
    audio.volume = 0.3;
    audio.play().catch(() => { });
  };

  const startListening = async () => {
    // Check if SpeechRecognition is available
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      console.error("[Voice] SpeechRecognition not supported in this browser");
      setIsListening(false);
      setAiResponse('Voice recognition is not supported in your browser. Please try Chrome or Edge.');
      playSound('alert');
      return;
    }

    // Prevent multiple recognition instances
    if (isListening) {
      console.log("[Voice] Already listening, stopping first...");
      stopListening();
      return;
    }

    // Toggle continuous listening
    if (continuousListening) {
      setContinuousListening(false);
      playSound('click');
      return;
    }

    setIsListening(true);
    playSound('click');

    try {
      const recognition = new SpeechRecognition();
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      const preferredLang: SupportedLang = (currentUser?.preferred_language as SupportedLang) || 'en';
      const speechCode = langToSpeechCode(preferredLang);
      console.log(`[Voice] Starting recognition in language: ${preferredLang} (${speechCode})`);
      recognition.lang = speechCode;

      recognition.onresult = async (event: any) => {
        const transcript = String(event.results?.[0]?.[0]?.transcript || '').trim();
        console.log(`[Voice] Transcript: ${transcript}`);

        // 1. Dynamic Language Detection (Transliterated/Script)
        const detectedLang = detectLangFromText(transcript);
        const currentPref: SupportedLang = (currentUser?.preferred_language as SupportedLang) || 'en';
        const aiLang: SupportedLang = (currentUser?.ai_language as SupportedLang) || currentPref;

        // If we detected a specific local language but current AI/Pref is 'en', prioritize the detected language
        // Otherwise, use the user's dedicated AI language preference.
        const effectiveLang = (detectedLang !== 'en') ? detectedLang : aiLang;

        console.log(`[Voice] Detected: ${detectedLang}, AI Pref: ${aiLang}, Sending: ${effectiveLang}`);

        try {
          const response = await fetch(`${API_BASE_URL}/ai/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: transcript, user_id: currentUser.id, language: effectiveLang })
          });
          const data = await response.json();

          // Handle Actions from AI
          if (data.intent === 'update_settings' && data.response_text === undefined) {
            // In case Gemini returns structured data without response_text handling
          }

          // If AI requested a language update via parameters
          // Note: Backend ai_chat return result usually includes intent or action
          if (data.intent === 'update_settings') {
            // Re-fetch user or optimistic update? 
            // The backend already updated DB, but we should update local state to trigger UI switch
            // We don't have the parameters here in the flat response structure currently, 
            // but we can infer or refine the API return. 
            // Let's assume the backend returned the new response and we just need to re-fetch settings or wait.
            // BETTER: We should probably trigger a data refresh.
            console.log("[Voice] AI requested settings update.");
            // Refresh user details to get new language
            await fetch(`${API_BASE_URL}/medicines?user_id=${currentUser.id}`);
          }

          setAiResponse(data.response);
          playSound('success');
          speak(data.response, effectiveLang, { type: 'ai' });

          // If the intent was explicitly to switch language, we might need a 1sec delay then refresh
          if (data.intent === 'update_settings') {
            // Manual re-fetch of user settings would be ideal
            setTimeout(async () => {
              const res = await fetch(`${API_BASE_URL}/api/settings/${currentUser.id}`);
              if (res.ok) {
                const updatedUser = await res.json();
                setCurrentUser(updatedUser);
                localStorage.setItem('user', JSON.stringify(updatedUser));
              }
            }, 500);
          }

        } catch (error) {
          console.error('AI Chat error:', error);
        } finally {
          setIsListening(false);
        }
      };

      recognition.onerror = (e: any) => {
        console.error("[Voice] Recognition error:", e);
        setIsListening(false);

        // Handle specific error cases
        if (e.error === 'no-speech') {
          console.log("[Voice] No speech detected");
          setAiResponse('I didn\'t hear anything. Please try again.');
        } else if (e.error === 'not-allowed') {
          console.error("[Voice] Microphone permission denied");
          setAiResponse('Microphone access was denied. Please allow microphone access in your browser settings.');
        } else if (e.error === 'network') {
          console.error("[Voice] Network error");
          setAiResponse('Network error occurred. Please check your internet connection.');
        } else {
          console.error(`[Voice] Unknown error: ${e.error}`);
          setAiResponse('Voice recognition encountered an error. Please try again.');
        }
        playSound('alert');
      };

      recognition.onend = () => {
        console.log("[Voice] Recognition ended");
        setIsListening(false);

        // Auto-restart if continuous mode is on
        if (continuousListening) {
          console.log("[Voice] Auto-restarting recognition (Continuous Mode)...");
          setTimeout(() => {
            if (continuousListening && !isListening) {
              try {
                recognition.start();
                setIsListening(true);
              } catch (err) {
                console.error("[Voice] Failed to restart recognition:", err);
                setContinuousListening(false);
              }
            }
          }, 1000); // Longer delay to prevent conflicts
        }
      };

      // Store recognition instance for cleanup
      (window as any).currentRecognition = recognition;

      try {
        recognition.start();
        console.log("[Voice] Recognition started successfully");
      } catch (error) {
        console.error("[Voice] Failed to start recognition:", error);
        setIsListening(false);
        setAiResponse('Failed to start voice recognition. Please try again.');
        playSound('alert');
      }
    } catch (error) {
      console.error("[Voice] Error setting up recognition:", error);
      setIsListening(false);
      setAiResponse('Failed to initialize voice recognition. Please try again.');
      playSound('alert');
    }
  };

  const stopListening = () => {
    setContinuousListening(false);
    setIsListening(false);

    // Stop any active recognition
    if ((window as any).currentRecognition) {
      try {
        (window as any).currentRecognition.stop();
        (window as any).currentRecognition = null;
      } catch (error) {
        console.error("[Voice] Error stopping recognition:", error);
      }
    }

    // Cancel any ongoing speech synthesis
    if ('speechSynthesis' in window) {
      speechSynthesis.cancel();
    }

    console.log("[Voice] Listening stopped");
  };

  const toggleListening = () => {
    if (isListening) stopListening();
    else startListening();
  };

  // Restart voice recognition when language changes
  useEffect(() => {
    if (currentUser?.preferred_language) {
      const preferredLang = currentUser.preferred_language as SupportedLang;
      console.log(`Language updated to ${preferredLang}. Restarting voice...`);

      // Force restart recognition if active
      if (isListening) {
        setIsListening(false);
        setTimeout(() => setIsListening(true), 500);
      }
    }
  }, [currentUser?.preferred_language]);

  const toggleMedicine = async (id: number, taken: boolean) => {
    const med = medicines.find(m => m.id === id);
    if (!med) return;

    try {
      const response = await fetch(`${API_BASE_URL}/medicines/${id}?taken=${taken}`, {
        method: 'PUT'
      });

      if (response.ok) {
        setMedicines(meds => meds.map(medicine =>
          medicine.id === id ? { ...medicine, taken: taken, last_taken_today: taken } : medicine
        ));
        playSound('success');

        if (taken) {
          const preferredLang: SupportedLang = (currentUser?.preferred_language as SupportedLang) || 'en';
          const confirmation = t('medicine_taken', { name: med.name, dosage: med.dosage }, preferredLang);
          speak(confirmation, preferredLang, { type: 'reminder' });
        }
      }
    } catch (error) {
      console.error("Error toggling medicine status:", error);
    }
  };

  const deleteMedicine = async (id: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();

    setConfirmModal({
      title: 'Remove Medicine',
      message: 'Are you sure you want to remove this medication?',
      onConfirm: async () => {
        // Optimistic update
        const previousMedicines = [...medicines];
        setMedicines(meds => meds.filter(m => Number(m.id) !== Number(id)));
        playSound('click');

        try {
          console.log(`[Delete] Sending DELETE request for ID: ${id}`);
          const res = await fetch(`${API_BASE_URL}/medicines/${id}`, { method: 'DELETE' });
          const data = await res.json();
          console.log(`[Delete] Server response:`, data);
          if (!res.ok) {
            throw new Error(data.detail || 'Failed to delete');
          }
          playSound('success');
        } catch (error) {
          console.error("[Delete] Failed to delete medicine:", error);
          setMedicines(previousMedicines);
          alert(`Could not delete: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }
    });
  };

  const addManualMedicine = async (medicine: any) => {
    try {
      const response = await fetch(`${API_BASE_URL}/medicines`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: medicine.name,
          dosage: medicine.dosage,
          time: medicine.time,
          after_meal: !!medicine.afterMeal,
          user_id: currentUser.id,
          end_date: medicine.endDate || null
        })
      });

      if (response.ok) {
        const data = await response.json();
        setMedicines(meds => [...meds, { ...data.medicine, afterMeal: data.medicine.after_meal }]);
        setShowMedicineForm(false);
        playSound('success');

        const preferredLang: SupportedLang = (currentUser?.preferred_language as SupportedLang) || 'en';
        const confirmation = t(
          'medicine_added',
          { name: medicine.name, dosage: medicine.dosage, time: medicine.time, afterMeal: !!medicine.afterMeal },
          preferredLang
        );
        speak(confirmation, preferredLang, { type: 'reminder' });
      }
    } catch (error) {
      console.error("Error adding medicine:", error);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setIsAuthenticating(true);

    try {
      const endpoint = authMode === 'signin' ? '/api/login' : '/api/signup';
      const body = authMode === 'signin'
        ? { name_or_email: authForm.email, password: authForm.password }
        : { name: authForm.name, email: authForm.email, password: authForm.password, phone: authForm.phone };

      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      const data = await response.json();

      if (response.ok && data.success) {
        if (authMode === 'signup') {
          setAuthMode('signin');
          setAuthError('Account created! Please sign in.');
          setAuthForm(prev => ({ ...prev, password: '' }));
        } else {
          setCurrentUser(data.user);
          setIsLoggedIn(true);
          localStorage.setItem('user', JSON.stringify(data.user)); // Persist session
          playSound('success');
        }
        setAuthError(data.detail || 'Authentication failed');
      }
    } catch (error) {
      console.error("Auth error:", error);
      setAuthError('Connection error. Please try again.');
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('user');
    setCurrentUser(null);
    setIsLoggedIn(false);
    setContinuousListening(false);
    window.location.reload();
  };

  if (!isLoggedIn) {
    return (
      <div className="min-h-screen flex flex-col md:flex-row bg-white overflow-hidden">
        {/* Left Side: Welcoming Message */}
        <div className="hidden md:flex flex-1 p-16 flex-col justify-between text-white relative overflow-hidden">
          {/* Animated Mesh Gradient Background */}
          <div className="absolute inset-0 z-0">
            <div className="absolute top-[-20%] left-[-20%] w-[80%] h-[80%] bg-sapphire-600/40 rounded-full blur-[120px] animate-pulse-slow" />
            <div className="absolute bottom-[-10%] right-[-10%] w-[60%] h-[60%] bg-emerald-500/30 rounded-full blur-[100px] animate-pulse" />
            <div className="absolute inset-0 bg-gradient-to-br from-sapphire-700 via-sapphire-800 to-emerald-900 -z-10" />
            {/* Noise Texture Overlay */}
            <div className="absolute inset-0 opacity-[0.03] pointer-events-none bg-[url('https://grainy-gradients.vercel.app/noise.svg')] contrast-150 brightness-100" />
          </div>

          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
            className="z-10"
          >
            <div className="flex items-center gap-4 mb-12">
              <div className="w-14 h-14 bg-white/10 backdrop-blur-xl rounded-2xl flex items-center justify-center border border-white/20 shadow-2xl">
                <Heart className="w-10 h-10 text-emerald-400 fill-emerald-400/20" />
              </div>
              <span className="text-3xl font-black tracking-tighter premium-text-display">EG AI</span>
            </div>

            <h1 className="text-8xl font-black mb-8 leading-[0.9] premium-text-display">
              Welcome<br />
              Back, <span className="premium-text-serif font-light text-emerald-300">Guardian.</span>
            </h1>
            <p className="text-xl text-emerald-50/60 leading-relaxed max-w-md font-medium">
              Your health isn't just a number. It's our priority. Let's make today safe and simple together.
            </p>
          </motion.div>

          <div className="relative z-10 space-y-8">
            <div className="flex gap-4">
              <div className="p-4 bg-white/10 backdrop-blur-md rounded-2xl border border-white/10">
                <ShieldCheck className="w-8 h-8" />
                <p className="text-xs font-bold mt-2 opacity-60">SECURE</p>
              </div>
              <div className="p-4 bg-white/10 backdrop-blur-md rounded-2xl border border-white/10">
                <Zap className="w-8 h-8 text-yellow-300" />
                <p className="text-xs font-bold mt-2 opacity-60">SMART UI</p>
              </div>
            </div>
          </div>

          {/* Background Decorative Elements */}
          <div className="absolute top-[-10%] right-[-10%] w-96 h-96 bg-white/10 rounded-full blur-3xl" />
          <div className="absolute bottom-[-5%] left-[-5%] w-64 h-64 bg-emerald-400/20 rounded-full blur-3xl" />
        </div>

        {/* Right Side: Login Interaction */}
        <div className={cn("flex-1 flex items-center justify-center p-8 transition-colors duration-700", isSimpleMode ? "bg-sapphire-50/60" : "bg-sapphire-100/40")}>
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-lg"
          >
            <div className="mb-12 block md:hidden">
              <h1 className="text-4xl font-black text-sapphire-600 mb-2">Elderly Guardian AI</h1>
              <p className="text-slate-600">Welcome back to your companion.</p>
            </div>

            <div className="glass-card p-12 shadow-[0_32px_80px_-20px_rgba(0,0,0,0.08)] border border-white/40">
              <h2 className="text-4xl font-black text-slate-900 mb-2 premium-text-display">
                {authMode === 'signin' ? 'Sign In' : 'Create Account'}
              </h2>
              <p className="text-slate-600 mb-10">
                {authMode === 'signin'
                  ? 'Access your health dashboard.'
                  : 'Start your personal health journey today.'}
              </p>

              <form onSubmit={handleAuth} className="space-y-6">
                {authMode === 'signup' && (
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-sapphire-800 ml-2 uppercase tracking-widest">Full Name</label>
                    <input
                      type="text"
                      required
                      placeholder="John Doe"
                      className="glass-input w-full"
                      value={authForm.name}
                      onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <label className="text-sm font-bold text-sapphire-800 ml-2 uppercase tracking-widest">Email Address</label>
                  <input
                    type="email"
                    required
                    placeholder="john@example.com"
                    className="glass-input w-full"
                    value={authForm.email}
                    onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-bold text-sapphire-800 ml-2 uppercase tracking-widest">Password</label>
                  <input
                    type="password"
                    required
                    placeholder="••••••••"
                    className="glass-input w-full"
                    value={authForm.password}
                    onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  />
                </div>

                {authMode === 'signin' && (
                  <div className="flex flex-col gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthForm(prev => ({
                          ...prev,
                          email: 'admin@elderlyguardian.com',
                          password: 'admin123'
                        }));
                        setAuthError('');
                      }}
                      className="w-full p-3 border-2 border-sapphire-200 text-sapphire-700 rounded-xl font-bold hover:bg-sapphire-50 transition-colors"
                    >
                      Use Default Admin Login
                    </button>
                    <div className="text-xs text-sapphire-600/70 text-center">
                      Admin ID: <b>admin@elderlyguardian.com</b> | Password: <b>admin123</b>
                    </div>
                  </div>
                )}

                {authMode === 'signup' && (
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-sapphire-800 ml-2 uppercase tracking-widest">Phone Number (Optional)</label>
                    <input
                      type="tel"
                      placeholder="+1 (555) 000-0000"
                      className="glass-input w-full"
                      value={authForm.phone}
                      onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value })}
                    />
                  </div>
                )}

                {authError && (
                  <motion.div
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="p-4 bg-red-50 border border-red-100 text-red-600 rounded-xl text-sm font-medium flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4" />
                    {authError}
                  </motion.div>
                )}

                <button
                  type="submit"
                  disabled={isAuthenticating}
                  className="btn-premium w-full py-6 text-2xl group shadow-2xl mt-4"
                >
                  {isAuthenticating ? (
                    <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}>
                      <Activity className="w-8 h-8" />
                    </motion.div>
                  ) : (
                    <>
                      {authMode === 'signin' ? 'Sign In' : 'Sign Up'}
                      <ChevronRight className="w-8 h-8 group-hover:translate-x-1 transition-transform" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-10 text-center">
                <button
                  onClick={() => {
                    setAuthMode(authMode === 'signin' ? 'signup' : 'signin');
                    setAuthError('');
                  }}
                  className="text-sapphire-600 font-bold hover:underline decoration-2 underline-offset-4"
                >
                  {authMode === 'signin'
                    ? "Don't have an account? Sign Up"
                    : "Already have an account? Sign In"}
                </button>
              </div>

              <div className="flex items-center gap-4 py-4">
                <div className="h-px bg-sapphire-200/60 flex-1" />
                <span className="text-sapphire-600/70 font-bold text-xs uppercase tracking-widest">Aesthetic Choice</span>
                <div className="h-px bg-sapphire-200/60 flex-1" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <button
                  onClick={() => { setIsSimpleMode(true); playSound('click'); }}
                  className={cn("p-6 rounded-3xl border-2 transition-all flex flex-col items-center gap-3", isSimpleMode ? "border-sapphire-500 bg-sapphire-50/60 shadow-inner" : "border-sapphire-100 bg-white hover:border-sapphire-200")}
                >
                  <div className={cn("w-12 h-12 rounded-full flex items-center justify-center", isSimpleMode ? "bg-sapphire-500 text-white" : "bg-sapphire-50 text-sapphire-400")}>
                    <Zap className="w-6 h-6" />
                  </div>
                  <span className={cn("font-bold", isSimpleMode ? "text-sapphire-700" : "text-slate-600")}>SIMPLE</span>
                </button>
                <button
                  onClick={() => { setIsSimpleMode(false); playSound('click'); }}
                  className={cn("p-6 rounded-3xl border-2 transition-all flex flex-col items-center gap-3", !isSimpleMode ? "border-sapphire-700 bg-gradient-to-br from-sapphire-700 to-sapphire-600 shadow-xl" : "border-sapphire-100 bg-white hover:border-sapphire-200")}
                >
                  <div className={cn("w-12 h-12 rounded-full flex items-center justify-center", !isSimpleMode ? "bg-white text-sapphire-700" : "bg-sapphire-50 text-sapphire-400")}>
                    <Activity className="w-6 h-6" />
                  </div>
                  <span className={cn("font-bold", !isSimpleMode ? "text-white" : "text-slate-600")}>NORMAL</span>
                </button>
              </div>

              <p className="text-center text-sm text-sapphire-600/70 mt-8">
                By signing in, you agree to our <b>Care & Privacy Policy</b>
              </p>
            </div>
          </motion.div>
        </div>
      </div >
    );
  }

  return (
    <div className={cn("min-h-screen transition-all duration-500 pb-24", isSimpleMode ? "simple-mode bg-white" : "bg-sapphire-50")}>
      {/* Header */}
      <header className="p-6 flex justify-between items-center max-w-5xl mx-auto w-full sticky top-0 bg-white/50 backdrop-blur-lg z-50">
        <div className="flex items-center gap-4 cursor-pointer" onClick={() => setActiveTab('home')}>
          <motion.div whileHover={{ rotate: 15 }} className="w-12 h-12 bg-gradient-to-br from-sapphire-500 to-emerald-500 rounded-2xl flex items-center justify-center text-white font-bold shadow-lg">EG</motion.div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Hello, {currentUser?.name.split(' ')[0]}</h2>
            <p className="text-sm text-slate-600">How are you feeling today?</p>
          </div>
        </div>
        <div className="flex gap-4 relative">
          <button onClick={() => setShowSettings(true)} className="p-3 bg-white shadow-md rounded-full border border-sapphire-100 hover:bg-sapphire-50 transition-all">
            <Settings className="w-6 h-6 text-sapphire-700" />
          </button>
          <button onClick={handleLogout} className="p-3 bg-white shadow-md rounded-full border border-sapphire-100 hover:bg-red-50 transition-all text-red-500" title="Log Out">
            <LogOut className="w-6 h-6" />
          </button>
          <button onClick={() => setShowNotifications(!showNotifications)} className="p-3 bg-white shadow-md rounded-full border border-sapphire-100 relative group">
            <Bell className="w-6 h-6 text-sapphire-700 group-hover:text-sapphire-500" />
            {/* Show dot if vitals not checked today or upcoming meds */}
            {(medicines.some(m => !m.taken) || vitals.bp.lastChecked !== 'just now') && (
              <span className="absolute top-2 right-2 w-3 h-3 bg-red-500 rounded-full border-2 border-white animate-pulse" />
            )}
          </button>

          <NotificationDropdown
            isOpen={showNotifications}
            onClose={() => setShowNotifications(false)}
            medicines={medicines}
            appointments={[]}
            vitalsCheckedToday={vitals.bp.lastChecked === 'just now' || vitals.bp.lastChecked === 'today'} // Rough check
            isSimpleMode={isSimpleMode}
          />
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-5xl mx-auto px-6 pt-8 space-y-12">
        <AnimatePresence mode="wait">
          {activeTab === 'home' && (
            <motion.div key="home" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="space-y-12">
              {/* Enhanced Medicine Reminder with Multiple Medicines */}
              <div className="space-y-4">
                <h3 className="text-3xl font-black text-gray-800 flex items-center gap-4 premium-text-display">
                  <div className="p-3 bg-emerald-500/10 rounded-2xl">
                    <Pill className="w-8 h-8 text-emerald-500" />
                  </div>
                  Today's Medicines
                </h3>
                {medicines.map((med) => (
                  <motion.div
                    key={med.id}
                    whileHover={{ y: -4 }}
                    className={cn("glass-card p-6 border-l-[8px] group transition-all duration-300",
                      (med.taken || med.last_taken_today) ? "border-l-emerald-600/30 bg-emerald-50/10" : "border-l-emerald-500 shadow-xl shadow-emerald-500/5")}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-4">
                          <h4 className="text-xl font-black text-slate-900">
                            {med.name} ({med.dosage})
                          </h4>
                          {(med.taken || med.last_taken_today) && (
                            <span className="px-3 py-1 bg-emerald-500 text-white rounded-full text-[10px] font-black uppercase tracking-widest animate-in fade-in zoom-in duration-500">
                              Taken Today
                            </span>
                          )}
                        </div>
                        <div className="flex flex-col mt-1">
                          <p className="text-slate-600 font-medium flex items-center gap-2">
                            <Clock className="w-4 h-4" /> {med.time} • {med.afterMeal ? "After Meal" : "Before Meal"}
                          </p>
                          {(med.taken || med.last_taken_today) && (
                            <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-tighter mt-1">
                              🚀 Next Dose scheduled for Tomorrow at {med.time}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        <button
                          onClick={() => toggleMedicine(med.id, !(med.taken || med.last_taken_today))}
                          className={cn(
                            "px-6 py-3 rounded-2xl font-black text-xs uppercase tracking-widest transition-all",
                            (med.taken || med.last_taken_today)
                              ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                              : "bg-emerald-500 text-white shadow-lg shadow-emerald-500/30 hover:scale-105 active:scale-95"
                          )}
                          disabled={med.taken || med.last_taken_today}
                        >
                          {(med.taken || med.last_taken_today) ? "Done for Today" : "Mark as Taken"}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            console.log("Delete button clicked (Home Tab) ID:", med.id);
                            deleteMedicine(med.id, e);
                          }}
                          className="p-3 bg-red-100/50 text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-all active:scale-90 z-20"
                          title="Remove Medicine"
                        >
                          <Trash2 className="w-5 h-5 pointer-events-none" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                ))}

                <button
                  onClick={() => setShowMedicineForm(true)}
                  className="w-full p-4 border-2 border-dashed border-slate-300 rounded-2xl text-slate-500 hover:border-sapphire-400 hover:text-sapphire-600 transition-colors flex items-center justify-center gap-2"
                >
                  <Plus className="w-5 h-5" />
                  Add Medicine Manually
                </button>
              </div>

              {/* Vitals Monitoring Dashboard */}
              <div className="space-y-4">
                <h3 className="text-3xl font-black text-slate-900 flex items-center gap-4 premium-text-display">
                  <div className="p-3 bg-red-500/10 rounded-2xl">
                    <Activity className="w-8 h-8 text-red-500" />
                  </div>
                  Vital Signs Monitor
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <motion.div whileHover={{ y: -4 }} className="glass-card p-6 border-l-[4px] border-l-red-500">
                    <div className="flex items-center justify-between mb-4">
                      <div className="p-3 bg-red-50 rounded-xl">
                        <Heart className="w-6 h-6 text-red-500" />
                      </div>
                      <span className="text-xs text-slate-400">{vitals.bp.lastChecked}</span>
                    </div>
                    <h4 className="text-2xl font-black text-slate-900">{vitals.bp.systolic}/{vitals.bp.diastolic}</h4>
                    <p className="text-sm text-slate-600 font-medium">Blood Pressure</p>
                  </motion.div>

                  <motion.div whileHover={{ y: -4 }} className="glass-card p-6 border-l-[4px] border-l-blue-500">
                    <div className="flex items-center justify-between mb-4">
                      <div className="p-3 bg-blue-50 rounded-xl">
                        <Droplet className="w-6 h-6 text-blue-500" />
                      </div>
                      <span className="text-xs text-slate-400">{vitals.sugar.lastChecked}</span>
                    </div>
                    <h4 className="text-2xl font-black text-slate-900">{vitals.sugar.level} mg/dL</h4>
                    <p className="text-sm text-slate-600 font-medium">Sugar Level</p>
                  </motion.div>

                  <motion.div whileHover={{ y: -4 }} className="glass-card p-6 border-l-[4px] border-l-emerald-500">
                    <div className="flex items-center justify-between mb-4">
                      <div className="p-3 bg-emerald-50 rounded-xl">
                        <Activity className="w-6 h-6 text-emerald-500" />
                      </div>
                      <span className="text-xs text-slate-400">{vitals.heartRate.lastChecked}</span>
                    </div>
                    <h4 className="text-2xl font-black text-slate-900">{vitals.heartRate.bpm} bpm</h4>
                    <p className="text-sm text-slate-600 font-medium">Heart Rate</p>
                  </motion.div>
                </div>
                <div className="flex gap-4">
                  <button className="flex-1 p-4 bg-red-50 text-red-600 rounded-xl font-bold hover:bg-red-100 transition-colors flex items-center justify-center gap-2">
                    <Thermometer className="w-5 h-5" />
                    Check BP Now
                  </button>
                  <button className="flex-1 p-4 bg-blue-50 text-blue-600 rounded-xl font-bold hover:bg-blue-100 transition-colors flex items-center justify-center gap-2">
                    <Droplet className="w-5 h-5" />
                    Check Sugar Now
                  </button>
                </div>
              </div>

              {/* Enhanced Upcoming Appointment */}
              <motion.div whileHover={{ y: -8 }} className="glass-card p-8 border-l-[12px] border-l-sapphire-500 group">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-slate-400 font-bold uppercase tracking-widest text-xs mb-1">Upcoming Visit</p>
                    <h3 className="text-3xl font-black mt-1">Dr. Smith</h3>
                    <p className="text-slate-600 mt-2 font-medium">Tomorrow, 10:30 AM</p>
                  </div>
                  <div className="p-5 bg-sapphire-50 rounded-[2rem] group-hover:bg-sapphire-500 group-hover:text-white transition-colors duration-500">
                    <Calendar className="w-10 h-10" />
                  </div>
                </div>
                <button onClick={() => setActiveTab('docs')} className="mt-10 w-full btn-secondary-premium !py-5">View Appointment</button>
              </motion.div>

              {/* Central Agent Button Redesigned */}
              <div className="flex flex-col items-center justify-center py-16 relative">
                <div className="absolute inset-0 bg-gradient-to-t from-sapphire-50/50 to-transparent -z-10 rounded-[4rem]" />

                <motion.div
                  onClick={() => {
                    if (currentUser && !currentUser.ai_enabled) {
                      alert("AI Assistant is currently disabled in settings.");
                      return;
                    }
                    toggleListening();
                  }}
                  whileTap={{ scale: 0.9 }}
                  className={cn("interactive-agent relative z-10", currentUser && !currentUser.ai_enabled && "grayscale opacity-50 cursor-not-allowed")}
                >
                  <AnimatePresence mode="wait">
                    {isListening ? (
                      <motion.div key="listening" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center">
                        <div className="flex gap-2 mb-3">
                          {[1, 2, 3, 4].map(i => (
                            <motion.div key={i} animate={{ height: [15, 35, 15] }} transition={{ repeat: Infinity, duration: 0.6, delay: i * 0.1 }} className="w-1.5 bg-white rounded-full" />
                          ))}
                        </div>
                        <span className="text-sm font-black uppercase tracking-[0.2em]">Listening ({currentUser?.preferred_language || 'EN'})</span>
                      </motion.div>
                    ) : (
                      <motion.div key="mic" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                        <Mic className="w-20 h-20 filter drop-shadow-lg" />
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {isListening && <div className="pulsing-ring !border-[8px] !border-sapphire-500/20" />}
                </motion.div>
                <p className="mt-8 text-slate-400 font-bold text-center max-w-sm">
                  <span className="opacity-40 italic">Try saying</span><br />
                  "Hey Guardian, how is my health report today?"
                </p>

                {/* AI Response Display */}
                <AnimatePresence>
                  {aiResponse && (
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -20 }}
                      className="mt-8 p-6 bg-gradient-to-r from-sapphire-50 to-emerald-50 rounded-2xl border border-sapphire-200 max-w-md"
                    >
                      <div className="flex items-start gap-3">
                        <div className="p-2 bg-sapphire-500 rounded-xl">
                          <Brain className="w-5 h-5 text-white" />
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-bold text-sapphire-700 mb-1">AI Assistant</p>
                          <p className="text-slate-700">{aiResponse}</p>
                        </div>
                        <button
                          onClick={() => speak(aiResponse)}
                          className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
                          disabled={isSpeaking}
                        >
                          <Volume2 className={cn("w-4 h-4 text-slate-500", isSpeaking && "animate-pulse")} />
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Active Reminders Display */}
                <AnimatePresence>
                  {reminderQueue.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -20 }}
                      className="mt-6 max-w-md w-full"
                    >
                      <div className="p-4 bg-amber-50 border-2 border-amber-200 rounded-2xl">
                        <div className="flex items-center gap-2 mb-3">
                          <Bell className="w-5 h-5 text-amber-600 animate-pulse" />
                          <p className="font-bold text-amber-800">Active Reminders</p>
                        </div>
                        <div className="space-y-2">
                          {reminderQueue.map((reminder, index) => (
                            <motion.div
                              key={index}
                              initial={{ opacity: 0, x: -20 }}
                              animate={{ opacity: 1, x: 0 }}
                              className="flex items-start gap-3 p-3 bg-white rounded-xl"
                            >
                              <AlertCircle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-1" />
                              <p className="text-sm text-slate-700 flex-1">{reminder}</p>
                              <button
                                onClick={() => {
                                  setReminderQueue(prev => prev.filter((_, i) => i !== index));
                                  playSound('click');
                                }}
                                className="p-1 hover:bg-amber-100 rounded-lg transition-colors"
                              >
                                <X className="w-3 h-3 text-slate-400" />
                              </button>
                            </motion.div>
                          ))}
                        </div>
                        <button
                          onClick={() => {
                            reminderQueue.forEach(reminder => speak(reminder));
                            playSound('click');
                          }}
                          className="mt-3 w-full p-2 bg-amber-500 text-white rounded-xl font-bold hover:bg-amber-600 transition-colors"
                        >
                          <Volume2 className="w-4 h-4 inline mr-2" />
                          Speak All Reminders
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Health Report Preview */}
              <HealthReport userId={currentUser.id} currentVitals={vitals} />
            </motion.div>
          )}

          {
            activeTab === 'meds' && (
              <motion.div key="meds" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }}>
                <div className="mb-8">
                  <h2 className="text-4xl font-black text-slate-900">Your Medicines</h2>
                  <p className="text-slate-600">Active medications and prescriptions manager.</p>
                </div>

                <div className="space-y-6 mb-12">
                  <div className="grid grid-cols-1 gap-4">
                    {medicines.map((med) => (
                      <div key={med.id} className="glass-card p-6 flex items-center justify-between border-l-4 border-l-sapphire-500">
                        <div>
                          <h4 className="text-xl font-bold text-gray-800">{med.name}</h4>
                          <p className="text-gray-500">{med.dosage} • {med.time} • {med.afterMeal ? 'After Meal' : 'Before Meal'}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => toggleMedicine(med.id, !(med.taken || med.last_taken_today))}
                            className={cn(
                              "px-4 py-2 rounded-xl font-bold text-sm transition-all",
                              (med.taken || med.last_taken_today)
                                ? "bg-emerald-100 text-emerald-600"
                                : "bg-sapphire-50 text-sapphire-600 hover:bg-sapphire-100"
                            )}
                          >
                            {(med.taken || med.last_taken_today) ? "Taken Today" : "Mark Taken"}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              console.log("Delete button clicked (Meds Tab) ID:", med.id);
                              deleteMedicine(med.id, e);
                            }}
                            className="p-3 bg-red-50 text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-all z-20"
                            title="Delete Medicine"
                          >
                            <Trash2 className="w-5 h-5 pointer-events-none" />
                          </button>
                        </div>
                      </div>
                    ))}

                    {medicines.length === 0 && (
                      <div className="text-center py-12 bg-gray-50 rounded-[2rem] border-2 border-dashed border-gray-200">
                        <Pill className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                        <p className="text-gray-500 font-medium">No medicines added yet.</p>
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => setShowMedicineForm(true)}
                    className="w-full p-6 border-2 border-dashed border-sapphire-200 rounded-[2rem] text-sapphire-500 hover:bg-sapphire-50 transition-all flex items-center justify-center gap-3"
                  >
                    <Plus className="w-6 h-6" />
                    <span className="font-bold text-lg">Add New Medicine</span>
                  </button>
                </div>

                <div className="mb-8 mt-16">
                  <h3 className="text-2xl font-black text-slate-900">Upload Prescription</h3>
                  <p className="text-slate-600">Upload a photo to let our AI manage your schedule.</p>
                </div>
                <PrescriptionUploader userId={currentUser.id} />
              </motion.div>
            )
          }

          {
            activeTab === 'docs' && (
              <motion.div key="docs" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }}>
                <div className="mb-8">
                  <h2 className="text-4xl font-black text-slate-900">Appointments</h2>
                  <p className="text-slate-600">Book your next visit using just your voice.</p>
                </div>
                <VoiceBooking userId={currentUser.id} />
              </motion.div>
            )
          }

          {
            activeTab === 'admin' && currentUser?.role === 'admin' && (
              <motion.div key="admin" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }}>
                <div className="mb-8">
                  <h2 className="text-4xl font-black text-slate-900">Admin Panel</h2>
                  <p className="text-slate-600">Manage users, bans, and language preferences.</p>
                </div>

                <div className="glass-card p-6">
                  <div className="flex items-center justify-between gap-4 mb-6">
                    <div className="font-bold text-slate-700">Users</div>
                    <button onClick={() => refreshAdminUsers()} className="px-4 py-2 bg-sapphire-500 text-white rounded-xl font-bold hover:bg-sapphire-600">
                      Refresh
                    </button>
                  </div>

                  {adminUsersError && (
                    <div className="p-4 bg-red-50 border border-red-100 text-red-600 rounded-xl text-sm font-medium flex items-center gap-2 mb-4">
                      <AlertCircle className="w-4 h-4" />
                      {adminUsersError}
                    </div>
                  )}

                  {adminUsersLoading ? (
                    <div className="text-gray-500">Loading users...</div>
                  ) : (
                    <div className="space-y-3">
                      {adminUsers.map((u) => (
                        <div key={u.id} className="p-4 bg-white rounded-2xl border border-gray-100 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                          <div className="min-w-0">
                            <div className="font-black text-gray-800 flex items-center gap-2">
                              {u.name}
                              <span className="text-xs font-bold text-gray-400">#{u.id}</span>
                              {u.role === 'admin' && (
                                <span className="px-2 py-0.5 bg-blue-100 text-blue-600 text-[10px] font-black rounded-full border border-blue-200 uppercase tracking-tighter">Admin</span>
                              )}
                              {u.banned_until && new Date(u.banned_until) > new Date() && (
                                <span className="px-2 py-0.5 bg-red-100 text-red-600 text-[10px] font-black rounded-full border border-red-200 animate-pulse uppercase tracking-tighter">Banned</span>
                              )}
                            </div>
                            <div className="text-sm text-gray-500 truncate">{u.email} • {u.role}</div>
                            {u.banned_until && new Date(u.banned_until) > new Date() && (
                              <div className="text-[10px] font-bold text-red-500 mt-0.5 italic flex items-center gap-1">
                                <Shield size={12} /> Banned until: {new Date(u.banned_until).toLocaleString()}
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              onClick={() => adminLoadVitals(u)}
                              className="px-3 py-2 bg-gray-900 text-white rounded-xl font-bold hover:bg-gray-800"
                            >
                              Vitals
                            </button>

                            <select
                              value={(u.preferred_language || 'en')}
                              onChange={(e) => adminSetUserLanguage(u.id, e.target.value as SupportedLang)}
                              className="p-2 border-2 border-gray-200 rounded-xl text-sm font-bold text-gray-700"
                            >
                              <option value="en">English</option>
                              <option value="hi">Hindi</option>
                              <option value="ta">Tamil</option>
                              <option value="te">Telugu</option>
                              <option value="kn">Kannada</option>
                              <option value="ml">Malayalam</option>
                              <option value="bn">Bengali</option>
                              <option value="gu">Gujarati</option>
                              <option value="pa">Punjabi</option>
                              <option value="or">Odia</option>
                            </select>

                            {u.role !== 'admin' && (
                              <button onClick={() => adminBanUser(u.id)} className="px-3 py-2 bg-amber-500 text-white rounded-xl font-bold hover:bg-amber-600">
                                Ban
                              </button>
                            )}

                            {u.role !== 'admin' && (
                              <button onClick={() => adminUnbanUser(u.id)} className="px-3 py-2 bg-emerald-500 text-white rounded-xl font-bold hover:bg-emerald-600">
                                Unban
                              </button>
                            )}

                            {u.role !== 'admin' && (
                              <button onClick={() => adminDeleteUser(u.id)} className="px-3 py-2 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700">
                                Delete
                              </button>
                            )}
                          </div>
                        </div>
                      ))}

                      {adminUsers.length === 0 && (
                        <div className="text-gray-500">No users found.</div>
                      )}
                    </div>
                  )}
                </div>

                <div className="glass-card p-6 mt-6">
                  <div className="flex items-center justify-between gap-4 mb-4">
                    <div className="font-bold text-gray-700">
                      {adminSelectedUser ? `Vitals History: ${adminSelectedUser.name} (#${adminSelectedUser.id})` : 'Vitals History'}
                    </div>
                    {adminSelectedUser && (
                      <button
                        onClick={() => adminLoadVitals(adminSelectedUser)}
                        className="px-4 py-2 bg-sapphire-500 text-white rounded-xl font-bold hover:bg-sapphire-600"
                      >
                        Refresh
                      </button>
                    )}
                  </div>

                  {adminVitalsError && (
                    <div className="p-4 bg-red-50 border border-red-100 text-red-600 rounded-xl text-sm font-medium flex items-center gap-2 mb-4">
                      <AlertCircle className="w-4 h-4" />
                      {adminVitalsError}
                    </div>
                  )}

                  {!adminSelectedUser ? (
                    <div className="text-gray-500">Select a user and click Vitals to view their history.</div>
                  ) : adminVitalsLoading ? (
                    <div className="text-gray-500">Loading vitals...</div>
                  ) : (
                    <div className="space-y-3">
                      {adminVitalsHistory.map((v, idx) => (
                        <div key={idx} className="p-4 bg-white rounded-2xl border border-gray-100">
                          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                            <div className="font-bold text-gray-800">{v.recorded_at}</div>
                            <div className="text-sm text-gray-500">BP: {v.bp_systolic}/{v.bp_diastolic} • Sugar: {v.sugar_level} • HR: {v.heart_rate}</div>
                          </div>
                          {v.notes && (
                            <div className="text-sm text-gray-500 mt-2">{v.notes}</div>
                          )}
                        </div>
                      ))}

                      {adminVitalsHistory.length === 0 && (
                        <div className="text-gray-500">No vitals records found for this user.</div>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            )
          }

          {
            activeTab === 'predict' && (
              <motion.div key="predict" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }}>
                <DiseasePrediction />
              </motion.div>
            )
          }

          {
            activeTab === 'face' && (
              <motion.div key="face" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }}>
                <div className="mb-8">
                  <h2 className="text-4xl font-black text-gray-800">Vision Analysis</h2>
                  <p className="text-gray-500">A quick scan can tell a lot about your day.</p>
                </div>
                <FacialAnalysis />
              </motion.div>
            )
          }
        </AnimatePresence>

        {/* SOS Button Enhanced */}
        < motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => {
            if (currentUser?.emergency_contact_phone) {
              window.location.href = `tel:${currentUser.emergency_contact_phone}`;
              speak(`Calling ${currentUser.emergency_contact_name || 'Emergency Contact'}`, undefined, { type: 'reminder' });
            } else {
              alert("No emergency contact set in settings!");
              setShowSettings(true);
            }
          }}
          className="w-full p-10 bg-gradient-to-r from-red-600 to-rose-700 text-white rounded-[3rem] shadow-[0_20px_60px_-15px_rgba(220,38,38,0.5)] flex items-center justify-between group overflow-hidden relative"
        >
          <div className="relative z-10 text-left">
            <h3 className="text-4xl font-black uppercase tracking-tighter">Emergency SOS</h3>
            <p className="text-red-100/70 font-bold mt-1">
              {currentUser?.emergency_contact_name
                ? `Call ${currentUser.emergency_contact_name}`
                : "Instant family notification & call"}
            </p>
            {currentUser?.emergency_contact_phone && (
              <p className="text-red-200 text-sm mt-1">{currentUser.emergency_contact_phone}</p>
            )}
          </div>
          <PhoneCall className="w-20 h-20 relative z-10 group-hover:rotate-12 transition-transform duration-500 ease-out" />

          {/* Animated Background Pulse for SOS */}
          <div className="absolute inset-0 bg-red-400 opacity-0 group-hover:opacity-20 animate-pulse transition-opacity" />
        </motion.button>
      </main>

      {/* Bottom Nav Premium */}
      <nav className="fixed bottom-8 left-1/2 -translate-x-1/2 w-[92%] max-w-2xl glass-card !rounded-[3rem] p-3 flex justify-around items-center z-50 border-t border-white/40 shadow-2xl">
        {
          [
            { icon: Pill, label: 'Care', id: 'meds' },
            { icon: Calendar, label: 'Visits', id: 'docs' },
            { icon: Camera, label: 'Scan', id: 'face' },
            { icon: Brain, label: 'Predict', id: 'predict' },
            ...(currentUser?.role === 'admin' ? [{ icon: ShieldCheck, label: 'Admin', id: 'admin' }] : []),
            { icon: Activity, label: 'Life', id: 'home' },
          ].map((item, i) => (
            <button
              key={i}
              onClick={() => { setActiveTab(item.id as any); playSound('click'); }}
              className={cn(
                "flex flex-col items-center p-4 transition-all duration-500 rounded-[2rem] relative group",
                activeTab === item.id ? "text-sapphire-600 bg-sapphire-50/80" : "text-gray-400 hover:text-sapphire-500 hover:bg-white/40"
              )}
            >
              {activeTab === item.id && (
                <motion.div
                  layoutId="nav-active"
                  className="absolute inset-0 bg-sapphire-100/50 rounded-[2rem] -z-10"
                  transition={{ type: "spring", bounce: 0.3, duration: 0.6 }}
                />
              )}
              <item.icon className={cn("w-7 h-7 mb-1 transition-transform group-hover:scale-110", activeTab === item.id ? "fill-sapphire-600/20" : "")} />
              <span className="text-[10px] uppercase font-black tracking-widest">{item.label}</span>
            </button>
          ))}
      </nav>

      {/* Medicine Form Modal */}
      <AnimatePresence>
        {
          showMedicineForm && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-6"
              onClick={() => setShowMedicineForm(false)}
            >
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="bg-white rounded-3xl p-8 max-w-md w-full"
                onClick={(e) => e.stopPropagation()}
              >
                <h3 className="text-2xl font-black text-gray-800 mb-6">Add Medicine</h3>
                <form onSubmit={(e) => {
                  e.preventDefault();
                  const formData = new FormData(e.currentTarget);
                  addManualMedicine({
                    name: formData.get('name'),
                    dosage: formData.get('dosage'),
                    time: formData.get('time'),
                    afterMeal: formData.get('afterMeal') === 'true',
                    endDate: (() => {
                      const duration = parseInt(formData.get('duration') as string);
                      if (!duration) return null;
                      const date = new Date();
                      date.setDate(date.getDate() + (duration * 7));
                      return date.toISOString().split('T')[0];
                    })()
                  });
                }}>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">Medicine Name</label>
                      <input name="name" required className="w-full p-3 border-2 border-gray-200 rounded-xl focus:border-sapphire-500 focus:outline-none" placeholder="e.g., Aspirin" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">Dosage</label>
                      <input name="dosage" required className="w-full p-3 border-2 border-gray-200 rounded-xl focus:border-sapphire-500 focus:outline-none" placeholder="e.g., 100mg" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">Time</label>
                      <input name="time" type="time" required className="w-full p-3 border-2 border-gray-200 rounded-xl focus:border-sapphire-500 focus:outline-none" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">When to Take</label>
                      <select name="afterMeal" className="w-full p-3 border-2 border-gray-200 rounded-xl focus:border-sapphire-500 focus:outline-none">
                        <option value="true">After Meal</option>
                        <option value="false">Before Meal</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">Repeat Function</label>
                      <select name="duration" className="w-full p-3 border-2 border-gray-200 rounded-xl focus:border-sapphire-500 focus:outline-none">
                        <option value="0">Once (No Repeat)</option>
                        <option value="1">1 Week</option>
                        <option value="2">2 Weeks</option>
                        <option value="4">1 Month</option>
                        <option value="12">3 Months</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex gap-4 mt-6">
                    <button type="button" onClick={() => setShowMedicineForm(false)} className="flex-1 p-3 border-2 border-gray-200 text-gray-600 rounded-xl font-bold hover:bg-gray-50">
                      Cancel
                    </button>
                    <button type="submit" className="flex-1 p-3 bg-sapphire-500 text-white rounded-xl font-bold hover:bg-sapphire-600">
                      Add Medicine
                    </button>
                  </div>
                </form>
              </motion.div>
            </motion.div>
          )
        }
      </AnimatePresence >
      {/* Settings Modal */}
      {
        currentUser && (
          <SettingsModal
            isOpen={showSettings}
            onClose={() => setShowSettings(false)}
            userSettings={{
              name: currentUser.name,
              phone: currentUser.phone,
              emergency_contact_name: currentUser.emergency_contact_name || '',
              emergency_contact_phone: currentUser.emergency_contact_phone || '',
              preferred_language: currentUser.preferred_language || 'en',
              voice_enabled: currentUser.voice_enabled !== false,
              ai_enabled: currentUser.ai_enabled !== false,
              voice_reminders_enabled: currentUser.voice_reminders_enabled !== false,
              ai_language: currentUser.ai_language || currentUser.preferred_language || 'en'
            }}
            onSave={handleUpdateSettings}
            isSimpleMode={isSimpleMode}
          />
        )
      }

      {/* Debug Overlay - REMOVE BEFORE PRODUCTION */}
      <div className="fixed bottom-1 left-1 bg-black/80 text-white text-[10px] p-2 rounded z-50 font-mono pointer-events-none opacity-50 hover:opacity-100">
        <div>Lang: {currentUser?.preferred_language || 'en'}</div>
        <div>Detected: {aiResponse ? detectLangFromText(aiResponse) : 'None'}</div>
        <div>State: {isSpeaking ? 'Speaking' : isListening ? 'Listening' : 'Idle'}</div>
        <div>VoiceEnabled: {String(currentUser?.voice_enabled !== false)}</div>
      </div>
      <ConfirmationModal
        isOpen={!!confirmModal}
        onClose={() => setConfirmModal(null)}
        onConfirm={confirmModal?.onConfirm || (() => { })}
        title={confirmModal?.title || ''}
        message={confirmModal?.message || ''}
      />
    </div>
  );
};

export default App;
