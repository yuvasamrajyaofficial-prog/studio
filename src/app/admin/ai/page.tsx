'use client';

import React, { useEffect, useState } from 'react';
import {
  Shield,
  Cpu,
  BarChart3,
  AlertCircle,
  RefreshCw,
  Loader2,
  Power,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { getAiMetrics, type AiMetricsData } from '@/lib/cloudflare/admin-metrics';
import { updateSystemConfig } from '@/lib/admin/config-actions';
import { toast } from 'sonner';

export default function AIControlCenter() {
  const [metrics, setMetrics] = useState<AiMetricsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);

  const loadMetrics = async () => {
    setLoading(true);
    try {
      const data = await getAiMetrics();
      setMetrics(data);
    } catch (error) {
      console.error('Failed to load AI metrics:', error);
      toast.error('Failed to load live AI telemetry');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMetrics();
  }, []);

  const handleToggleConfig = async (field: 'aiEnabled' | 'maintenanceMode', value: boolean) => {
    setToggling(true);
    try {
      await updateSystemConfig({ [field]: value });
      setMetrics((prev) =>
        prev ? { ...prev, systemConfig: { ...prev.systemConfig, [field]: value } } : prev
      );
      toast.success(
        field === 'aiEnabled'
          ? value
            ? 'AI Spiritual Guide enabled'
            : 'AI Emergency Kill Switch activated'
          : value
            ? 'Maintenance Mode enabled'
            : 'Maintenance Mode disabled'
      );
    } catch {
      toast.error('Failed to update AI system config');
    } finally {
      setToggling(false);
    }
  };

  const aiEnabled = metrics?.systemConfig?.aiEnabled ?? true;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold text-foreground">AI Control Center</h2>
          <p className="text-sm text-muted-foreground">
            Live D1 request telemetry, latency metrics, and global AI governance.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Badge
            variant="outline"
            className={
              aiEnabled
                ? 'bg-green-500/10 text-green-500 border-green-500/20'
                : 'bg-destructive/10 text-destructive border-destructive/20'
            }
          >
            {aiEnabled ? 'AI Systems Online' : 'AI Disabled (Kill Switch)'}
          </Badge>
          <Button variant="outline" size="sm" onClick={loadMetrics} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {loading && !metrics ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Active Models */}
            <Card className="bg-card/50 border-border/50 text-foreground p-6">
              <div className="flex items-center gap-3 mb-6">
                <Cpu className="w-6 h-6 text-primary" />
                <h3 className="text-xl font-bold">Configured Models</h3>
              </div>

              <div className="space-y-4">
                <div className="p-4 rounded-lg bg-muted/20 border border-border/50">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold">Gemini 2.5 Flash</span>
                    <Badge className={aiEnabled ? 'bg-green-500' : 'bg-muted'}>
                      {aiEnabled ? 'Active' : 'Paused'}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Streaming spiritual guide, scripture summaries & translations
                  </p>
                </div>

                <div className="p-4 rounded-lg bg-muted/20 border border-border/50">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold">Gemini 2.5 Flash TTS</span>
                    <Badge className={aiEnabled ? 'bg-green-500' : 'bg-muted'}>
                      {aiEnabled ? 'Active' : 'Paused'}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Audio chant & verse narration synthesis
                  </p>
                </div>

                {metrics?.byProvider && metrics.byProvider.length > 0 && (
                  <div className="pt-2 space-y-2">
                    <p className="text-xs uppercase font-mono text-muted-foreground">Logged Provider Breakdown</p>
                    {metrics.byProvider.map((row) => (
                      <div key={`${row.provider}-${row.model}`} className="flex justify-between text-xs p-2 rounded bg-background/50">
                        <span className="font-medium capitalize">
                          {row.provider} ({row.model})
                        </span>
                        <span className="font-mono text-muted-foreground">
                          {row.requests} req • {row.tokens.toLocaleString()} tok
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>

            {/* Live Usage Analytics */}
            <Card className="bg-card/50 border-border/50 text-foreground p-6">
              <div className="flex items-center gap-3 mb-6">
                <BarChart3 className="w-6 h-6 text-accent" />
                <h3 className="text-xl font-bold">Live Usage Telemetry</h3>
              </div>

              <div className="space-y-4">
                <div className="p-4 rounded-lg bg-background/50">
                  <div className="text-sm text-muted-foreground mb-1">Total Logged Requests</div>
                  <div className="text-2xl font-bold">{(metrics?.totalRequests ?? 0).toLocaleString()}</div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {metrics?.totalChats ?? 0} chats • {metrics?.totalMessages ?? 0} saved messages
                  </p>
                </div>
                <div className="p-4 rounded-lg bg-background/50">
                  <div className="text-sm text-muted-foreground mb-1">Estimated Tokens Processed</div>
                  <div className="text-2xl font-bold">{(metrics?.totalTokens ?? 0).toLocaleString()}</div>
                </div>
                <div className="p-4 rounded-lg bg-background/50 flex justify-between items-center">
                  <div>
                    <div className="text-sm text-muted-foreground mb-1">Avg Latency</div>
                    <div className="text-2xl font-bold">{metrics?.avgLatencyMs ?? 0} ms</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-muted-foreground">Errors</div>
                    <div className="text-lg font-bold text-amber-400">{metrics?.errorCount ?? 0}</div>
                  </div>
                </div>
              </div>
            </Card>

            {/* Governance & Kill Switch */}
            <Card className="bg-card/50 border-border/50 text-foreground p-6">
              <div className="flex items-center gap-3 mb-6">
                <Shield className="w-6 h-6 text-blue-500" />
                <h3 className="text-xl font-bold">Safety Controls</h3>
              </div>

              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>AI Guide Enabled</Label>
                    <p className="text-xs text-muted-foreground">Global switch enforced by AI client</p>
                  </div>
                  <Switch
                    checked={aiEnabled}
                    disabled={toggling}
                    onCheckedChange={(checked) => handleToggleConfig('aiEnabled', checked)}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>Maintenance Mode</Label>
                    <p className="text-xs text-muted-foreground">Restrict access for non-admin users</p>
                  </div>
                  <Switch
                    checked={Boolean(metrics?.systemConfig?.maintenanceMode)}
                    disabled={toggling}
                    onCheckedChange={(checked) => handleToggleConfig('maintenanceMode', checked)}
                  />
                </div>

                <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-foreground">
                  <div className="flex items-center gap-2 mb-2">
                    <AlertCircle className="w-4 h-4 text-destructive" />
                    <span className="font-bold text-sm">Emergency Stop</span>
                  </div>
                  <p className="text-xs text-muted-foreground mb-3">
                    Immediately {aiEnabled ? 'disable' : 'restore'} all client AI chat generation across the platform.
                  </p>
                  <Button
                    variant={aiEnabled ? 'destructive' : 'default'}
                    size="sm"
                    className="w-full"
                    disabled={toggling}
                    onClick={() => handleToggleConfig('aiEnabled', !aiEnabled)}
                  >
                    <Power className="w-4 h-4 mr-1.5" />
                    {aiEnabled ? 'Activate Kill Switch' : 'Restore AI Service'}
                  </Button>
                </div>
              </div>
            </Card>
          </div>

          {/* Recent Logs Table */}
          <Card className="bg-card/50 border-border/50 text-foreground p-6">
            <h3 className="text-xl font-bold mb-4">Recent AI Requests</h3>
            {!metrics?.recentLogs || metrics.recentLogs.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">
                No AI requests logged in Cloudflare D1 yet. Telemetry populates as seekers chat with the AI Spiritual Guide.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border/50 text-muted-foreground uppercase font-mono">
                    <tr>
                      <th className="py-2 pr-4">Time</th>
                      <th className="py-2 pr-4">Provider / Model</th>
                      <th className="py-2 pr-4">Tokens</th>
                      <th className="py-2 pr-4">Latency</th>
                      <th className="py-2 pr-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/30">
                    {metrics.recentLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 pr-4 font-mono text-muted-foreground">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2.5 pr-4 capitalize">
                          {log.provider} ({log.model})
                        </td>
                        <td className="py-2.5 pr-4 font-mono">{log.estimatedTokens}</td>
                        <td className="py-2.5 pr-4 font-mono">{log.latencyMs} ms</td>
                        <td className="py-2.5 pr-4">
                          <Badge variant={log.status === 'success' ? 'secondary' : 'destructive'}>
                            {log.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
