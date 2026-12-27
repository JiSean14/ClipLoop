import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';
export function Still({ clip: { id } }: any) {
  const n = [...String(id)].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7);
  const h = (n * 47) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="640"><rect width="360" height="640" fill="hsl(${h},45%,70%)"/><circle cx="180" cy="300" r="70" fill="hsl(${h},60%,90%)"/><path d="M0 380 180 330 360 390V640H0z" fill="hsl(${h},40%,40%)"/></svg>`;
  return <Image source={`data:image/svg+xml,${encodeURIComponent(svg)}`} contentFit="cover" style={StyleSheet.absoluteFill as any} />;
}

import { useEffect } from 'react';
export function SharedStill({ clip, onShown }: any) {
  const { id } = clip;
  useEffect(() => { const t = setTimeout(() => onShown?.(id, true), 30); return () => { clearTimeout(t); onShown?.(id, false); }; }, [id, onShown]);
  return <Still clip={clip} />;
}
