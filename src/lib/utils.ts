import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export type DistanceUnit = 'km' | 'mi';
export type WeightUnit = 'kg' | 'lbs';

/** Convert a raw meters value to the user's preferred distance unit. */
export function metersToUnit(meters: number, unit: DistanceUnit): number {
  return unit === 'mi' ? meters / 1609.344 : meters / 1000;
}

/** Convert a value in the user's preferred unit back to meters for storage. */
export function unitToMeters(value: number, unit: DistanceUnit): number {
  return unit === 'mi' ? value * 1609.344 : value * 1000;
}

/** Format a meters value as a human-readable string in the user's preferred unit. */
export function formatDistance(meters: number, unit: DistanceUnit): string {
  return `${metersToUnit(meters, unit).toFixed(2)} ${unit}`;
}

export function uuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // Fallback for non-secure contexts (e.g. HTTP on mobile dev)
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}
