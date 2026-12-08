'use client';

import { useEffect, useState } from 'react';
import { useStore } from '@/store/createStore';
import { gameStore } from '@/store/gameStores';
import { useT } from '@/localization';
import { audio } from '@/services/audio';
import { leaveMatch } from '@/services/gameSession';
import { useNav } from '@/hooks/useNav';
import { SeatsLayer } from '../players/SeatsLayer';
import { SettingsPanel } from '../settings/SettingsPanel';
import { Modal } from '../shared/ui';
import { CenterTable } from './CenterTable';
import { GameModals } from './GameModals';
import { LocalPlayerBar } from './LocalPlayerBar';
import { TopHud } from './TopHud';
import { DealerPickPanel } from './DealerPickPanel';
import { ChallengeResultPanel } from './ChallengeResultPanel';
import { TurnCue } from './TurnCue';
import { CardInfo } from './CardInfo';
import { EventStrip } from './EventStrip';
import { QuizPanel } from '../quiz/QuizPanel';

/**
 * The table. Split into independently subscribed parts (HUD, seats, center,
 * hand, modals) so a move re-renders only what changed.
 */
export function GameScreen() {
  const t = useT();
  const nav = useNav();
  const hasGame = useStore(gameStore, s => s.state !== null);
  const tableEvent = useStore(gameStore, s => s.state?.activeEvent?.event ?? '');
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => { if (!hasGame) nav('/'); }, [hasGame, nav]);
  if (!hasGame) return null;

  const leave = async () => {
    audio.play('click');
    await leaveMatch();
    nav('/');
  };

  return (
    <div className="table-stage flex-1 flex flex-col justify-between min-h-screen w-full relative overflow-hidden" data-testid="game-table" data-event={tableEvent || undefined}>
      <div className="table-oval-rail" />
      <TopHud onSettings={() => { audio.play('click'); setSettingsOpen(true); }} onLeave={() => void leave()} />
      {/* Phones: leave room for the one-line event log under the header. */}
      <div className="relative flex-1 w-full mt-6 md:mt-0">
        <SeatsLayer />
        <CenterTable />
        <EventStrip />
      </div>
      <LocalPlayerBar />
      <GameModals onMenu={() => void leave()} />
      <QuizPanel />
      <DealerPickPanel />
      <ChallengeResultPanel />
      <TurnCue />
      <CardInfo />
      {settingsOpen && (
        <Modal onClose={() => setSettingsOpen(false)} labelledBy="ingame-settings">
          <div className="flex items-center justify-between mb-3">
            <h3 id="ingame-settings" className="font-display font-bold text-xl text-yellow-300">{t('settingsTitle')}</h3>
            <button type="button" onClick={() => setSettingsOpen(false)} className="px-3 py-1.5 rounded-xl bg-white/10 text-xs font-bold">{t('closeBtn')}</button>
          </div>
          <SettingsPanel showQa={false} />
        </Modal>
      )}
    </div>
  );
}
