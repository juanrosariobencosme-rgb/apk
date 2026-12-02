import { LatLngPoint } from '../types';

const routeDistanceCache = new Map<string, number>();

export async function getDrivingDistanceKm(
  origin: LatLngPoint,
  destination: LatLngPoint,
  signal?: AbortSignal
): Promise<number> {
  const coordinates = [origin.lat, origin.lng, destination.lat, destination.lng];
  if (!coordinates.every(Number.isFinite)) {
    throw new Error('No hay coordenadas válidas para calcular el flete.');
  }

  const key = coordinates.map((value) => value.toFixed(5)).join(',');
  const cachedDistance = routeDistanceCache.get(key);
  if (cachedDistance !== undefined) return cachedDistance;

  const routeCoordinates = `${origin.lng},${origin.lat};${destination.lng},${destination.lat}`;
  const response = await fetch(
    `https://router.project-osrm.org/route/v1/driving/${routeCoordinates}?overview=false`,
    { signal }
  );
  if (!response.ok) {
    throw new Error('No se pudo calcular la distancia por carretera. Intenta de nuevo o selecciona retiro.');
  }

  const result = (await response.json()) as {
    routes?: Array<{ distance?: number }>;
  };
  const distanceMeters = result.routes?.[0]?.distance;
  if (typeof distanceMeters !== 'number' || !Number.isFinite(distanceMeters) || distanceMeters <= 0) {
    throw new Error('No se encontró una ruta por carretera para calcular el flete.');
  }

  const distanceKm = distanceMeters / 1000;
  routeDistanceCache.set(key, distanceKm);
  return distanceKm;
}
