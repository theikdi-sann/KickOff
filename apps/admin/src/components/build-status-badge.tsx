import { Badge, type BadgeTone } from './ui';

const tones: Record<string, BadgeTone> = {
  QUEUED: 'info',
  RUNNING: 'warning',
  SUCCEEDED: 'success',
  FAILED: 'danger',
  CANCELED: 'neutral',
};

export function BuildStatusBadge({ status }: { status: string }) {
  return <Badge tone={tones[status] ?? 'neutral'}>{status}</Badge>;
}
