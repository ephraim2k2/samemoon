import { useEffect, useRef, useState } from 'react';
import { useFeedback } from '../context/FeedbackContext';

export function InstallButton() {
  const { showToast } = useFeedback();
  const supportsWebInstall =
    typeof Navigator !== 'undefined' && typeof Navigator.prototype.install === 'function';

  const [canInstall, setCanInstall] = useState(supportsWebInstall);
  const [installing, setInstalling] = useState(false);
  const deferredPromptRef = useRef(null);

  useEffect(() => {
    const onBeforeInstallPrompt = (event) => {
      event.preventDefault();
      deferredPromptRef.current = event;
      if (!supportsWebInstall) {
        setCanInstall(true);
      }
    };

    const onAppInstalled = () => {
      deferredPromptRef.current = null;
      setCanInstall(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [supportsWebInstall]);

  if (!canInstall) return null;

  const handleInstall = async () => {
    if (installing) return;
    setInstalling(true);

    try {
      if (supportsWebInstall) {
        await navigator.install();
        showToast('Same Moon was installed or opened.');
        setCanInstall(false);
      } else if (deferredPromptRef.current) {
        const promptEvent = deferredPromptRef.current;
        deferredPromptRef.current = null;
        await promptEvent.prompt();
        const { outcome } = await promptEvent.userChoice;
        showToast(outcome === 'accepted' ? 'Same Moon installed!' : 'Installation canceled.');
        if (!deferredPromptRef.current) {
          setCanInstall(false);
        }
      }
    } catch (error) {
      if (error?.name === 'AbortError') {
        showToast('Installation was canceled.');
      } else {
        showToast('Installation could not start.');
        console.error(error);
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <button
      type="button"
      className="link"
      aria-disabled={installing ? 'true' : undefined}
      onClick={handleInstall}
    >
      Install Same Moon as an app
    </button>
  );
}
