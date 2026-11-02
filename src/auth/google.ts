/**
 * Google Identity Services, loaded only when it is needed.
 *
 * The script is Google's own, from Google's own address, and the button it
 * draws is Google's button. Nothing about the account is decided here: the
 * browser hands back a signed token, and the service is the one that checks the
 * signature before anyone is let in.
 */

type Credential = { credential?: string; select_by?: string };

type GisId = {
  initialize: (options: Record<string, unknown>) => void;
  renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
  prompt: () => void;
  cancel: () => void;
  disableAutoSelect: () => void;
};

type Gis = { accounts: { id: GisId } };

declare global {
  interface Window {
    google?: Gis;
  }
}

let loading: Promise<Gis> | null = null;

export function googleReady(): boolean {
  return typeof window !== 'undefined' && Boolean(window.google?.accounts?.id);
}

export function loadGoogle(): Promise<Gis> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Google sign in needs a browser.'));
  }
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  if (loading) return loading;

  loading = new Promise<Gis>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]',
    );
    const script = existing ?? document.createElement('script');
    const done = () => {
      if (window.google?.accounts?.id) resolve(window.google);
      else reject(new Error('Google sign in did not arrive.'));
    };
    script.addEventListener('load', done);
    script.addEventListener('error', () =>
      reject(new Error('Google could not be reached.')),
    );
    if (!existing) {
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  }).catch((err) => {
    // A failure is not cached: a phone that opens the door again should try
    // again rather than be told forever that Google is unreachable.
    loading = null;
    throw err;
  });

  return loading;
}

/**
 * Draws Google's own button inside the holder. Returns the cleanup, so a
 * resize or a mood change does not leave two buttons stacked on each other.
 */
export async function renderGoogleButton(opts: {
  holder: HTMLElement;
  clientId: string;
  width: number;
  onCredential: (credential: string) => void;
}): Promise<() => void> {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !opts.holder) {
    return () => {};
  }
  const gis = await loadGoogle();
  const { holder, clientId, width, onCredential } = opts;

  holder.innerHTML = '';
  gis.accounts.id.initialize({
    client_id: clientId,
    auto_select: false,
    cancel_on_tap_outside: true,
    ux_mode: 'popup',
    callback: (res: Credential) => {
      if (res.credential) onCredential(res.credential);
    },
  });
  gis.accounts.id.renderButton(holder, {
    type: 'standard',
    theme: 'outline',
    size: 'large',
    text: 'continue_with',
    shape: 'rectangular',
    logo_alignment: 'center',
    width: Math.max(200, Math.min(400, Math.round(width))),
  });

  return () => {
    gis.accounts.id.cancel();
    holder.innerHTML = '';
  };
}
