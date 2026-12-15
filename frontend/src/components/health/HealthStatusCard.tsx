import React, { useState, useEffect, useCallback } from 'react';
import { healthService } from '../../services/healthService';
import { HealthCheckData } from '../../types/api';
import { env } from '../../config/env';
import { StatusIndicator } from '../common/StatusIndicator';
import {
  Server,
  Database,
  Activity,
  RefreshCw,
  Clock,
  AlertCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

export const HealthStatusCard: React.FC = () => {
  const [data, setData] = useState<HealthCheckData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const [showDetails, setShowDetails] = useState<boolean>(false);

  const fetchHealth = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await healthService.checkHealth();
      setData(response.data);
      setLastChecked(new Date());
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to reach backend service.';
      setError(msg);
      setData(null);
      setLastChecked(new Date());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHealth();
  }, [fetchHealth]);

  const isDbConnected = data?.database?.isConnected ?? false;

  return (
    <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 sm:p-6 shadow-xs">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8E4]">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-[#EAF5EF] border border-[#D0E7DA] text-[#1B6E4A]">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#141C17]">
              System Service Status
            </h2>
            <p className="text-xs text-[#556159]">
              Real-time connectivity verification between client and server.
            </p>
          </div>
        </div>

        <button
          onClick={fetchHealth}
          disabled={loading}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl bg-[#EFF3F1] hover:bg-[#E2E8E4] text-[#141C17] border border-[#E2E8E4] transition-colors disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Checking...' : 'Check Status'}
        </button>
      </div>

      {/* Error Notice */}
      {error && (
        <div className="mt-4 p-3 rounded-xl bg-[#FDF2F2] border border-[#F9D2D2] text-[#C24141] text-xs flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-[#C24141] shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-medium text-[#C24141]">Backend connection unavailable</p>
            <p className="text-[#556159]">{error}</p>
          </div>
        </div>
      )}

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
        {/* API Server */}
        <div className="bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-[#556159]">
            <span className="flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5 text-[#556159]" />
              API Server
            </span>
            <StatusIndicator
              status={loading ? 'loading' : data?.status === 'ok' ? 'online' : 'offline'}
              label={loading ? 'Checking' : data?.status === 'ok' ? 'Online' : 'Offline'}
            />
          </div>
          <div className="mt-2 text-xs font-mono text-[#141C17]">
            {loading ? 'Checking...' : data?.environment ? `env: ${data.environment}` : 'No response'}
          </div>
        </div>

        {/* Database */}
        <div className="bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-[#556159]">
            <span className="flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-[#556159]" />
              Database
            </span>
            <StatusIndicator
              status={loading ? 'loading' : isDbConnected ? 'online' : 'offline'}
              label={loading ? 'Checking' : isDbConnected ? 'Connected' : 'Disconnected'}
            />
          </div>
          <div className="mt-2 text-xs font-mono text-[#141C17]">
            {loading ? 'Checking...' : data?.database?.status ? `status: ${data.database.status}` : 'Unknown'}
          </div>
        </div>

        {/* Timestamp */}
        <div className="bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-[#556159]">
            <span className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#556159]" />
              Last Checked
            </span>
          </div>
          <div className="mt-2 text-xs text-[#556159]">
            {lastChecked ? lastChecked.toLocaleTimeString() : 'Not yet checked'}
          </div>
        </div>
      </div>

      {/* Expandable Details Toggle */}
      <div className="mt-4 pt-3 border-t border-[#E2E8E4]">
        <button
          onClick={() => setShowDetails(!showDetails)}
          className="flex items-center gap-1.5 text-xs text-[#556159] hover:text-[#141C17] transition-colors cursor-pointer"
        >
          {showDetails ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              Hide configuration details
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              Show configuration details
            </>
          )}
        </button>

        {showDetails && (
          <div className="mt-3 p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8E4] text-xs font-mono space-y-1.5 text-[#556159]">
            <div className="flex justify-between">
              <span className="text-[#87938B]">API Base URL:</span>
              <span className="text-[#141C17] break-all">{env.apiBaseUrl}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#87938B]">App Mode:</span>
              <span className="text-[#141C17]">{env.mode}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#87938B]">Uptime:</span>
              <span className="text-[#141C17]">
                {data?.uptimeSeconds !== undefined ? `${Math.round(data.uptimeSeconds)}s` : 'N/A'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#87938B]">Server Timestamp:</span>
              <span className="text-[#141C17]">
                {data?.timestamp ? new Date(data.timestamp).toLocaleString() : 'N/A'}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
