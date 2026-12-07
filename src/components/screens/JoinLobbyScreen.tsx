'use client';

import { useEffect, useState } from 'react';
import { useStore } from '@/store/createStore';
import { lobbyStore } from '@/store/gameStores';
import { useT, type TranslationKey } from '@/localization';
import { audio } from '@/services/audio';
import { showToast } from '@/services/toast';
import { multiplayer } from '@/services/multiplayer';
import { useNav } from '@/hooks/useNav';
import { Icon } from '../shared/Icon';
import { BackButton, LangToggle, ScreenCard, ScreenTitle } from '../shared/ui';
import { NetNote } from '../shared/NetNote';

export function JoinLobbyScreen() {
  const t = useT();
  const nav = useNav();
  const lobbies = useStore(lobbyStore, s => s.publicLobbies);
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    void multiplayer.refreshPublicLobbies();
    const id = setInterval(() => void multiplayer.refreshPublicLobbies(), 3000);
    return () => clearInterval(id);
  }, []);

  const join = async (c: string) => {
    if (joining) return;
    setJoining(true);
    const res = await multiplayer.joinLobby(c);
    setJoining(false);
    if (!res.ok) {
      audio.play('error');
      showToast(t(res.error as TranslationKey), 'error');
      return;
    }
    audio.play('action');
    nav('/lobby/room');
  };

  return (
    <ScreenCard>
      <div className="flex items-center justify-between mb-5">
        <BackButton onClick={() => nav('/')} />
        <LangToggle />
      </div>
      <ScreenTitle icon="log-in" tone="text-emerald-300">{t('joinLobbyTitle')}</ScreenTitle>

      <label className="block text-xs font-semibold text-slate-300 mb-1.5" htmlFor="room-code">{t('enterCodeLabel')}</label>
      <form className="flex gap-2 mb-6" onSubmit={e => { e.preventDefault(); void join(code); }}>
        <input
          id="room-code"
          data-testid="room-code"
          type="text"
          maxLength={6}
          value={code}
          onChange={e => setCode(e.target.value.toUpperCase())}
          placeholder="ABCDEF"
          className="flex-1 min-w-0 px-4 py-2.5 rounded-xl bg-slate-950 border border-white/15 uppercase font-mono text-lg tracking-widest text-yellow-300 focus:outline-none focus:border-yellow-400"
        />
        <button type="submit" data-testid="join-code" disabled={joining} className="game-btn px-5 py-2.5 rounded-xl bg-yellow-400 text-slate-950 font-display font-bold disabled:opacity-60">{t('joinBtn')}</button>
      </form>

      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">{t('publicLobbiesTitle')}</span>
        <button type="button" onClick={() => { audio.play('click'); void multiplayer.refreshPublicLobbies(); }} className="flex items-center gap-1 text-xs font-semibold text-emerald-300 hover:text-emerald-200">
          <Icon name="refresh-cw" size={13} /><span>{t('refreshBtn')}</span>
        </button>
      </div>
      <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
        {lobbies.length ? lobbies.map(l => (
          <div key={l.code} className="flex items-center justify-between p-3 rounded-2xl bg-slate-950/75 border border-white/10">
            <div className="min-w-0">
              <div className="font-bold text-sm text-white truncate">{l.name}</div>
              <div className="text-[11px] text-slate-400 font-mono">
                {l.code} • {l.players}/{l.maxPlayers} • {t(l.config.deckVariant === 'extended' ? 'deckExtended' : 'deckClassic')}
              </div>
            </div>
            <button type="button" data-testid={`join-${l.code}`} onClick={() => void join(l.code)} className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shrink-0">{t('joinBtn')}</button>
          </div>
        )) : (
          <div className="p-4 rounded-2xl bg-slate-950/50 text-xs text-slate-400 text-center">{t('noPublicLobbies')}</div>
        )}
      </div>
      <NetNote />
    </ScreenCard>
  );
}
