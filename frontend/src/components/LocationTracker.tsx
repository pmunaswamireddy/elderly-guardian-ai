import React, { useEffect } from 'react';
import { API_BASE_URL } from '../config';

interface LocationTrackerProps {
    currentUser: any;
}

const LocationTracker: React.FC<LocationTrackerProps> = ({ currentUser }) => {
    useEffect(() => {
        if (!currentUser || !navigator.geolocation) return;

        const sendLocation = async (lat: number, lng: number) => {
            try {
                await fetch(`${API_BASE_URL}/api/location`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        user_id: currentUser.id || currentUser.user_id,
                        latitude: lat,
                        longitude: lng
                    })
                });
            } catch (e) {
                console.error("Location update failed", e);
            }
        };

        const watchId = navigator.geolocation.watchPosition(
            (position) => {
                const { latitude, longitude } = position.coords;
                // Basic throttling or significant change check could go here
                // For now, we trust the browser's watchPosition implementation
                // and add a manual throttle if needed in production
                sendLocation(latitude, longitude);
            },
            (error) => {
                console.warn("Geolocation error:", error);
            },
            {
                enableHighAccuracy: true,
                timeout: 30000,
                maximumAge: 1000 * 60 // Cache for 1 minute
            }
        );

        return () => navigator.geolocation.clearWatch(watchId);
    }, [currentUser]);

    return null; // Headless component
};

export default LocationTracker;
