import React, { useState } from 'react';
import { ShowProvider } from './store/showStore.js';
import Main from './screens/Main.jsx';
import FixturePanel from './screens/FixturePanel.jsx';
import PainelOperacao from './screens/PainelOperacao.jsx';
import SetupBanner, { SETUP_BANNER_HEIGHT, useSetupState } from './components/SetupBanner.jsx';

export default function App() {
  const [screen, setScreen] = useState('main'); // 'main' | 'fixtures' | 'painel'
  const setup = useSetupState();
  const showBanner = !!setup && (setup.status !== 'concluido' || setup.configMode);

  return (
    <ShowProvider>
      {showBanner && (
        <>
          <SetupBanner state={setup} />
          {/* As telas usam 100vh: com o aviso, cedem a altura dele. */}
          <style>{`.vp-screen > div { height: calc(100vh - ${SETUP_BANNER_HEIGHT}px) !important; }`}</style>
        </>
      )}
      <div className="vp-screen">
        {screen === 'main' && (
          <Main
            onOpenFixtures={() => setScreen('fixtures')}
            onOpenPainel={() => setScreen('painel')}
          />
        )}
        {screen === 'fixtures' && <FixturePanel onClose={() => setScreen('main')} />}
        {screen === 'painel' && <PainelOperacao onClose={() => setScreen('main')} />}
      </div>
    </ShowProvider>
  );
}
