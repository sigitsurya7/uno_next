'use client';

import { useEffect, useRef } from 'react';
import { profileStore } from '@/store/appStores';
import { useStore } from '@/store/createStore';
import { gameStore, lobbyStore } from '@/store/gameStores';
import { useT, type TranslationKey } from '@/localization';
import { audio } from '@/services/audio';
import { showToast } from '@/services/toast';
import { multiplayer } from '@/services/multiplayer';
import { useNav } from '@/hooks/useNav';
import { Avatar } from '../shared/Avatar';
import { Icon } from '../shared/Icon';
import { LangToggle, ScreenCard } from '../shared/ui';
import { NetNote } from '../shared/NetNote';
import { ModeChips } from '../shared/ModeChips';

/**
 * Lobby room. Reconstructed from the original's referenced labels (the source
 * file was truncated here): player list with host/ready badges, copy code,
 * ready toggle, add/remove bot, start match, leave.
 */
export function LobbyRoomScreen() {
  const t = useT();
  const nav = useNav();
  const lobby = useStore(lobbyStore, s => s.lobby);
  const myId = useStore(profileStore, s => s.id);
  const inGame = useStore(gameStore, s => s.mode === 'online' && !!s.state);
  const prevPlayers = useRef<string[] | null>(null);

  useEffect(() => {
    if (!lobby) nav('/lobby/join');
    else if (inGame) nav('/game');
  }, [lobby, inGame, nav]);

  // Join / leave toasts.
  useEffect(() => {
    if (!lobby) return;
    const names = lobby.players.filter(p => !p.isBot).map(p => `${p.id}|${p.name}`);
    const prev = prevPlayers.current;
    if (prev) {
      names.filter(n => !prev.includes(n)).forEach(n => showToast(t('playerJoinedToast', { name: n.split('|')[1] }), 'success'));
      prev.filter(n => !names.includes(n)).forEach(n => showToast(t('playerLeftToast', { name: n.split('|')[1] }), 'info'));
    }
    prevPlayers.current = names;
  }, [lobby, t]);

  if (!lobby) return null;
  const isHost = lobby.hostId === myId;
  const me = lobby.players.find(p => p.id === myId);
  const canStart = multiplayer.canStart(lobby);

  const copy = async () => {
    audio.play('click');
    try { await navigator.clipboard.writeText(lobby.code); showToast(t('copiedCode'), 'success'); }
    catch { showToast(lobby.code, 'info'); }
  };

  const start = async () => {
    if (lobby.players.length < 2) { audio.play('error'); showToast(t('needTwoPlayers'), 'warn'); return; }
    if (!canStart) { audio.play('error'); showToast(t('allMustBeReady'), 'warn'); return; }
    audio.play('action');
    const res = await multiplayer.startMatch();
    if (!res.ok) { audio.play('error'); showToast(t(res.error as TranslationKey), 'error'); }
  };

  const leave = async () => {
    audio.play('click');
    await multiplayer.leave();
    nav('/');
  };

  return (
    <ScreenCard wide>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="min-w-0">
          <h2 className="font-display font-bold text-2xl text-white truncate">{lobby.name}</h2>
          <div className="text-xs text-slate-400">
            {lobby.players.length}/{lobby.maxPlayers} • {t(lobby.config.deckVariant === 'extended' ? 'deckExtended' : 'deckClassic')} •{' '}
            {t('targetShort', { t: lobby.config.targetScore || t('singleRound') })}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div data-testid="lobby-code" className="px-3.5 py-1.5 rounded-xl bg-slate-950 border border-yellow-400/40 font-mono font-bold text-yellow-300 tracking-widest" aria-label={t('lobbyCodeLabel')}>{lobby.code}</div>
          <button type="button" onClick={() => void copy()} className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold">
            <Icon name="copy" size={14} /><span>{t('copyCodeBtn')}</span>
          </button>
          <LangToggle />
        </div>
      </div>

      <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">{t('lobbyPlayersTitle')}</div>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-5" data-testid="lobby-players">
        {lobby.players.map(p => (
          <li key={p.id} className="flex items-center gap-3 p-2.5 rounded-2xl bg-slate-950/70 border border-white/10">
            <Avatar src={p.avatar} name={p.name} size={36} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold truncate flex items-center gap-1.5">
                <Icon name={p.isBot ? 'bot' : 'user'} size={12} className={p.isBot ? 'text-emerald-300' : 'text-blue-300'} />
                <span className="truncate">{p.name}{p.id === myId ? ` ${t('youSuffix')}` : ''}</span>
              </div>
              <div className="flex items-center gap-1.5 mt-0.5">
                {p.id === lobby.hostId && <span className="px-1.5 py-0.5 rounded-md bg-yellow-400/20 text-yellow-300 text-[10px] font-bold flex items-center gap-1"><Icon name="crown" size={10} />{t('hostBadge')}</span>}
                {(p.isBot || p.ready || p.id === lobby.hostId)
                  ? <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">{t('readyBadge')}</span>
                  : <span className="px-1.5 py-0.5 rounded-md bg-slate-500/20 text-slate-300 text-[10px] font-bold">{t('notReadyBadge')}</span>}
              </div>
            </div>
            {isHost && p.isBot && (
              <button type="button" onClick={() => multiplayer.removeBot(p.id)} className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400" title={t('removeBotBtn')} aria-label={t('removeBotBtn')}>
                <Icon name="x" size={14} />
              </button>
            )}
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-2">
        {!isHost && me && (
          <button type="button" data-testid="ready-toggle" onClick={() => { audio.play('click'); multiplayer.setReady(!me.ready); }} className={`game-btn px-4 py-2.5 rounded-xl font-display font-bold text-sm ${me.ready ? 'bg-slate-700 text-white' : 'bg-emerald-500 text-slate-950'}`}>
            {me.ready ? t('unreadyBtn') : t('toggleReady')}
          </button>
        )}
        {isHost && (
          <>
            <button type="button" data-testid="add-bot" disabled={lobby.players.length >= lobby.maxPlayers} onClick={() => { audio.play('click'); multiplayer.addBot(); }} className="game-btn flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-sm font-bold disabled:opacity-40">
              <Icon name="bot" size={16} />{t('addBotBtn')}
            </button>
            <button type="button" data-testid="start-match" onClick={() => void start()} className={`game-btn flex items-center gap-1.5 px-5 py-2.5 rounded-xl font-display font-extrabold text-sm ${canStart ? 'bg-gradient-to-r from-yellow-400 to-amber-500 text-slate-950' : 'bg-slate-700 text-slate-300'}`}>
              <Icon name="play" size={16} />{t('startMatchBtn')}
            </button>
          </>
        )}
        <button type="button" onClick={() => void leave()} className="ml-auto flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-500/20 hover:bg-red-500/35 text-red-200 text-sm font-bold">
          <Icon name="log-out" size={16} />{t('leaveLobbyBtn')}
        </button>
      </div>
      {!isHost && <p className="mt-4 text-xs text-slate-400">{t('waitingForHost')}</p>}
      <ModeChips config={lobby.config} />
      <NetNote />
    </ScreenCard>
  );
}
