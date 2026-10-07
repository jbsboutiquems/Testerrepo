import { FAMILIARS } from '../buddy';
import type { RegionProfile } from '../types';

export interface Coordinates {
  latitude: number;
  longitude: number;
}

const EARTH_RADIUS_KM = 6371.0088;

export function distanceKm(from: Coordinates, to: Coordinates): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(to.latitude - from.latitude);
  const longitudeDelta = radians(to.longitude - from.longitude);
  const fromLatitude = radians(from.latitude);
  const toLatitude = radians(to.latitude);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(fromLatitude) * Math.cos(toLatitude) * Math.sin(longitudeDelta / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(Math.min(1, haversine)));
}

export interface RegionMatch {
  region: RegionProfile;
  distanceKm: number;
}

export function findNearestRegion(coordinates: Coordinates): RegionMatch | null {
  const nearest = FAMILIARS.map((region) => ({
    region,
    distanceKm: distanceKm(coordinates, region.coordinates),
  }))
    .filter(({ region, distanceKm: distance }) => distance <= region.radiusKm)
    .sort((left, right) => left.distanceKm - right.distanceKm)[0];

  return nearest ?? null;
}

export function describeDistance(kilometers: number): string {
  const miles = kilometers * 0.621371;
  return miles < 1 ? 'less than a mile away' : `${miles.toFixed(1)} mi from the Familiar zone`;
}
