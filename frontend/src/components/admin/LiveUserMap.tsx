import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { apiFetch } from '../../lib/api';
import type { AdminLocationsResponse } from '../../types';
import L from 'leaflet';
import { RefreshCw } from 'lucide-react';

// Fix for default marker icon in React Leaflet
delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

interface UserLocation {
    user_id: number;
    lat: number;
    lng: number;
    last_seen: string;
    name: string;
    email: string;
}

const LiveUserMap: React.FC = () => {
    const [locations, setLocations] = useState<UserLocation[]>([]);
    const [loading, setLoading] = useState(true);

    const fetchLocations = async () => {
        setLoading(true);
        try {
            const data = await apiFetch<AdminLocationsResponse>('/admin/locations', { params: { minutes: 60 } });
            setLocations(data.locations || []);
        } catch (e) {
            console.error("Failed to fetch locations", e);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchLocations();
        const interval = setInterval(fetchLocations, 30000); // Poll every 30s
        return () => clearInterval(interval);
    }, []);

    return (
        <div className="bg-white/90 backdrop-blur-xl rounded-3xl p-6 shadow-xl border border-white/50 h-[600px] flex flex-col">
            <div className="flex justify-between items-center mb-4">
                <div>
                    <h2 className="text-2xl font-black text-slate-800">Live User Map</h2>
                    <p className="text-slate-500 text-sm">Real-time locations of active users (last 60m)</p>
                </div>
                <button
                    onClick={fetchLocations}
                    className="p-2 bg-blue-100 text-blue-600 rounded-full hover:bg-blue-200 transition-colors"
                >
                    <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
                </button>
            </div>

            <div className="flex-1 rounded-2xl overflow-hidden border border-slate-200 relative z-0">
                <MapContainer
                    center={[20.5937, 78.9629]} // Center of India
                    zoom={5}
                    style={{ height: '100%', width: '100%' }}
                >
                    <TileLayer
                        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />
                    {locations.map(loc => (
                        <Marker key={loc.user_id} position={[loc.lat, loc.lng]}>
                            <Popup>
                                <div className="p-2 min-w-[150px]">
                                    <h3 className="font-bold text-lg">{loc.name}</h3>
                                    <p className="text-xs text-slate-500 mb-1">{loc.email}</p>
                                    <p className="text-xs font-mono bg-slate-100 p-1 rounded">
                                        Last seen: {new Date(loc.last_seen).toLocaleTimeString()}
                                    </p>
                                    <a
                                        href={`https://www.google.com/maps?q=${loc.lat},${loc.lng}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="block mt-2 text-center bg-blue-600 text-white text-xs py-1 rounded hover:bg-blue-700"
                                    >
                                        Open in Google Maps
                                    </a>
                                </div>
                            </Popup>
                        </Marker>
                    ))}
                </MapContainer>

                {locations.length === 0 && !loading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-white/50 pointer-events-none z-[1000]">
                        <p className="text-slate-500 font-bold">No active users found nearby</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default LiveUserMap;
