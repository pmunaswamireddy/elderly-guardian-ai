import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Upload, FileText, CheckCircle, Plus } from 'lucide-react';

interface Medication {
    name: string;
    dosage: string;
    time: string;
}

interface PrescriptionUploaderProps {
    userId: number;
}

const PrescriptionUploader: React.FC<PrescriptionUploaderProps> = ({ userId }) => {
    const [isUploading, setIsUploading] = useState(false);
    const [meds, setMeds] = useState<Medication[]>([]);

    const API_BASE_URL = 'http://localhost:8000';

    const handleUpload = async () => {
        setIsUploading(true);

        // In a real app, this would be a real file upload.
        // For the demo, we simulate the OCR endpoint call.
        try {
            const formData = new FormData();
            // Create a fake blob for the upload
            const blob = new Blob(["fake image data"], { type: "image/png" });
            formData.append("file", blob, "prescription.png");

            const response = await fetch(`${API_BASE_URL}/ocr/prescription`, {
                method: 'POST',
                body: formData
            });
            const data = await response.json();

            if (data.success && data.medications) {
                // Save each medication to the backend database
                for (const med of data.medications) {
                    await fetch(`${API_BASE_URL}/medicines`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            name: med.name,
                            dosage: med.dosage,
                            time: med.timing.includes('daily') ? '09:00' : med.timing, // Simplified timing for demo
                            after_meal: med.timing.toLowerCase().includes('after'),
                            user_id: userId
                        })
                    });
                }

                const newMeds = data.medications.map((med: any) => ({
                    name: med.name,
                    dosage: med.dosage,
                    time: med.timing
                }));
                setMeds(prev => [...prev, ...newMeds]);
            }
            setIsUploading(false);
        } catch (error) {
            console.error("OCR upload error:", error);
            setIsUploading(false);
        }
    };

    return (
        <div className="space-y-6">
            <div
                onClick={handleUpload}
                className="glass-card p-12 border-2 border-dashed border-sapphire-200 flex flex-col items-center justify-center cursor-pointer hover:border-sapphire-400 transition-all group"
            >
                <div className="p-4 bg-sapphire-50 rounded-full group-hover:scale-110 transition-transform">
                    {isUploading ? (
                        <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}>
                            <Upload className="w-10 h-10 text-sapphire-500" />
                        </motion.div>
                    ) : (
                        <Upload className="w-10 h-10 text-sapphire-500" />
                    )}
                </div>
                <h3 className="text-xl font-bold mt-4">Upload Prescription</h3>
                <p className="text-slate-600 text-center mt-2">Our AI will automatically read your medicines</p>
            </div>

            <div className="glass-card overflow-hidden">
                <div className="bg-sapphire-50 p-4 border-b border-sapphire-100 flex justify-between items-center">
                    <h4 className="font-bold flex items-center gap-2">
                        <FileText className="w-5 h-5 text-sapphire-500" />
                        Current Medications
                    </h4>
                    <button className="text-sapphire-500 hover:text-sapphire-600 font-bold flex items-center gap-1">
                        <Plus className="w-4 h-4" /> Add Manual
                    </button>
                </div>
                <div className="divide-y divide-sapphire-100">
                    {meds.map((med, i) => (
                        <motion.div
                            key={i}
                            initial={{ x: -20, opacity: 0 }}
                            animate={{ x: 0, opacity: 1 }}
                            transition={{ delay: i * 0.1 }}
                            className="p-4 flex items-center justify-between"
                        >
                            <div>
                                <p className="font-bold text-slate-900">{med.name}</p>
                                <p className="text-sm text-slate-600">{med.dosage} • {med.time}</p>
                            </div>
                            <CheckCircle className="w-6 h-6 text-emerald-500" />
                        </motion.div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default PrescriptionUploader;
