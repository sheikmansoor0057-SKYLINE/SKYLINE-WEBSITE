import type { GeofenceStatus } from './types';

const EARTH_RADIUS_METERS = 6371000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Calculates distance between two GPS coordinates in meters using the Haversine formula.
 */
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c);
}

export function evaluateGeofence(
  punchLat: number,
  punchLon: number,
  siteLat: number,
  siteLon: number,
  radiusMeters: number
): { distanceMeters: number; status: GeofenceStatus } {
  const distanceMeters = calculateDistanceMeters(punchLat, punchLon, siteLat, siteLon);
  return {
    distanceMeters,
    status: distanceMeters <= radiusMeters ? 'inside' : 'outside',
  };
}
