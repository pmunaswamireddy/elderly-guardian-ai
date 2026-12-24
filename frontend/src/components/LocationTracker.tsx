import React, { useEffect } from 'react';
import { apiFetch } from '../lib/api';
import type { User } from '../types';

interface LocationTrackerProps {
  currentUser: User | null;
}

const LocationTracker: React.FC<LocationTrackerProps> = ({ currentUser }) => {
  const isOptedIn = currentUser?.location_sharing_enabled === true;
  const userId = currentUser?.id ?? currentUser?.user_id;

  useEffect(() => {
    if (!isOptedIn || !userId || typeof navigator === 'undefined' || !navigator.geolocation) {
      return;
    }

    const sendLocation = async (latitude: number, longitude: number) => {
      try {
        await apiFetch('/api/location', {
          method: 'POST',
          json: { user_id: userId, latitude, longitude },
        });
      } catch (e) {
        console.warn('Location update failed:', e);
      }
    };

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        void sendLocation(position.coords.latitude, position.coords.longitude);
      },
      (error) => {
        console.warn('Geolocation error:', error.message);
      },
      {
        enableHighAccuracy: true,
        timeout: 30000,
        maximumAge: 60_000,
      },
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [isOptedIn, userId]);

  return null;
};

export default LocationTracker;
