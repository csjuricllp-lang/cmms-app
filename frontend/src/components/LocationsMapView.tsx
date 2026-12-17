import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import type { Location } from '../types';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';

// Fix for default marker icon in Leaflet + React
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

let DefaultIcon = L.icon({
    iconUrl: markerIcon,
    iconRetinaUrl: markerIcon2x,
    shadowUrl: markerShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
    shadowSize: [41, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

interface LocationsMapViewProps {
    locations: Location[];
    isLoading: boolean;
}

// Interactive Zoom Controls using Leaflet map instance
const MapZoomControls = () => {
    const map = useMap();
    return (
        <div className="absolute top-4 right-4 flex flex-col gap-2 z-[400]">
            <button 
                type="button"
                onClick={() => map.zoomIn()}
                className="w-10 h-10 bg-card rounded-lg shadow-lg border border-slate-100 flex items-center justify-center text-slate-600 hover:text-primary transition-all font-bold text-xl active:scale-95"
                title="Zoom In"
            >
                +
            </button>
            <button 
                type="button"
                onClick={() => map.zoomOut()}
                className="w-10 h-10 bg-card rounded-lg shadow-lg border border-slate-100 flex items-center justify-center text-slate-600 hover:text-primary transition-all font-bold text-xl active:scale-95"
                title="Zoom Out"
            >
                −
            </button>
        </div>
    );
};

// Default location coordinates: Chalakkudy, Kerala, India
const DEFAULT_LAT = 10.3070;
const DEFAULT_LNG = 76.3330;

// Component to handle auto-centering when locations change
const RecenterMap = ({ locations }: { locations: Location[] }) => {
    const map = useMap();
    useEffect(() => {
        map.invalidateSize();
        const points = (locations || [])
            .map((l, i) => {
                const lat = l.latitude !== null && l.latitude !== undefined ? Number(l.latitude) : null;
                const lng = l.longitude !== null && l.longitude !== undefined ? Number(l.longitude) : null;
                if (lat !== null && lng !== null && !isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
                    return [lat, lng] as L.LatLngExpression;
                }
                // Fallback mock point for demo in Chalakkudy, Kerala, India
                return [
                    DEFAULT_LAT + (i * 0.008) - 0.004,
                    DEFAULT_LNG + (i * 0.008) - 0.004
                ] as L.LatLngExpression;
            });
        
        if (points.length > 0) {
            try {
                map.fitBounds(L.latLngBounds(points), { padding: [50, 50], maxZoom: 15 });
            } catch (err) {
                console.warn('Map fitBounds calculation failed:', err);
            }
        }
    }, [locations, map]);
    return null;
};

// Force Leaflet to recalculate container geometry upon mounting or tab switching
const InvalidateMapOnMount = () => {
    const map = useMap();
    useEffect(() => {
        map.invalidateSize();
        const t1 = setTimeout(() => map.invalidateSize(), 100);
        const t2 = setTimeout(() => map.invalidateSize(), 400);
        return () => {
            clearTimeout(t1);
            clearTimeout(t2);
        };
    }, [map]);
    return null;
};

export const LocationsMapView: React.FC<LocationsMapViewProps> = ({ locations, isLoading }) => {
    if (isLoading) {
        return (
            <div className="flex-1 flex items-center justify-center bg-muted/50 min-h-[500px]">
                <div className="animate-pulse flex flex-col items-center gap-4">
                    <div className="w-12 h-12 rounded-full border-4 border-blue-100 border-t-blue-600 animate-spin" />
                    <span className="text-slate-400 font-medium">Initializing Geospatial Data...</span>
                </div>
            </div>
        );
    }

    // Use actual coordinates if present, fallback to generated mock points in Chalakkudy, Kerala
    const locationsWithPoints = (locations || []).map((l, i) => {
        const lat = l.latitude !== null && l.latitude !== undefined ? Number(l.latitude) : NaN;
        const lng = l.longitude !== null && l.longitude !== undefined ? Number(l.longitude) : NaN;
        const hasCoords = !isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
        return {
            ...l,
            lat: hasCoords ? lat : (DEFAULT_LAT + (i * 0.008) - 0.004),
            lng: hasCoords ? lng : (DEFAULT_LNG + (i * 0.008) - 0.004)
        };
    });

    return (
        <div className="flex-1 w-full h-full min-h-[600px] relative bg-slate-200 flex flex-col">
            <MapContainer 
                center={[DEFAULT_LAT, DEFAULT_LNG]} 
                zoom={13} 
                className="w-full flex-1 min-h-[600px] z-0"
                style={{ width: '100%', height: '100%', minHeight: '600px' }}
                zoomControl={false}
            >
                {/* Free, reliable OpenStreetMap tile layer without rate limit or external API key requirements */}
                <TileLayer
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                />
                
                {locationsWithPoints.map((loc) => (
                    <Marker key={loc.id} position={[loc.lat, loc.lng]}>
                        <Popup className="premium-popup">
                            <div className="p-1 min-w-[160px]">
                                <h4 className="font-bold text-foreground text-[14px]">{loc.name}</h4>
                                <p className="text-muted-foreground text-[12px] mt-1">{loc.address || 'No address provided'}</p>
                                <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between gap-4">
                                    <span className="text-[11px] font-bold text-primary uppercase tracking-wider">{loc.type}</span>
                                    <span className="text-[11px] text-slate-400">{loc._count?.assets || 0} Assets</span>
                                </div>
                                <div className="mt-2 pt-2 border-t border-slate-100 flex justify-end">
                                    <Link 
                                        to={`/locations/${loc.id}`}
                                        className="text-[12px] text-primary hover:underline font-semibold flex items-center gap-1"
                                    >
                                        View Details &rarr;
                                    </Link>
                                </div>
                            </div>
                        </Popup>
                    </Marker>
                ))}

                <RecenterMap locations={locations} />
                <InvalidateMapOnMount />
                <MapZoomControls />
            </MapContainer>

            <div className="absolute bottom-6 left-6 z-[400]">
                <div className="bg-white/90 backdrop-blur-md px-4 py-3 rounded-xl shadow-xl border border-white flex items-center gap-3">
                    <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                    <span className="text-[13px] font-bold text-slate-800">Tracking {locations?.length || 0} Facilities Globally</span>
                </div>
            </div>
        </div>
    );
};
