'use client';

import { useState } from 'react';
import { profileStore, saveProfile } from '@/store/appStores';
import { useStore } from '@/store/createStore';
import { useT } from '@/localization';
import { audio } from '@/services/audio';
import { showToast } from '@/services/toast';
import { generateAvatarUrl } from '@/utils/ids';
import { Avatar } from '../shared/Avatar';
import { Icon } from '../shared/Icon';
import { LangToggle } from '../shared/ui';

/** Name + avatar identity screen (first visit and "Edit Profile"). */
export function EntryScreen({ onDone }: { onDone: () => void }) {
  const t = useT();
  const profile = useStore(profileStore, s => s);
  const [name, setName] = useState(profile.name);
  const [avatar, setAvatar] = useState(profile.avatar);

  const shuffle = () => {
    audio.play('click');
    setAvatar(generateAvatarUrl(`${name || 'uno'}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`));
  };

  const submit = () => {
    const clean = name.trim();
    if (clean.length < 2) {
      audio.play('error');
      showToast(t('nameRequired'), 'warn');
      return;
    }
    audio.play('action');
    saveProfile(clean, avatar);
    onDone();
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-4 sm:p-8 relative">
      <div className="absolute top-4 right-4"><LangToggle /></div>
      <form
        onSubmit={e => { e.preventDefault(); submit(); }}
        className="animate-pop w-full max-w-md rounded-3xl bg-slate-900/90 border border-white/15 p-6 sm:p-8 shadow-2xl"
      >
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center px-5 py-1.5 rounded-full bg-gradient-to-r from-red-600 via-yellow-400 to-emerald-500 text-slate-950 font-display font-extrabold text-3xl shadow-lg mb-3">UNO!</div>
          <h1 className="font-display font-bold text-2xl text-white">{t('appTitle')}</h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">{t('entrySubtitle')}</p>
        </div>

        <div className="flex flex-col items-center mb-5">
          <Avatar src={avatar} name={name || 'Player'} size={96} />
          <button type="button" onClick={shuffle} className="mt-3 flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-emerald-200 border border-white/10 transition">
            <Icon name="refresh-cw" size={14} />
            <span>{t('shuffleAvatar')}</span>
          </button>
        </div>

        <label className="block text-xs font-semibold text-slate-300 mb-1.5" htmlFor="input-player-name">{t('displayNameLabel')}</label>
        <input
          id="input-player-name"
          data-testid="name-input"
          type="text"
          maxLength={18}
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder={t('displayNamePlaceholder')}
          className="w-full px-4 py-3 rounded-2xl bg-slate-950/90 border border-white/15 text-white font-semibold focus:outline-none focus:border-yellow-400 mb-5"
          autoComplete="off"
        />

        <button type="submit" data-testid="enter-table" className="game-btn w-full py-3.5 rounded-2xl bg-gradient-to-r from-yellow-400 to-amber-500 text-slate-950 font-display font-extrabold text-lg shadow-xl flex items-center justify-center gap-2">
          <Icon name="play" size={20} />
          <span>{t('enterTableBtn')}</span>
        </button>
      </form>
    </div>
  );
}
