import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import './InstallAppButton.css';

const isStandalone = () => (
  window.matchMedia('(display-mode: standalone)').matches ||
  navigator.standalone === true
);

const isAppleMobile = () => (
  /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
);

export default function InstallAppButton() {
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installed, setInstalled] = useState(isStandalone);
  const [showInstructions, setShowInstructions] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const handleInstallPrompt = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    const handleInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
      setShowInstructions(false);
    };

    window.addEventListener('beforeinstallprompt', handleInstallPrompt);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleInstallPrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const installApp = async () => {
    setError('');
    if (!installPrompt) {
      setShowInstructions(true);
      return;
    }

    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallPrompt(null);
      if (choice.outcome === 'dismissed') setShowInstructions(true);
    } catch (installError) {
      setInstallPrompt(null);
      setError(installError.message || 'Could not start app installation.');
      setShowInstructions(true);
    }
  };

  if (installed) return null;

  return (
    <>
      <button type="button" className="install-app-button" onClick={installApp}>
        <Download size={17} />
        <span>Install app</span>
      </button>
      {showInstructions && (
        <div className="install-app__backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowInstructions(false);
        }}>
          <section className="install-app__dialog" role="dialog" aria-modal="true" aria-labelledby="install-app-title">
            <header>
              <h2 id="install-app-title">Install PinaXOM</h2>
              <button type="button" onClick={() => setShowInstructions(false)} aria-label="Close install instructions">
                <X size={20} />
              </button>
            </header>
            {error && <p className="install-app__error" role="alert">{error}</p>}
            <p>
              {isAppleMobile()
                ? 'Open your browser’s Share menu, then choose “Add to Home Screen”.'
                : 'Choose “Install app” or “Add to Home screen” from your browser’s menu or address bar.'}
            </p>
          </section>
        </div>
      )}
    </>
  );
}
