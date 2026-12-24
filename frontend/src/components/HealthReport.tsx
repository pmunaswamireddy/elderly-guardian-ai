import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { TrendingUp, Activity, Star, Calendar, Droplet, Heart } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type {
  HealthAnalysisResult,
  Vitals,
  VitalsHistoryRecord,
  VitalsHistoryResponse,
} from '../types';

interface HealthReportProps {
  userId: number;
  currentVitals?: Vitals;
}

const HealthReport: React.FC<HealthReportProps> = ({ userId, currentVitals }) => {
  const [history, setHistory] = useState<VitalsHistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [analysis, setAnalysis] = useState<string>(
    'Log your vitals to receive personalized wellness guidance.',
  );
  const [recommendations, setRecommendations] = useState<string[]>([]);
  const lastAnalyzedKeyRef = useRef<string>('');

  const systolic = currentVitals?.bp?.systolic ?? 0;
  const diastolic = currentVitals?.bp?.diastolic ?? 0;
  const sugar = currentVitals?.sugar?.level ?? 0;
  const bpm = currentVitals?.heart_rate?.bpm ?? 0;
  const vitalsKey = `${systolic}-${diastolic}-${sugar}-${bpm}`;
  const hasNonZeroVitals = systolic > 0 || diastolic > 0 || sugar > 0 || bpm > 0;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const fetchHistory = async () => {
      try {
        const data = await apiFetch<VitalsHistoryResponse>('/api/vitals/history', {
          params: { user_id: userId, limit: 7 },
        });
        if (active && Array.isArray(data.history)) {
          setHistory([...data.history].reverse());
        }
      } catch (error) {
        console.error('Failed to fetch vitals history:', error);
      } finally {
        if (active) setLoading(false);
      }
    };
    void fetchHistory();
    return () => {
      active = false;
    };
  }, [userId, vitalsKey]);

  useEffect(() => {
    if (!currentVitals || !hasNonZeroVitals) return;
    if (lastAnalyzedKeyRef.current === vitalsKey) return;

    let active = true;
    lastAnalyzedKeyRef.current = vitalsKey;

    const fetchAnalysis = async () => {
      try {
        const data = await apiFetch<HealthAnalysisResult>('/health/analyze', {
          method: 'POST',
          json: currentVitals,
        });
        if (active) {
          setAnalysis(data.analysis || 'Your vitals are being monitored.');
          setRecommendations(Array.isArray(data.recommendations) ? data.recommendations : []);
        }
      } catch (error) {
        console.error('Health analysis failed:', error);
      }
    };
    void fetchAnalysis();
    return () => {
      active = false;
    };
  }, [currentVitals, hasNonZeroVitals, vitalsKey]);

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-br from-sapphire-600 to-emerald-600 p-8 rounded-3xl text-white shadow-2xl relative overflow-hidden">
        <div className="relative z-10">
          <div className="flex items-center gap-2 mb-4">
            <Star className="w-6 h-6 fill-yellow-400 text-yellow-400" />
            <span className="text-sm font-bold uppercase tracking-widest text-emerald-100">
              AI Analysis
            </span>
          </div>
          <h2 className="text-3xl font-black mb-4">Weekly Health Report</h2>
          <p className="text-lg text-emerald-50 leading-relaxed mb-6">&ldquo;{analysis}&rdquo;</p>
          <div className="flex flex-wrap gap-4">
            <div className="bg-white/20 backdrop-blur-md p-3 rounded-xl">
              <p className="text-[10px] uppercase font-bold opacity-60">Current BP</p>
              <p className="text-lg font-bold">
                {systolic || '--'}/{diastolic || '--'}
              </p>
            </div>
            <div className="bg-white/20 backdrop-blur-md p-3 rounded-xl">
              <p className="text-[10px] uppercase font-bold opacity-60">Sugar</p>
              <p className="text-lg font-bold">{sugar || '--'}</p>
            </div>
            <div className="bg-white/20 backdrop-blur-md p-3 rounded-xl">
              <p className="text-[10px] uppercase font-bold opacity-60">Heart Rate</p>
              <p className="text-lg font-bold">{bpm || '--'}</p>
            </div>
          </div>
        </div>
        <TrendingUp className="absolute bottom-[-20px] right-[-20px] w-64 h-64 text-white opacity-10 rotate-12" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass-card p-6">
          <h4 className="font-bold text-slate-900 mb-4 flex items-center gap-2">
            <Activity className="w-5 h-5 text-red-500" />
            BP Trends
          </h4>
          <div className="h-32 flex items-end justify-between gap-1">
            {loading ? (
              <div className="w-full h-full flex items-center justify-center text-slate-400">
                Loading...
              </div>
            ) : history.length > 0 ? (
              history.map((record, i) => {
                const height = Math.min(100, Math.max(20, (record.bp_systolic / 200) * 100));
                return (
                  <div
                    key={i}
                    className="flex flex-col items-center gap-1 flex-1 h-full justify-end group relative"
                  >
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${height}%` }}
                      className="w-full bg-red-400/80 group-hover:bg-red-500 rounded-t-lg transition-all"
                    />
                    <span className="text-[9px] text-slate-500 truncate w-full text-center">
                      {new Date(record.recorded_at).toLocaleDateString(undefined, {
                        weekday: 'narrow',
                      })}
                    </span>
                    <div className="absolute bottom-full mb-1 hidden group-hover:block bg-slate-800 text-white text-[10px] p-1 rounded whitespace-nowrap z-20">
                      {record.bp_systolic}/{record.bp_diastolic}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-400 text-sm">
                No data
              </div>
            )}
          </div>
        </div>

        <div className="glass-card p-6">
          <h4 className="font-bold text-slate-900 mb-4 flex items-center gap-2">
            <Droplet className="w-5 h-5 text-blue-500" />
            Sugar Levels
          </h4>
          <div className="h-32 flex items-end justify-between gap-1">
            {loading ? (
              <div className="w-full h-full flex items-center justify-center text-slate-400">
                Loading...
              </div>
            ) : history.length > 0 ? (
              history.map((record, i) => {
                const height = Math.min(100, Math.max(20, (record.sugar_level / 300) * 100));
                return (
                  <div
                    key={i}
                    className="flex flex-col items-center gap-1 flex-1 h-full justify-end group relative"
                  >
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${height}%` }}
                      className="w-full bg-blue-400/80 group-hover:bg-blue-500 rounded-t-lg transition-all"
                    />
                    <span className="text-[9px] text-slate-500 truncate w-full text-center">
                      {new Date(record.recorded_at).toLocaleDateString(undefined, {
                        weekday: 'narrow',
                      })}
                    </span>
                    <div className="absolute bottom-full mb-1 hidden group-hover:block bg-slate-800 text-white text-[10px] p-1 rounded whitespace-nowrap z-20">
                      {record.sugar_level} mg/dL
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-400 text-sm">
                No data
              </div>
            )}
          </div>
        </div>

        <div className="glass-card p-6">
          <h4 className="font-bold text-slate-900 mb-4 flex items-center gap-2">
            <Heart className="w-5 h-5 text-rose-500" />
            Heart Rate
          </h4>
          <div className="h-32 flex items-end justify-between gap-1">
            {loading ? (
              <div className="w-full h-full flex items-center justify-center text-slate-400">
                Loading...
              </div>
            ) : history.length > 0 ? (
              history.map((record, i) => {
                const height = Math.min(100, Math.max(20, (record.heart_rate / 150) * 100));
                return (
                  <div
                    key={i}
                    className="flex flex-col items-center gap-1 flex-1 h-full justify-end group relative"
                  >
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${height}%` }}
                      className="w-full bg-rose-400/80 group-hover:bg-rose-500 rounded-t-lg transition-all"
                    />
                    <span className="text-[9px] text-slate-500 truncate w-full text-center">
                      {new Date(record.recorded_at).toLocaleDateString(undefined, {
                        weekday: 'narrow',
                      })}
                    </span>
                    <div className="absolute bottom-full mb-1 hidden group-hover:block bg-slate-800 text-white text-[10px] p-1 rounded whitespace-nowrap z-20">
                      {record.heart_rate} bpm
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-400 text-sm">
                No data
              </div>
            )}
          </div>
        </div>
      </div>

      {recommendations.length > 0 && (
        <div className="glass-card p-6">
          <h4 className="font-bold text-slate-900 mb-4 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-emerald-600" />
            Recommended Next Steps
          </h4>
          <ul className="space-y-2">
            {recommendations.map((rec, i) => (
              <li
                key={i}
                className="flex items-start gap-3 text-slate-700 bg-emerald-50/60 p-3 rounded-xl border border-emerald-100"
              >
                <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {i + 1}
                </span>
                <span className="font-medium">{rec}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default HealthReport;
