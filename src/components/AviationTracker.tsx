import React, { useState, useEffect } from 'react';
import {
  Compass, Plane, RefreshCw, AlertTriangle, ExternalLink, ShieldCheck,
  Search, Clock, MapPin, Gauge, Radio, Info
} from 'lucide-react';
import { apiFetch } from '../utils/api';

interface AircraftData {
  hex: string;
  flight: string;
  type?: string;
  alt_baro?: number | string;
  ground_speed?: number | string;
  track?: number | string;
  lat?: number;
  lon?: number;
  squawk?: string;
  seen?: number;
}

export const AviationTracker: React.FC = () => {
  const [callsign, setCallsign] = useState('UAL1');
  const [aircraftList, setAircraftList] = useState<AircraftData[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [providerNotice, setProviderNotice] = useState<string | null>(null);
  const [isSampleData, setIsSampleData] = useState(false);
  const [attribution, setAttribution] = useState('Airplanes.live ADS-B Open Data (CC BY-SA 4.0)');
  const [lastUpdated, setLastUpdated] = useState<string>('');

  useEffect(() => {
    fetchAviationTelemetry('UAL1');
  }, []);

  const fetchAviationTelemetry = async (targetCallsign: string) => {
    setIsLoading(true);
    try {
      const res = await apiFetch(`/api/aviation/query?callsign=${encodeURIComponent(targetCallsign.trim())}`);
      const data = await res.json();

      if (data.data?.ac) {
        setAircraftList(data.data.ac);
      } else {
        setAircraftList([]);
      }

      setIsSampleData(Boolean(data.isSampleData));
      setProviderNotice(data.providerNotice || null);
      if (data.attribution) setAttribution(data.attribution);
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err: any) {
      setProviderNotice(`Network error: ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (callsign.trim()) {
      fetchAviationTelemetry(callsign.trim());
    }
  };

  return (
    <div className="h-full overflow-y-auto space-y-6 max-w-6xl mx-auto w-full pb-12 select-text">
      {/* Header Banner */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-sky-950/40 via-blue-950/30 to-slate-900 border border-sky-500/20 shadow-xl relative overflow-hidden">
        <div className="relative z-10 max-w-3xl space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/20 border border-sky-500/30 text-sky-300 text-xs font-semibold">
            <Plane className="w-3.5 h-3.5" />
            <span>Open Aviation Telemetry & ADS-B Tracking</span>
          </div>
          <h2 className="text-2xl font-black text-white tracking-tight">
            Aviation Telemetry Module
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed font-normal">
            Real-time public ADS-B flight telemetry powered by Airplanes.live. Search by flight callsign to monitor altitude, ground speed, squawk codes, and position coordinates. Read-only public telemetry with honest provider status.
          </p>
        </div>
      </div>

      {/* Provider Status & Attribution Notice */}
      <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-sky-400" />
            <span className="font-bold text-white">Data Source & Provenance:</span>
            <span className="text-slate-300">{attribution}</span>
          </div>
          <div className="flex items-center gap-3">
            {lastUpdated && (
              <span className="text-slate-400 font-mono text-[11px]">
                Updated: {lastUpdated}
              </span>
            )}
            <a
              href="https://airplanes.live/api-docs/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-sky-400 hover:underline flex items-center gap-1 font-medium"
            >
              <span>Official API Docs</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {isSampleData && (
          <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/30 text-amber-300 space-y-1">
            <div className="flex items-center gap-1.5 font-bold">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              <span>Provider Notice: Cloud IP Whitelist Required</span>
            </div>
            <p className="text-[11px] text-amber-200/90 leading-relaxed">
              Airplanes.live API detects cloud hosting IP addresses and requires project whitelisting (<code className="bg-slate-950 px-1 py-0.5 rounded text-amber-300 font-mono">contact@airplanes.live</code>). To protect app stability and adhere to Phase 8/13 rules, FOX AI displays sample telemetry rather than fabricating live feeds.
            </p>
          </div>
        )}
      </div>

      {/* Flight Search Form */}
      <form onSubmit={handleSearch} className="flex gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
          <input
            type="text"
            placeholder="Search Flight Callsign (e.g. UAL1, DAL420, SWA221)..."
            value={callsign}
            onChange={(e) => setCallsign(e.target.value.toUpperCase())}
            className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white focus:outline-none focus:border-sky-500 font-mono uppercase"
          />
        </div>
        <button
          type="submit"
          disabled={isLoading}
          className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold text-xs shadow-lg shadow-sky-600/30 transition-all cursor-pointer flex items-center gap-2"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Track Aircraft</span>
        </button>
      </form>

      {/* Aircraft Telemetry Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {aircraftList.length === 0 ? (
          <div className="col-span-2 p-8 text-center text-slate-500 bg-slate-900/50 rounded-2xl border border-slate-800 text-xs">
            No aircraft records found for callsign &quot;{callsign}&quot;.
          </div>
        ) : (
          aircraftList.map((ac, idx) => (
            <div
              key={`${ac.hex}-${idx}`}
              className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3 shadow-lg"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-sky-500/20 text-sky-400 flex items-center justify-center font-black text-sm">
                    ✈
                  </div>
                  <div>
                    <h3 className="font-mono font-bold text-white text-base">
                      {ac.flight || 'UNKNOWN'}
                    </h3>
                    <div className="text-[10px] text-slate-400 font-mono">
                      ICAO Hex: <span className="text-sky-300">{ac.hex}</span> {ac.type ? `• Type: ${ac.type}` : ''}
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[10px] font-mono font-bold">
                    Squawk: {ac.squawk || 'N/A'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-0.5">
                  <div className="text-[10px] text-slate-400 flex items-center gap-1">
                    <Gauge className="w-3 h-3 text-sky-400" />
                    <span>Altitude</span>
                  </div>
                  <div className="font-mono font-bold text-white">
                    {ac.alt_baro ? `${Number(ac.alt_baro).toLocaleString()} ft` : 'N/A'}
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-0.5">
                  <div className="text-[10px] text-slate-400 flex items-center gap-1">
                    <Compass className="w-3 h-3 text-emerald-400" />
                    <span>Ground Speed</span>
                  </div>
                  <div className="font-mono font-bold text-white">
                    {ac.ground_speed ? `${ac.ground_speed} kts` : 'N/A'}
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-0.5">
                  <div className="text-[10px] text-slate-400 flex items-center gap-1">
                    <Radio className="w-3 h-3 text-purple-400" />
                    <span>Track</span>
                  </div>
                  <div className="font-mono font-bold text-white">
                    {ac.track ? `${ac.track}°` : 'N/A'}
                  </div>
                </div>
              </div>

              {ac.lat && ac.lon && (
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800/80 flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <MapPin className="w-3 h-3 text-rose-400" />
                    <span>Coordinates</span>
                  </span>
                  <span className="text-slate-300">
                    {ac.lat.toFixed(4)}°, {ac.lon.toFixed(4)}°
                  </span>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
