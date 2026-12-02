import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LatLngPoint } from '../types';

interface FreeRouteMapProps {
  origin: LatLngPoint;
  destination: LatLngPoint;
  currentPosition: LatLngPoint;
  originName: string;
  destinationLabel: string;
  progressPercent: number;
}

const icon = (kind: 'origin' | 'truck' | 'destination') =>
  L.divIcon({
    className: 'free-route-marker',
    html:
      kind === 'truck'
        ? '<span class="free-route-truck" aria-hidden="true">🚚</span>'
        : `<span class="free-route-dot free-route-${kind}" aria-hidden="true"></span>`,
    iconSize: kind === 'truck' ? [40, 40] : [24, 24],
    iconAnchor: kind === 'truck' ? [20, 20] : [12, 12],
  });

export const FreeRouteMap: React.FC<FreeRouteMapProps> = ({
  origin,
  destination,
  currentPosition,
  originName,
  destinationLabel,
  progressPercent,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const originMarkerRef = useRef<L.Marker | null>(null);
  const destinationMarkerRef = useRef<L.Marker | null>(null);
  const truckMarkerRef = useRef<L.Marker | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);
  const [routePoints, setRoutePoints] = useState<L.LatLngExpression[]>([
    [origin.lat, origin.lng],
    [destination.lat, destination.lng],
  ]);
  const [routeWarning, setRouteWarning] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const coordinates = `${origin.lng},${origin.lat};${destination.lng},${destination.lat}`;

    fetch(
      `https://router.project-osrm.org/route/v1/driving/${coordinates}?overview=full&geometries=geojson`
    )
      .then((response) => {
        if (!response.ok) throw new Error(`Route service returned ${response.status}`);
        return response.json();
      })
      .then((data: {
        routes?: Array<{ geometry?: { coordinates?: [number, number][] } }>;
      }) => {
        const points = data.routes?.[0]?.geometry?.coordinates;
        if (!points?.length) throw new Error('No route geometry returned');
        if (!cancelled) {
          setRoutePoints(points.map(([lng, lat]) => [lat, lng]));
          setRouteWarning(false);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setRoutePoints([
            [origin.lat, origin.lng],
            [destination.lat, destination.lng],
          ]);
          setRouteWarning(true);
          console.warn('Using a direct route because route lookup failed:', error);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [origin.lat, origin.lng, destination.lat, destination.lng]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      zoomControl: true,
      scrollWheelZoom: false,
    });
    map.setView([origin.lat, origin.lng], 10);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    originMarkerRef.current = L.marker([origin.lat, origin.lng], {
      icon: icon('origin'),
    })
      .addTo(map)
      .bindTooltip(originName);
    destinationMarkerRef.current = L.marker(
      [destination.lat, destination.lng],
      {
      icon: icon('destination'),
      }
    )
      .addTo(map)
      .bindTooltip(destinationLabel);
    truckMarkerRef.current = L.marker(
      [currentPosition.lat, currentPosition.lng],
      { icon: icon('truck'), zIndexOffset: 1000 }
    )
      .addTo(map)
      .bindTooltip(`Camión · ${progressPercent}%`);

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      originMarkerRef.current = null;
      destinationMarkerRef.current = null;
      truckMarkerRef.current = null;
      routeLineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    routeLineRef.current?.remove();
    routeLineRef.current = L.polyline(routePoints, {
      color: '#1b4332',
      weight: 5,
      opacity: 0.78,
    }).addTo(map);
    originMarkerRef.current?.setLatLng([origin.lat, origin.lng]);
    originMarkerRef.current?.setTooltipContent(originName);
    destinationMarkerRef.current?.setLatLng([
      destination.lat,
      destination.lng,
    ]);
    destinationMarkerRef.current?.setTooltipContent(destinationLabel);

    map.fitBounds(
      L.latLngBounds([
        [origin.lat, origin.lng],
        [destination.lat, destination.lng],
      ]),
      { padding: [48, 48], maxZoom: 13 }
    );
    window.setTimeout(() => map.invalidateSize(), 0);
  }, [
    destination.lat,
    destination.lng,
    destinationLabel,
    origin.lat,
    origin.lng,
    originName,
    routePoints,
  ]);

  useEffect(() => {
    truckMarkerRef.current?.setLatLng([
      currentPosition.lat,
      currentPosition.lng,
    ]);
    truckMarkerRef.current?.setTooltipContent(`Camión · ${progressPercent}%`);
  }, [currentPosition.lat, currentPosition.lng, progressPercent]);

  return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label={`Ruta desde ${originName} hasta ${destinationLabel}`}
      />
      {routeWarning && (
        <p className="absolute bottom-2 left-2 z-[500] rounded-lg bg-pure-white/95 px-2.5 py-1.5 text-[10px] text-on-surface-variant shadow">
          Mostrando ruta aproximada: el servicio gratuito de rutas no está disponible.
        </p>
      )}
    </div>
  );
};
