// src/app/utils/astro.ts
import SunCalc from 'suncalc';

export type Coords = { lat: number; lon: number };

export function getSunData(date: Date, { lat, lon }: Coords) {
  const times = SunCalc.getTimes(date, lat, lon); // sunrise, sunset, etc.
  const pos   = SunCalc.getPosition(date, lat, lon); // altitude(rad), azimuth(rad)

  return {
    times,
    altitudeDeg: (pos.altitude * 180) / Math.PI, // -90..+90
    azimuthDeg:  ((pos.azimuth  * 180) / Math.PI + 180) % 360 // 0=N,90=E
  };
}

export function getMoonData(date: Date, { lat, lon }: Coords) {
  const ill = SunCalc.getMoonIllumination(date); // fraction 0..1, phase 0..1
  const mt  = SunCalc.getMoonTimes(date, lat, lon); // rise/set Date | undefined
  return {
    fraction: ill.fraction,    // illuminated fraction (0 new, 1 full)
    phase: ill.phase,          // 0 new, ~0.5 full, 1 new
    angle: ill.angle,          // sun-illuminated limb angle (rad)
    times: mt
  };
}
