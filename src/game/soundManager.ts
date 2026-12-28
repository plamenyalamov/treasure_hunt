type MusicSound = Phaser.Sound.WebAudioSound | Phaser.Sound.HTML5AudioSound;
let activeMusic: MusicSound | undefined;
let activeMusicKey: string | undefined;
let musicTransitionId = 0;
let activeFootstep: MusicSound | undefined;
let activeFootstepKey: string | undefined;
const activeSfxSounds = new Set<MusicSound>();

const volumeStorageKey = 'musicVolume';
const lastNonZeroVolumeStorageKey = 'lastNonZeroMusicVolume';
const sfxVolumeStorageKey = 'sfxVolume';
const lastNonZeroSfxVolumeStorageKey = 'lastNonZeroSfxVolume';
const defaultVolume = 0.55;

function readStoredVolume (key: string)
{
    try
    {
        const parsed = Number(window.localStorage.getItem(key));
        return Number.isFinite(parsed) ? Math.min(1, Math.max(0, parsed)) : undefined;
    }
    catch
    {
        return undefined;
    }
}

export function getMusicVolume ()
{
    return readStoredVolume(volumeStorageKey) ?? defaultVolume;
}

export function getSfxVolume ()
{
    return readStoredVolume(sfxVolumeStorageKey) ?? defaultVolume;
}

export function getLastNonZeroSfxVolume ()
{
    const current = getSfxVolume();
    return readStoredVolume(lastNonZeroSfxVolumeStorageKey) ??
        (current > 0 ? current : defaultVolume);
}

export function setSfxVolume (volume: number)
{
    const normalized = Math.min(1, Math.max(0, volume));
    try
    {
        window.localStorage.setItem(sfxVolumeStorageKey, String(normalized));
        if (normalized > 0)
        {
            window.localStorage.setItem(lastNonZeroSfxVolumeStorageKey, String(normalized));
        }
    }
    catch
    {
        // The active SFX channel can still be updated for this session.
    }
    activeFootstep?.setVolume(normalized);
    activeSfxSounds.forEach(sound =>
    {
        try
        {
            sound.setVolume(normalized);
        }
        catch
        {
            activeSfxSounds.delete(sound);
        }
    });
}

export function toggleSfxMute ()
{
    if (getSfxVolume() > 0)
    {
        setSfxVolume(0);
        return false;
    }
    setSfxVolume(getLastNonZeroSfxVolume());
    return true;
}

export function getLastNonZeroMusicVolume ()
{
    const current = getMusicVolume();
    return readStoredVolume(lastNonZeroVolumeStorageKey) ?? (current > 0 ? current : defaultVolume);
}

export function setMusicVolume (volume: number)
{
    const normalized = Math.min(1, Math.max(0, volume));
    try
    {
        window.localStorage.setItem(volumeStorageKey, String(normalized));
        if (normalized > 0)
        {
            window.localStorage.setItem(lastNonZeroVolumeStorageKey, String(normalized));
        }
    }
    catch
    {
        // The active channel can still be updated for this session.
    }
    activeMusic?.setVolume(normalized);
}

export function toggleMusicMute ()
{
    if (getMusicVolume() > 0)
    {
        setMusicVolume(0);
        return false;
    }
    setMusicVolume(getLastNonZeroMusicVolume());
    return true;
}

export function playSceneMusic (
    scene: Phaser.Scene,
    scope: 'menu' | 'ingame',
    christmas = false
)
{
    const transitionId = ++musicTransitionId;
    const entry = scope === 'menu'
        ? christmas
            ? AUDIO_CONFIG.backgroundMusic.MENU_MUSIC_CHRISTMAS
            : AUDIO_CONFIG.backgroundMusic.MENU_MUSIC
        : christmas
            ? AUDIO_CONFIG.backgroundMusic.INGAME_MUSIC_CHRISTMAS
            : AUDIO_CONFIG.backgroundMusic.INGAME_MUSIC;
    if (transitionId !== musicTransitionId || !scene.cache.audio.exists(entry.key))
    {
        stopSceneMusic(false);
        return;
    }
    if (activeMusicKey === entry.key && activeMusic?.isPlaying)
    {
        activeMusic.setVolume(getMusicVolume());
        return;
    }

    stopSceneMusic(false);
    const currentTransitionId = musicTransitionId;
    if (currentTransitionId !== transitionId)
    {
        return;
    }

    try
    {
        const sound = (scene.sound.get(entry.key) || scene.sound.add(entry.key, {
            loop: entry.loop,
            volume: getMusicVolume()
        })) as MusicSound;
        sound.setVolume(getMusicVolume());
        if (!sound.isPlaying)
        {
            sound.play();
        }
        activeMusic = sound;
        activeMusicKey = entry.key;
    }
    catch
    {
        stopSceneMusic(false);
    }
}

export function stopSceneMusic (invalidateTransition = true)
{
    if (invalidateTransition) musicTransitionId++;
    if (!activeMusic)
    {
        activeMusicKey = undefined;
        return;
    }
    try
    {
        activeMusic.stop();
    }
    catch
    {
        // Audio may already have been disposed by Phaser during scene shutdown.
    }
    activeMusic = undefined;
    activeMusicKey = undefined;
}

export function playLoopingSfx (
    scene: Phaser.Scene,
    slot: string
)
{
    const resolvedKey = LEGACY_AUDIO_KEYS[slot] || slot;
    const entry = AUDIO_REGISTRY[resolvedKey];
    if (!entry || !scene.cache.audio.exists(entry.key))
    {
        stopLoopingSfx();
        return;
    }

    if (activeFootstep && activeFootstepKey === entry.key && activeFootstep.isPlaying)
    {
        return;
    }

    stopLoopingSfx();
    const sound = (scene.sound.get(entry.key) || scene.sound.add(entry.key, {
        loop: true
    })) as MusicSound;
    sound.setVolume(getSfxVolume());
    sound.setSeek(0);
    sound.play({ loop: true });
    activeFootstep = sound;
    activeFootstepKey = entry.key;
}

export function stopLoopingSfx ()
{
    if (!activeFootstep) return;
    activeFootstep.setSeek(0);
    activeFootstep.stop();
    activeFootstep = undefined;
    activeFootstepKey = undefined;
}

export function playOptionalSound (
    scene: Phaser.Scene,
    key: string,
    loop = false
)
{
    const resolvedKey = LEGACY_AUDIO_KEYS[key] || key;
    const entry = AUDIO_REGISTRY[resolvedKey];
    if (!entry || !scene.cache.audio.exists(entry.key))
    {
        return;
    }

    const existing = scene.sound.get(entry.key);
    if (existing)
    {
        const sound = existing as MusicSound;
        sound.setVolume(getSfxVolume());
        activeSfxSounds.add(sound);
        if (!existing.isPlaying)
        {
            existing.play();
        }
        return;
    }

    scene.sound.play(entry.key, {
        loop: entry.loop || loop,
        volume: getSfxVolume()
    });
    const created = scene.sound.get(entry.key) as MusicSound | undefined;
    if (created)
    {
        created.setVolume(getSfxVolume());
        activeSfxSounds.add(created);
    }
}
import { AUDIO_CONFIG, AUDIO_REGISTRY, LEGACY_AUDIO_KEYS } from '../audioConfig';

