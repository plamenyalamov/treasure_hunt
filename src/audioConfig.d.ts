export type AudioEntry = {
    key: string;
    path: string;
    loop: boolean;
    description: string;
    vibe: string;
    duration: string;
};

export type AudioSection = Record<string, AudioEntry>;

export const AUDIO_CONFIG: {
    backgroundMusic: AudioSection;
    uiAndMenu: AudioSection;
    gameplayAndExploration: AudioSection;
    cluesAndMap: AudioSection;
    hazardsAndOutcomes: AudioSection;
};

export const AUDIO_REGISTRY: Readonly<Record<string, AudioEntry>>;
export const LEGACY_AUDIO_KEYS: Readonly<Record<string, string>>;
