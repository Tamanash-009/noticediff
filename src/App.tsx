import { useEffect, useState } from 'react';
import { CompareView } from './components/CompareView';
import { Footer } from './components/Footer';
import { Header, type RouteId } from './components/Header';
import { HomeView } from './components/HomeView';
import { HowItWorksView } from './components/HowItWorksView';
import { useOnlineStatus } from './hooks/useOnlineStatus';

function readRouteFromHash(): RouteId {
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (hash === 'compare') return 'compare';
  if (hash === 'how-it-works') return 'how-it-works';
  return 'home';
}

export default function App() {
  const [route, setRoute] = useState<RouteId>(() => readRouteFromHash());
  const [pendingSampleId, setPendingSampleId] = useState<string | null>(null);
  const isOnline = useOnlineStatus();

  useEffect(() => {
    const onHashChange = () => setRoute(readRouteFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = (nextRoute: RouteId) => {
    setRoute(nextRoute);
    if (window.location.hash !== `#${nextRoute}`) {
      window.history.pushState(null, '', `#${nextRoute}`);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleTrySample = (sampleId = 'sample-correction') => {
    setPendingSampleId(sampleId);
    navigate('compare');
  };

  return (
    <div className="flex min-h-screen w-full min-w-0 flex-col overflow-x-clip bg-ivory text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      <Header currentRoute={route} onNavigate={navigate} isOnline={isOnline} />

      <main id="main-content" className="w-full min-w-0 flex-1">
        {route === 'home' && (
          <HomeView
            onStartCompare={() => navigate('compare')}
            onTrySample={handleTrySample}
            onViewHowItWorks={() => navigate('how-it-works')}
          />
        )}

        {route === 'compare' && (
          <CompareView
            initialSampleId={pendingSampleId}
            onConsumeSample={() => setPendingSampleId(null)}
          />
        )}

        {route === 'how-it-works' && (
          <HowItWorksView onStartCompare={() => navigate('compare')} />
        )}
      </main>

      <Footer onNavigate={navigate} />
    </div>
  );
}
