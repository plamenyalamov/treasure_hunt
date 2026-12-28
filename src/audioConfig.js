/**
 * Treasure Hunt V 1.0 audio registry.
 *
 * Keep every path relative to the public site root. The loader checks each
 * file before requesting it, so optional MP3s may remain absent.
 *
 * Entry shape:
 * - key: Phaser cache key
 * - path: public-relative MP3 path
 * - loop: whether the source should repeat
 * - description: where/when the source plays
 * - vibe: suggested composition style
 * - duration: suggested duration in seconds
 */

export const AUDIO_CONFIG = Object.freeze({
    // Background music - one channel is active at a time.
    backgroundMusic: Object.freeze({
        MENU_MUSIC: {
            key: 'music_menu',
            path: 'assets/sounds/music_menu.mp3',
            loop: true,
            description: 'Main Menu and Pre-Game / Multiplayer lobby scenes.',
            vibe: 'Warm, mysterious jungle-adventure theme.',
            duration: '60-90 seconds'
        },
        MENU_MUSIC_CHRISTMAS: {
            key: 'music_menu_christmas',
            path: 'assets/sounds/music_menu_christmas.mp3',
            loop: true,
            description: 'Optional Christmas variant for Main Menu and Pre-Game.',
            vibe: 'Festive, playful, lightly magical.',
            duration: '60-90 seconds'
        },
        INGAME_MUSIC: {
            key: 'music_ingame',
            path: 'assets/sounds/music_ingame.mp3',
            loop: true,
            description: 'Active Jungle-mode gameplay only.',
            vibe: 'Exploration pulse with subtle tension.',
            duration: '90-120 seconds'
        },
        INGAME_MUSIC_CHRISTMAS: {
            key: 'music_ingame_christmas',
            path: 'assets/sounds/music_ingame_christmas.mp3',
            loop: true,
            description: 'Optional Christmas variant during active gameplay.',
            vibe: 'Festive expedition with gentle winter sparkle.',
            duration: '90-120 seconds'
        }
    }),

    // Interface sounds - short, crisp, and responsive.
    uiAndMenu: Object.freeze({
        UI_CLICK: {
            key: 'ui_click',
            path: 'assets/sounds/sfx_ui_click.mp3',
            loop: false,
            description: 'Button click or touch tap.',
            vibe: 'Short soft click.',
            duration: '0.10-0.20 seconds'
        },
        UI_HOVER: {
            key: 'ui_hover',
            path: 'assets/sounds/sfx_ui_hover.mp3',
            loop: false,
            description: 'Subtle PC pointer hover.',
            vibe: 'Quiet airy tick.',
            duration: '0.05-0.12 seconds'
        },
        THEME_TOGGLE: {
            key: 'theme_toggle',
            path: 'assets/sounds/sfx_theme_toggle.mp3',
            loop: false,
            description: 'Switching between Christmas and Jungle mode.',
            vibe: 'Brief magical shimmer / foliage rustle.',
            duration: '0.25-0.55 seconds'
        },
        MODAL_OPEN: {
            key: 'modal_open',
            path: 'assets/sounds/sfx_modal_open.mp3',
            loop: false,
            description: 'Opening Settings, Clue/Map, or another dialog.',
            vibe: 'Soft reveal with light texture.',
            duration: '0.20-0.45 seconds'
        },
        MODAL_CLOSE: {
            key: 'modal_close',
            path: 'assets/sounds/sfx_modal_close.mp3',
            loop: false,
            description: 'Closing Settings, Clue/Map, or another dialog.',
            vibe: 'Soft descending confirmation.',
            duration: '0.20-0.45 seconds'
        }
    }),

    // Movement and world interactions.
    gameplayAndExploration: Object.freeze({
        FOOTSTEP_GRASS: {
            key: 'footstep_grass',
            path: 'assets/sounds/sfx_footstep_grass.mp3',
            loop: false,
            description: 'Player walking in Jungle mode.',
            vibe: 'Light grass / dirt footfalls.',
            duration: '0.15-0.30 seconds'
        },
        FOOTSTEP_SNOW: {
            key: 'footstep_snow',
            path: 'assets/sounds/sfx_footstep_snow.mp3',
            loop: false,
            description: 'Player walking in Christmas mode.',
            vibe: 'Soft crunching snow.',
            duration: '0.15-0.30 seconds'
        },
        PORTAL_ENTER: {
            key: 'portal_enter',
            path: 'assets/sounds/sfx_portal_enter.mp3',
            loop: false,
            description: 'Entering a sub-area or teleport landmark.',
            vibe: 'Rising mystical energy.',
            duration: '0.50-0.90 seconds'
        },
        PORTAL_EXIT: {
            key: 'portal_exit',
            path: 'assets/sounds/sfx_portal_exit.mp3',
            loop: false,
            description: 'Returning from a sub-area to the main map.',
            vibe: 'Gentle descending portal energy.',
            duration: '0.50-0.90 seconds'
        },
        COIN_COLLECT: {
            key: 'coin_collect',
            path: 'assets/sounds/sfx_coin.mp3',
            loop: false,
            description: 'Collecting a coin.',
            vibe: 'Bright metallic chime.',
            duration: '0.25-0.45 seconds'
        },
        GEM_COLLECT: {
            key: 'gem_collect',
            path: 'assets/sounds/sfx_gem.mp3',
            loop: false,
            description: 'Collecting a colored gem.',
            vibe: 'Sparkling crystal chime; pitch may vary by gem.',
            duration: '0.35-0.65 seconds'
        }
    }),

    // Clue, mini-game, and map progression.
    cluesAndMap: Object.freeze({
        CLUE_LOCKED_INTERACT: {
            key: 'clue_locked_interact',
            path: 'assets/sounds/sfx_clue_locked.mp3',
            loop: false,
            description: 'Interacting with a locked clue.',
            vibe: 'Mechanical lock / muted rattle.',
            duration: '0.25-0.50 seconds'
        },
        MINIGAME_SUCCESS: {
            key: 'minigame_success',
            path: 'assets/sounds/sfx_minigame_success.mp3',
            loop: false,
            description: 'Completing a clue unlock mini-game.',
            vibe: 'Upward success chord.',
            duration: '0.50-0.90 seconds'
        },
        MINIGAME_FAIL: {
            key: 'minigame_fail',
            path: 'assets/sounds/sfx_minigame_fail.mp3',
            loop: false,
            description: 'Failing or canceling a mini-game attempt.',
            vibe: 'Soft low feedback; never harsh.',
            duration: '0.25-0.55 seconds'
        },
        CLUE_COLLECT_FLY: {
            key: 'clue_collect_fly',
            path: 'assets/sounds/sfx_clue_fly.mp3',
            loop: false,
            description: 'The unlocked clue flies into the inventory tracker.',
            vibe: 'Rising swoosh with a small sparkle.',
            duration: '0.45-0.80 seconds'
        },
        MAP_UNLOCK_COINS: {
            key: 'map_unlock_coins',
            path: 'assets/sounds/sfx_map_unlock.mp3',
            loop: false,
            description: 'Spending coins to unlock/reveal the map.',
            vibe: 'Coin cascade plus map unfurl.',
            duration: '0.60-1.00 seconds'
        }
    }),

    // Hazards and run outcomes.
    hazardsAndOutcomes: Object.freeze({
        TRAP_HIT: {
            key: 'trap_hit',
            path: 'assets/sounds/sfx_trap_hit.mp3',
            loop: false,
            description: 'Losing a life to a trap.',
            vibe: 'Impact with a short warning sting.',
            duration: '0.35-0.65 seconds'
        },
        VICTORY: {
            key: 'victory',
            path: 'assets/sounds/sfx_victory.mp3',
            loop: false,
            description: 'Finding the final treasure or giant Christmas present.',
            vibe: 'Bright heroic reward fanfare.',
            duration: '1.50-3.00 seconds'
        },
        GAME_OVER: {
            key: 'game_over',
            path: 'assets/sounds/sfx_game_over.mp3',
            loop: false,
            description: 'Running out of lives.',
            vibe: 'Low, subdued defeat cue.',
            duration: '1.00-2.00 seconds'
        }
    })
});

export const AUDIO_REGISTRY = Object.freeze(
    Object.fromEntries(
        Object.values(AUDIO_CONFIG).flatMap(section =>
            Object.entries(section).flatMap(([slot, entry]) =>
                [[slot, entry], [entry.key, entry]]
            )
        )
    )
);

// Compatibility aliases keep existing hooks working while the registry remains
// the source of truth for paths and cache keys.
export const LEGACY_AUDIO_KEYS = Object.freeze({
    ui_click: 'ui_click',
    footstep: 'footstep_grass',
    clue_pickup: 'clue_collect_fly',
    map_open: 'modal_open',
    trap_hit: 'trap_hit',
    player_death: 'game_over',
    victory: 'victory',
    bg_jungle: 'music_ingame',
    hard_enter: 'portal_enter',
    hard_trap_hit: 'trap_hit',
    hard_ambient: 'music_ingame',
    xmas_ambient: 'music_ingame_christmas',
    xmas_gift_open: 'victory'
});
