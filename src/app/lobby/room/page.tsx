'use client';

import { LobbyRoomScreen } from '@/components/screens/LobbyRoomScreen';
import { RequireProfile } from '@/components/screens/RequireProfile';

export default function Page() {
  return <RequireProfile><LobbyRoomScreen /></RequireProfile>;
}
