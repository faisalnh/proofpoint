"use client";

import { useEffect, useState } from "react";
import { Clock3, Loader2, Save } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api-client";

interface ObservationSettings {
  enabled: boolean;
  days: number;
}

export function ObservationSystemSettings() {
  const { toast } = useToast();
  const [settings, setSettings] = useState<ObservationSettings>({
    enabled: true,
    days: 30,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      const result = await api.getObservationSettings();
      if (result.data) setSettings(result.data);
      if (result.error) {
        toast({
          title: "Unable to load settings",
          description: result.error.message,
          variant: "destructive",
        });
      }
      setLoading(false);
    })();
  }, [toast]);

  const save = async (applyNow: boolean) => {
    setSaving(true);
    const result = await api.updateObservationSettings({
      ...settings,
      applyNow,
    });
    setSaving(false);

    if (result.error) {
      toast({
        title: "Unable to save settings",
        description: result.error.message,
        variant: "destructive",
      });
      return;
    }

    if (result.data) {
      setSettings({ enabled: result.data.enabled, days: result.data.days });
      toast({
        title: "Observation settings saved",
        description: applyNow
          ? `${result.data.processed} overdue observation(s) were automatically acknowledged.`
          : "The new acknowledgement policy will be used by the scheduled automation.",
      });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <Card className="glass-panel border-border/30">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock3 className="h-5 w-5 text-blue-500" />
          Observation acknowledgement policy
        </CardTitle>
        <CardDescription>
          Automatically close submitted observations when the observee does not
          acknowledge them within the configured period.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <label className="flex items-center justify-between rounded-lg border p-4">
          <div>
            <p className="font-medium">Enable automatic acknowledgement</p>
            <p className="text-sm text-muted-foreground">
              The audit history records these as system-generated acknowledgements.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.enabled}
            onChange={(event) =>
              setSettings((current) => ({
                ...current,
                enabled: event.target.checked,
              }))
            }
            className="h-5 w-5 accent-primary"
          />
        </label>

        <div className="space-y-2">
          <label htmlFor="auto-ack-days" className="text-sm font-medium">
            Days after observer submission
          </label>
          <div className="flex max-w-sm items-center gap-3">
            <Input
              id="auto-ack-days"
              type="number"
              min={1}
              max={3650}
              value={settings.days}
              disabled={!settings.enabled}
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  days: Number(event.target.value),
                }))
              }
            />
            <span className="text-sm text-muted-foreground">days</span>
          </div>
        </div>

        <Alert>
          <AlertDescription>
            Default: 30 days. Only observations that have a submission timestamp
            are eligible. Unsubmitted working drafts are never auto-acknowledged.
          </AlertDescription>
        </Alert>

        <div className="flex flex-wrap gap-3">
          <Button disabled={saving} onClick={() => void save(false)}>
            {saving ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            Save policy
          </Button>
          <Button
            variant="outline"
            disabled={saving || !settings.enabled}
            onClick={() => void save(true)}
          >
            Save and apply now
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
