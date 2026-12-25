import { IS_STATIC_DEMO, appHref } from './school.svelte';

type SseStatus = 'demo' | 'live' | 'ready';

type SchoolEventHandlers = {
  onAlert?: (data: any) => void;
  onEvent?: (eventName: string, data: MessageEvent) => void;
};

export const sseState = $state<{ status: SseStatus }>({
  status: IS_STATIC_DEMO ? 'demo' : 'ready'
});

type Subscription = { token: string; handlers: SchoolEventHandlers };

const subscribers = new Set<Subscription>();
let source: EventSource | null = null;
let activeToken = '';

function dispatchToToken(token: string, fn: (handlers: SchoolEventHandlers) => void) {
  for (const sub of [...subscribers]) {
    if (sub.token === token) fn(sub.handlers);
  }
}

function disconnect() {
  if (source) {
    source.close();
    source = null;
  }
  activeToken = '';
  sseState.status = IS_STATIC_DEMO ? 'demo' : 'ready';
}

function connect(token: string) {
  disconnect();
  activeToken = token;
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;

  try {
    const es = new EventSource(appHref('/api/notify/events/stream?token=' + encodeURIComponent(token)));
    source = es;

    es.addEventListener('connected', (event) => {
      if (source !== es) return;
      sseState.status = 'live';
      dispatchToToken(token, (handlers) => handlers.onEvent?.('connected', event as MessageEvent));
    });

    es.onopen = () => {
      if (source !== es) return;
      sseState.status = 'live';
    };

    es.onerror = () => {
      if (source !== es) return;
      sseState.status = 'ready';
    };

    es.addEventListener('school_alert', (event) => {
      if (source !== es) return;
      const message = event as MessageEvent;
      dispatchToToken(token, (handlers) => handlers.onEvent?.('school_alert', message));

      let data: any;
      try {
        data = JSON.parse(message.data);
      } catch {
        return;
      }
      if (!data || typeof data !== 'object') return;

      dispatchToToken(token, (handlers) => handlers.onAlert?.(data));
    });
  } catch {
    source = null;
    activeToken = '';
    sseState.status = 'ready';
  }
}

export function subscribeSchoolEvents(token: string, handlers: SchoolEventHandlers): () => void {
  if (IS_STATIC_DEMO) {
    sseState.status = 'demo';
    return () => {};
  }
  if (!token) {
    sseState.status = 'ready';
    return () => {};
  }

  const sub: Subscription = { token, handlers };
  subscribers.add(sub);

  if (!source || activeToken !== token) {
    connect(token);
  }

  return () => {
    if (!subscribers.delete(sub)) return;
    if (subscribers.size === 0) {
      disconnect();
      return;
    }
    const hasActiveToken = [...subscribers].some((s) => s.token === activeToken);
    if (!hasActiveToken) {
      const next = [...subscribers][0];
      if (next) connect(next.token);
    }
  };
}
