export interface AvatarPreset {
  id: string;
  name: string;
  initials: string;
  /** Main tint hex used for the avatar tile (dark scheme). */
  tint: string;
  /** Contrast-adjusted tint for the light scheme. */
  tintLight: string;
}

/**
 * Preset anime-inspired avatars (vector tiles in Phase 2).
 * Real artwork can replace the rendering behind PlayerAvatar later;
 * presets are referenced by id everywhere else.
 */
export const AVATAR_PRESETS: readonly AvatarPreset[] = [
  { id: 'astra-01', name: 'Astra', initials: 'AS', tint: '#3B82F6', tintLight: '#2563EB' },
  { id: 'luna-02', name: 'Luna', initials: 'LU', tint: '#AC8AFF', tintLight: '#6D4BD8' },
  { id: 'kenji-03', name: 'Kenji', initials: 'KE', tint: '#39C99A', tintLight: '#128A62' },
  { id: 'sora-04', name: 'Sora', initials: 'SO', tint: '#22D3EE', tintLight: '#0891B2' },
  { id: 'rin-05', name: 'Rin', initials: 'RI', tint: '#E7B454', tintLight: '#9A6B12' },
  { id: 'yuki-06', name: 'Yuki', initials: 'YU', tint: '#7FB2FF', tintLight: '#2164C6' },
];

export function getAvatarPreset(avatarId: string): AvatarPreset {
  return AVATAR_PRESETS.find((preset) => preset.id === avatarId) ?? AVATAR_PRESETS[0];
}
