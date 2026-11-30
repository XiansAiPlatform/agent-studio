'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, Link2, Loader2, RefreshCw } from 'lucide-react';
import { SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { showErrorToast, showSuccessToast } from '@/lib/utils/error-handler';
import type { ActivationShare, ActivationShareAudience } from '@/lib/xians/types';
import { Agent } from '../types';

const AUDIENCE_LABELS: Record<ActivationShareAudience, { label: string; description: string }> = {
  'signed-in': {
    label: 'Signed-in users with the link',
    description: 'Anyone who signs in to Studio and has the link can chat with this agent.',
  },
  'email-domain': {
    label: 'Signed-in users from these email domains',
    description: 'Only people whose email ends in one of the listed domains.',
  },
  'existing-access': {
    label: 'People who already have access',
    description: 'Members of this tenant, or people granted access to this agent.',
  },
};

type LoadState = 'loading' | 'ready' | 'unsupported' | 'forbidden' | 'error';

function parseDomains(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((d) => d.trim())
    .filter(Boolean);
}

/** Manage the share link of one activation. Shown to the agent's owner and Tenant Admins. */
export function SharePanel({ agent }: { agent: Agent }) {
  const route = `/api/agent-activations/${encodeURIComponent(agent.id)}/share`;
  const [state, setState] = useState<LoadState>('loading');
  const [share, setShare] = useState<ActivationShare | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [audience, setAudience] = useState<ActivationShareAudience>('signed-in');
  const [domainsText, setDomainsText] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [copied, setCopied] = useState(false);

  const apply = (next: ActivationShare) => {
    setShare(next);
    setEnabled(next.enabled);
    setAudience(next.audience);
    setDomainsText(next.domains.join(', '));
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(route);
        if (cancelled) return;
        if (res.status === 404) return setState('unsupported');
        if (res.status === 403) return setState('forbidden');
        if (!res.ok) return setState('error');
        apply((await res.json()) as ActivationShare);
        setState('ready');
      } catch {
        if (!cancelled) setState('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [route]);

  const save = async (nextEnabled = enabled) => {
    setIsSaving(true);
    try {
      const res = await fetch(route, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audience,
          domains: audience === 'email-domain' ? parseDomains(domainsText) : [],
          enabled: nextEnabled,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error?.message ?? body?.error ?? body?.message ?? 'Could not save sharing');
      apply(body as ActivationShare);
      showSuccessToast(nextEnabled ? 'Sharing saved' : 'Sharing turned off');
    } catch (error) {
      showErrorToast(error, 'Could not save sharing');
      if (share) setEnabled(share.enabled);
    } finally {
      setIsSaving(false);
    }
  };

  const reset = async () => {
    setConfirmReset(false);
    setIsSaving(true);
    try {
      const res = await fetch(`${route}/reset`, { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error?.message ?? body?.error ?? 'Could not reset the link');
      apply(body as ActivationShare);
      showSuccessToast('Link reset', 'The previous link no longer works.');
    } catch (error) {
      showErrorToast(error, 'Could not reset the link');
    } finally {
      setIsSaving(false);
    }
  };

  const url = share?.enabled && share.secret ? `${window.location.origin}/share/${share.secret}` : null;

  const copy = async () => {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <SheetContent className="flex flex-col p-0">
      <SheetHeader className="px-6 pt-6 pb-4 border-b">
        <div className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-muted-foreground" />
          <SheetTitle className="text-lg">Share</SheetTitle>
        </div>
        <SheetDescription className="text-sm whitespace-normal break-words mt-1">{agent.name}</SheetDescription>
      </SheetHeader>

      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        {state === 'loading' && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading sharing settings…
          </div>
        )}
        {state === 'unsupported' && (
          <p className="text-sm text-muted-foreground">Sharing is not available on this server.</p>
        )}
        {state === 'forbidden' && (
          <p className="text-sm text-muted-foreground">Only the agent owner or a Tenant Admin can share this agent.</p>
        )}
        {state === 'error' && (
          <p className="text-sm text-muted-foreground">Sharing settings could not be loaded. Try again later.</p>
        )}

        {state === 'ready' && (
          <>
            <div className="flex items-start justify-between gap-4">
              <div>
                <Label htmlFor="share-enabled" className="text-sm font-medium">Share with a link</Label>
                <p className="text-xs text-muted-foreground mt-1">
                  People with the link chat with this agent only. They cannot see its settings.
                </p>
              </div>
              <Switch
                id="share-enabled"
                checked={enabled}
                disabled={isSaving}
                onCheckedChange={(checked) => {
                  setEnabled(checked);
                  void save(checked);
                }}
              />
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium">Who can use the link</Label>
              <Select value={audience} onValueChange={(v) => setAudience(v as ActivationShareAudience)} disabled={isSaving}>
                <SelectTrigger aria-label="Who can use the link">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(AUDIENCE_LABELS) as ActivationShareAudience[]).map((key) => (
                    <SelectItem key={key} value={key}>
                      {AUDIENCE_LABELS[key].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">{AUDIENCE_LABELS[audience].description}</p>
            </div>

            {audience === 'email-domain' && (
              <div className="space-y-2">
                <Label htmlFor="share-domains" className="text-sm font-medium">Email domains</Label>
                <Textarea
                  id="share-domains"
                  value={domainsText}
                  onChange={(e) => setDomainsText(e.target.value)}
                  placeholder="example.com, partner.org"
                  rows={2}
                  disabled={isSaving}
                />
              </div>
            )}

            <Button size="sm" onClick={() => void save()} disabled={isSaving}>
              {isSaving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Save
            </Button>

            {url && (
              <div className="space-y-2 rounded-lg border border-border/60 p-3">
                <Label htmlFor="share-url" className="text-sm font-medium">Link</Label>
                <div className="flex gap-2">
                  <Input id="share-url" readOnly value={url} className="font-mono text-xs" onFocus={(e) => e.target.select()} />
                  <Button size="icon" variant="outline" onClick={() => void copy()} aria-label="Copy link">
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  </Button>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setConfirmReset(true)} disabled={isSaving}>
                  <RefreshCw className="h-3.5 w-3.5 mr-2" /> Reset link
                </Button>
              </div>
            )}
          </>
        )}
      </div>

      <AlertDialog open={confirmReset} onOpenChange={setConfirmReset}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset the share link?</AlertDialogTitle>
            <AlertDialogDescription>
              Anyone using the current link loses access at once. You will get a new link to send.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void reset()}>Reset link</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SheetContent>
  );
}
