'use client';

import { profileStore } from '@/store/appStores';
import { useStore } from '@/store/createStore';
import { useT, type TranslationKey } from '@/localization';
import { audio } from '@/services/audio';
import { startBotMatch } from '@/services/gameSession';
import { useNav, type AppRoute } from '@/hooks/useNav';
import { Avatar } from '../shared/Avatar';
import { Icon, type IconName } from '../shared/Icon';
import { LangToggle } from '../shared/ui';

const ITEMS: { id: string; icon: IconName; title: TranslationKey; desc: TranslationKey; grad: string; to?: AppRoute }[] = [
  { id: 'quick', icon: 'play', title: 'menuQuickPlay', desc: 'menuQuickPlayDesc', grad: 'from-red-600/90 to-rose-700/90 border-red-400/40' },
  { id: 'create', icon: 'plus-circle', title: 'menuCreateLobby', desc: 'menuCreateLobbyDesc', grad: 'from-blue-600/90 to-indigo-700/90 border-blue-400/40', to: '/lobby/create' },
  { id: 'join', icon: 'log-in', title: 'menuJoinLobby', desc: 'menuJoinLobbyDesc', grad: 'from-emerald-600/90 to-teal-700/90 border-emerald-400/40', to: '/lobby/join' },
  { id: 'bots', icon: 'bot', title: 'menuBots', desc: 'menuBotsDesc', grad: 'from-amber-500/90 to-orange-600/90 border-yellow-300/40', to: '/bots' },
  { id: 'capsa', icon: 'layers', title: 'menuCapsa', desc: 'menuCapsaDesc', grad: 'from-cyan-600/90 to-sky-800/90 border-cyan-300/40', to: '/capsa' },
  { id: 'stats', icon: 'bar-chart-3', title: 'menuStats', desc: 'menuStatsDesc', grad: 'from-violet-600/90 to-purple-700/90 border-violet-400/40', to: '/stats' },
  { id: 'settings', icon: 'settings', title: 'menuSettings', desc: 'menuSettingsDesc', grad: 'from-slate-700/90 to-slate-800/90 border-white/20', to: '/settings' }
];

export function MenuScreen() {
  const t = useT();
  const nav = useNav();
  const profile = useStore(profileStore, s => s);

  const open = (item: (typeof ITEMS)[number]) => {
    audio.play('click');
    if (item.id === 'quick') {
      startBotMatch({ totalPlayers: 4, deckVariant: 'classic', targetScore: 500 });
      nav('/game');
      return;
    }
    if (item.to) nav(item.to);
  };

  return (
    <div className="flex-1 flex flex-col max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 justify-between">
      <header className="flex items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <div className="px-4 py-1 rounded-2xl bg-gradient-to-r from-red-600 via-yellow-400 to-emerald-500 text-slate-950 font-display font-extrabold text-2xl shadow-lg">UNO!</div>
          <div className="hidden sm:block">
            <div className="font-display font-bold text-lg leading-tight">{t('appTitle')}</div>
            <div className="text-[11px] text-emerald-300/80">{t('menuTagline')}</div>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <LangToggle />
          <button type="button" onClick={() => { audio.play('click'); nav('/profile'); }} title={t('changeProfile')} className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 transition">
            <Avatar src={profile.avatar} name={profile.name} size={32} />
            <span className="text-xs font-bold max-w-[110px] truncate">{profile.name}</span>
          </button>
        </div>
      </header>

      <main className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 my-auto">
        {ITEMS.map(item => (
          <button
            key={item.id}
            type="button"
            data-testid={`menu-${item.id}`}
            onClick={() => open(item)}
            className={`game-btn animate-pop text-left p-5 rounded-3xl bg-gradient-to-br ${item.grad} border shadow-xl flex flex-col justify-between min-h-[138px]`}
          >
            <div className="w-11 h-11 rounded-2xl bg-black/25 flex items-center justify-center text-white mb-3"><Icon name={item.icon} size={22} /></div>
            <div>
              <div className="font-display font-bold text-xl text-white">{t(item.title)}</div>
              <div className="text-xs text-white/85 mt-0.5">{t(item.desc)}</div>
            </div>
          </button>
        ))}
      </main>

      <footer className="mt-6 text-center text-[11px] text-slate-400">{t('menuFooter')}</footer>
    </div>
  );
}
