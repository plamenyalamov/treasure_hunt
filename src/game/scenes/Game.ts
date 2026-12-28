import { EventBus } from '../EventBus';
import * as Phaser from 'phaser';
import { localizeServerMessage, t } from '../i18n';
import { createGameHudControls, GameHudControls } from '../gameHud';
import {
    playLoopingSfx,
    playOptionalSound,
    playSceneMusic,
    stopLoopingSfx,
    stopSceneMusic
} from '../soundManager';
import { applyTheme, getTheme } from '../theme';
import { detectDeviceMode } from '../deviceMode';
import {
    animateInventoryPickup,
    createEconomyWidget,
    EconomyWidget,
    GemKind,
    loadRunEconomy,
    openSequenceMiniGame,
    saveRunEconomy
} from '../progression';
import {
    createLeaveConfirmationModal,
    createSettingsModal,
    ModalController,
    SettingsModal
} from '../settingsModal';

type ClueSite = {
    position: { x: number; y: number };
    riddle: string;
    riddleKey?: 'game.clueRiver' | 'game.clueTracks' | 'game.cluePlane' |
        'game.clueBrokenBridge' | 'game.clueTwinBridge' | 'game.clueVillage' |
        'game.hardClue' | 'game.additionalClue';
    riddleIndex?: number;
};

type MultiplayerMatch = {
    roomId: string;
    seed: number;
    slot: number;
};

type MultiplayerMessage = {
    type: string;
    slot?: number;
    username?: string;
    hintsFound?: number;
    x?: number;
    y?: number;
    text?: string;
    timestamp?: string;
    summary?: string;
    character?: 'male' | 'female';
    coins?: number;
    gems?: number;
    mapUnlocked?: boolean;
    instance?: 'main' | 'interior';
};

function withSeededRandom<T> (seed: number, callback: () => T): T
{
    const originalRandom = Math.random;
    let state = seed >>> 0;
    Math.random = () =>
    {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };

    try
    {
        return callback();
    }
    finally
    {
        Math.random = originalRandom;
    }
}

export class Game extends Phaser.Scene
{
    mapWidth = 3072;
    mapHeight = 2304;
    riverWidth = 190;
    riverPhase = 0;
    riverPhase2 = 0;
    bridges: Array<{ x: number; y: number }> = [];
    featurePositions: Array<{ x: number; y: number; radius: number }> = [];
    planePosition = { x: 0, y: 0 };
    portPosition = { x: 0, y: 0 };
    villagePosition = { x: 0, y: 0 };
    playerStart = { x: 480, y: 1900 };
    totalHints = 3;
    deviceMode: 'pc' | 'mobile' = 'pc';
    camera: Phaser.Cameras.Scene2D.Camera;
    player!: Phaser.Physics.Arcade.Sprite;
    cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
    moveKeys!: {
        W: Phaser.Input.Keyboard.Key;
        A: Phaser.Input.Keyboard.Key;
        S: Phaser.Input.Keyboard.Key;
        D: Phaser.Input.Keyboard.Key;
    };
    interactKey!: Phaser.Input.Keyboard.Key;
    collectibles!: Phaser.Physics.Arcade.StaticGroup;
    obstacles!: Phaser.Physics.Arcade.StaticGroup;
    traps!: Phaser.Physics.Arcade.StaticGroup;
    hintsFound = 0;
    clueSites: ClueSite[] = [];
    clueRoute: ClueSite[] = [];
    hintPositions: Array<{ x: number; y: number }> = [];
    finalTreasurePosition = { x: 0, y: 0 };
    gameStarted = false;
    gameComplete = false;
    hintCounter!: Phaser.GameObjects.Text;
    hintStatus!: Phaser.GameObjects.Text;
    livesText!: Phaser.GameObjects.Text;
    modeText!: Phaser.GameObjects.Text;
    startOverlay?: Phaser.GameObjects.Container;
    overlayBackdrop?: Phaser.GameObjects.Rectangle;
    hudBackground!: Phaser.GameObjects.Rectangle;
    controlsHint!: Phaser.GameObjects.Text;
    completionPanel?: Phaser.GameObjects.Container;
    interactionPrompt!: Phaser.GameObjects.Text;
    nearbyCollectible?: Phaser.Physics.Arcade.Sprite;
    joystickBase?: Phaser.GameObjects.Arc;
    joystickThumb?: Phaser.GameObjects.Arc;
    actionButton?: Phaser.GameObjects.Container;
    gameHud?: GameHudControls;
    economyWidget?: EconomyWidget;
    settingsModal?: SettingsModal;
    leaveModal?: ModalController;
    gameModalOpen = false;
    portraitOverlay?: Phaser.GameObjects.Container;
    portraitBackdrop?: Phaser.GameObjects.Rectangle;
    portraitFrame?: Phaser.GameObjects.Rectangle;
    portraitPrompt?: Phaser.GameObjects.Text;
    joystickRadius = 60;
    joystickVector = { x: 0, y: 0 };
    joystickPointerId: number | null = null;
    portraitMode = false;
    isMultiplayer = false;
    multiplayerMatch?: MultiplayerMatch;
    multiplayerSocket?: WebSocket;
    multiplayerUsername = '';
    remotePlayers = new Map<number, {
        sprite: Phaser.GameObjects.Sprite;
        label: Phaser.GameObjects.Text;
        username: string;
        hintsFound: number;
        character: 'male' | 'female';
        instance: 'main' | 'interior';
    }>();
    networkChat: string[] = [];
    networkChatMessages?: Phaser.GameObjects.DOMElement;
    chatMessagesElement?: HTMLDivElement;
    networkChatPanel?: Phaser.GameObjects.Rectangle;
    networkChatInput?: Phaser.GameObjects.DOMElement;
    chatInputElement?: HTMLInputElement;
    chatTyping = false;
    chatOutsidePointerHandler?: (event: PointerEvent) => void;
    networkMessageHandler?: (event: MessageEvent<string>) => void;
    lastPositionSentAt = 0;
    victoryUsername?: string;
    victoryPanel?: Phaser.GameObjects.Container;
    victoryModal?: HTMLDivElement;
    lives = 5;
    difficulty: 'easy' | 'normal' | 'hard' = 'normal';
    christmasMode = false;
    invulnerable = false;
    waypointOverlay?: Phaser.GameObjects.Container;
    mapOverlay?: Phaser.GameObjects.Container;
    mapCloseButton?: HTMLButtonElement;
    mapOverlayOpen = false;
    clueOverlay?: Phaser.GameObjects.Container;
    clueCloseButton?: HTMLButtonElement;
    clueOverlayOpen = false;
    clueOverlayTitle?: Phaser.GameObjects.Text;
    clueOverlayText?: Phaser.GameObjects.Text;
    clueMapLockText?: Phaser.GameObjects.Text;
    mapOverlayLockText?: Phaser.GameObjects.Text;
    mapUnlockButton?: HTMLButtonElement;
    clueMiniGameOverlay?: HTMLDivElement;
    gameOverOverlay?: HTMLDivElement;
    playerFacing = 0;
    lastFootstepAt = 0;
    themeChangeHandler?: (event: Event) => void;
    coins = 0;
    gemCounts: Record<GemKind, number> = { red: 0, blue: 0, emerald: 0, amber: 0 };
    gemCollected = 0;
    gemTarget = 10;
    mapUnlocked = false;
    mapUnlockCost = 10;
    interiorActive = false;
    mainMapPosition = { x: 0, y: 0 };
    portalPosition = { x: 0, y: 0 };
    interiorStart = { x: 0, y: 0 };
    interiorExitPosition = { x: 0, y: 0 };

    constructor ()
    {
        super('Game');
    }

    create ()
    {
        applyTheme(getTheme());
        stopSceneMusic();
        this.christmasMode = getTheme() === 'christmas';
        this.isMultiplayer = this.registry.get('gameMode') === 'multi';
        this.multiplayerMatch = this.isMultiplayer
            ? this.registry.get('multiplayerMatch') as MultiplayerMatch
            : undefined;
        this.multiplayerSocket = this.isMultiplayer
            ? this.registry.get('multiplayerSocket') as WebSocket
            : undefined;
        this.multiplayerUsername = this.isMultiplayer
            ? this.registry.get('multiplayerUsername') as string
            : '';
        if (this.isMultiplayer)
        {
            this.mapWidth = 4608;
            this.mapHeight = 3456;
            this.riverWidth = 250;
            this.playerStart = { x: this.mapWidth / 2, y: this.mapHeight * 0.86 };
        }
        else
        {
            this.difficulty = this.registry.get('difficulty') === 'easy' ||
                this.registry.get('difficulty') === 'hard'
                ? this.registry.get('difficulty')
                : 'normal';
            if (this.difficulty === 'easy')
            {
                this.mapWidth = 3456;
                this.mapHeight = 2592;
                this.riverWidth = 190;
                this.totalHints = 4;
                this.lives = 5;
                this.gemTarget = 5;
            }
            else if (this.difficulty === 'hard')
            {
                this.mapWidth = 4608;
                this.mapHeight = 3456;
                this.riverWidth = 0;
                this.totalHints = 12;
                this.lives = 2;
                this.gemTarget = 25;
            }
            else
            {
                this.mapWidth = 3840;
                this.mapHeight = 2880;
                this.riverWidth = 190;
                this.totalHints = 7;
                this.lives = 3;
                this.gemTarget = 10;
            }
            this.playerStart = { x: 480, y: 1900 };
        }
        this.hintsFound = 0;
        this.coins = 0;
        this.gemCounts = { red: 0, blue: 0, emerald: 0, amber: 0 };
        this.gemCollected = 0;
        this.mapUnlocked = false;
        this.interiorActive = false;
        if (!this.isMultiplayer)
        {
            const economy = loadRunEconomy();
            this.coins = economy.coins;
            this.mapUnlocked = economy.mapUnlocked;
        }
        if (this.isMultiplayer) this.lives = 5;
        this.invulnerable = false;
        this.remotePlayers.clear();
        this.networkChat = [];
        this.victoryPanel = undefined;
        this.deviceMode = detectDeviceMode();
        this.registry.set('deviceMode', this.deviceMode);
        this.registry.set('isMobileMode', this.deviceMode === 'mobile');
        this.gameStarted = false;
        this.gameComplete = false;
        this.camera = this.cameras.main;
        this.themeChangeHandler = event =>
        {
            const theme = (event as CustomEvent<{ theme?: string }>).detail?.theme;
            if (theme !== 'christmas' && theme !== 'jungle') return;
            this.christmasMode = theme === 'christmas';
            playSceneMusic(this, 'ingame', this.christmasMode);
        };
        window.addEventListener('treasurehunt-theme-change', this.themeChangeHandler);
        this.camera.setBackgroundColor(0x3d6b4a);

        this.physics.world.setBounds(0, 0, this.mapWidth, this.mapHeight);
        this.createTextures();
        if (this.isMultiplayer && this.multiplayerMatch)
        {
            withSeededRandom(this.multiplayerMatch.seed, () =>
            {
                this.createMap();
                this.createObstacles();
            });
        }
        else
        {
            this.createMap();
            this.createObstacles();
        }
        this.createHints();
        this.createTraps();
        this.createPlayer();
        this.createHud();
        this.economyWidget = createEconomyWidget();
        this.refreshEconomyWidget();
        playOptionalSound(this, 'MAP_UNLOCK_COINS');
        playSceneMusic(this, 'ingame', this.christmasMode);
        if (this.difficulty === 'hard') playOptionalSound(this, 'hard_enter');
        if (this.isMultiplayer)
        {
            this.gameStarted = true;
            this.createMultiplayerChat();
            this.attachMultiplayerSocket();
        }
        else
        {
            this.createStartOverlay();
        }
        this.createDeviceControls();
        this.applyStartOverlayMode();
        this.gameHud = createGameHudControls(
            () => this.openLeaveConfirmation(),
            () => this.openGameSettings(),
            () => this.openMapOverlay(true),
            () => this.toggleClueOverlay()
        );
        this.layoutUi(this.scale.width, this.scale.height);
        this.scale.on('resize', this.handleResize, this);
        this.events.once('shutdown', () =>
        {
            stopSceneMusic();
            stopLoopingSfx();
            if (this.themeChangeHandler)
            {
                window.removeEventListener('treasurehunt-theme-change', this.themeChangeHandler);
                this.themeChangeHandler = undefined;
            }
            this.scale.off('resize', this.handleResize, this);
            this.input.off('pointerdown', this.handleTouchPointerDown, this);
            this.input.off('pointermove', this.handleTouchPointerMove, this);
            this.input.off('pointerup', this.handleTouchPointerUp, this);
            this.input.off('pointerupoutside', this.handleTouchPointerUp, this);
            this.input.keyboard!.off('keydown', this.handleChatHotkey, this);
            this.input.keyboard!.off('keydown', this.handleMapHotkey, this);
            this.input.keyboard!.off('keydown', this.handleClueHotkey, this);
            window.removeEventListener('keydown', this.handleEscapeKey);
            window.removeEventListener('orientationchange', this.handleWindowOrientation);
            this.settingsModal?.close();
            this.leaveModal?.close();
            this.gameHud?.destroy();
            this.gameHud = undefined;
            this.economyWidget?.destroy();
            this.economyWidget = undefined;
            this.clueMiniGameOverlay?.remove();
            this.mapUnlockButton?.remove();
            this.multiplayerSocket?.removeEventListener('message', this.networkMessageHandler!);
            this.multiplayerSocket?.close();
            if (this.chatOutsidePointerHandler)
            {
                document.removeEventListener('pointerdown', this.chatOutsidePointerHandler);
            }
            this.networkChatInput?.destroy();
            this.mapCloseButton?.remove();
            this.clueCloseButton?.remove();
            this.gameOverOverlay?.remove();
            this.victoryModal?.remove();
            this.registry.set('multiplayerSocket', null);
        });

        this.physics.add.collider(this.player, this.obstacles);
        this.physics.add.overlap(this.player, this.traps, this.hitTrap, undefined, this);

        this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
        this.cameras.main.setBounds(0, 0, this.mapWidth, this.mapHeight);
        this.cameras.main.setZoom(1);

        this.cursors = this.input.keyboard!.createCursorKeys();
        this.moveKeys = this.input.keyboard!.addKeys({
            W: Phaser.Input.Keyboard.KeyCodes.W,
            A: Phaser.Input.Keyboard.KeyCodes.A,
            S: Phaser.Input.Keyboard.KeyCodes.S,
            D: Phaser.Input.Keyboard.KeyCodes.D
        }) as typeof this.moveKeys;
        this.interactKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.E);

        if (this.deviceMode === 'mobile')
        {
            this.input.on('pointerdown', this.handleTouchPointerDown, this);
            this.input.on('pointermove', this.handleTouchPointerMove, this);
            this.input.on('pointerup', this.handleTouchPointerUp, this);
            this.input.on('pointerupoutside', this.handleTouchPointerUp, this);
        }

        this.input.keyboard!.on('keydown', this.handleStartKey, this);
        this.input.keyboard!.on('keydown', this.handleChatHotkey, this);
        this.input.keyboard!.on('keydown', this.handleMapHotkey, this);
        this.input.keyboard!.on('keydown', this.handleClueHotkey, this);
        window.addEventListener('keydown', this.handleEscapeKey);
        window.addEventListener('orientationchange', this.handleWindowOrientation);

        EventBus.emit('current-scene-ready', this);
    }

    createTextures ()
    {
        this.createExplorerTexture('explorer-male', 'male');
        this.createExplorerTexture('explorer-female', 'female');
        if (this.christmasMode)
        {
            this.createChristmasTextures();
            this.createProgressionTextures();
            return;
        }
        ['treasure', 'final-treasure', 'tree', 'rock', 'crashed-plane',
            'port', 'village-house', 'spike-trap', 'blade-trap', 'vine-trap'
        ].forEach(key =>
        {
            if (this.textures.exists(key)) this.textures.remove(key);
        });
        this.createTrapTexture('spike-trap', 'spike');
        this.createTrapTexture('blade-trap', 'blade');
        this.createTrapTexture('vine-trap', 'vine');

        if (!this.textures.exists('treasure'))
        {
            const treasure = this.add.graphics();
            treasure.fillStyle(0x80602f);
            treasure.fillRect(5, 10, 22, 16);
            treasure.fillStyle(0xe1bb66);
            treasure.fillRect(7, 7, 18, 17);
            treasure.fillStyle(0xffd978);
            treasure.fillRect(11, 11, 10, 7);
            treasure.fillStyle(0x4c3920);
            treasure.fillRect(14, 11, 4, 7);
            treasure.generateTexture('treasure', 32, 32);
            treasure.destroy();
        }

        if (!this.textures.exists('final-treasure'))
        {
            const treasure = this.add.graphics();
            treasure.fillStyle(0x4c3920);
            treasure.fillRect(4, 24, 56, 35);
            treasure.fillStyle(0xe1bb66);
            treasure.fillRect(8, 20, 48, 34);
            treasure.fillStyle(0xffd978);
            treasure.fillRect(8, 20, 48, 10);
            treasure.fillStyle(0xb68135);
            treasure.fillRect(8, 33, 48, 5);
            treasure.fillStyle(0x69451f);
            treasure.fillRect(29, 31, 7, 17);
            treasure.fillStyle(0xffe6a0);
            treasure.fillCircle(32, 39, 3);
            treasure.generateTexture('final-treasure', 64, 64);
            treasure.destroy();
        }

        if (!this.textures.exists('tree'))
        {
            const tree = this.add.graphics();
            tree.fillStyle(0x4d3827);
            tree.fillRect(22, 34, 12, 22);
            tree.fillStyle(0x1f4a35);
            tree.fillCircle(28, 24, 18);
            tree.fillStyle(0x356b48);
            tree.fillCircle(19, 29, 10);
            tree.fillCircle(38, 29, 9);
            tree.generateTexture('tree', 56, 56);
            tree.destroy();
        }

        if (!this.textures.exists('rock'))
        {
            const rock = this.add.graphics();
            rock.fillStyle(0x687268);
            rock.fillTriangle(8, 36, 24, 12, 40, 36);
            rock.fillStyle(0x879087);
            rock.fillTriangle(24, 12, 40, 36, 31, 36);
            rock.generateTexture('rock', 48, 48);
            rock.destroy();
        }

        if (!this.textures.exists('crashed-plane'))
        {
            const ruin = this.add.graphics();
            ruin.fillStyle(0x5f6658, 1);
            ruin.fillRect(18, 20, 84, 84);
            ruin.fillStyle(0x828574, 1);
            ruin.fillRect(28, 14, 64, 96);
            ruin.fillStyle(0x3f5145, 1);
            ruin.fillRect(40, 34, 40, 76);
            ruin.fillStyle(0x9f9b7e, 1);
            ruin.fillTriangle(22, 22, 60, 4, 98, 22);
            ruin.fillStyle(0x3f7042, 1);
            ruin.fillCircle(27, 28, 18);
            ruin.fillCircle(96, 87, 22);
            ruin.generateTexture('crashed-plane', 120, 120);
            ruin.destroy();
        }

        if (!this.textures.exists('port'))
        {
            const gate = this.add.graphics();
            gate.fillStyle(0x5d6456, 1);
            gate.fillRect(14, 32, 100, 82);
            gate.fillStyle(0x898a72, 1);
            gate.fillRect(24, 20, 80, 94);
            gate.fillStyle(0x263d31, 1);
            gate.fillRect(43, 46, 42, 68);
            gate.fillStyle(0x9d9b7d, 1);
            gate.fillTriangle(18, 26, 64, 2, 110, 26);
            gate.fillStyle(0x4f7f47, 1);
            gate.fillCircle(22, 42, 18);
            gate.fillCircle(105, 91, 20);
            gate.generateTexture('port', 128, 120);
            gate.destroy();
        }

        if (!this.textures.exists('village-house'))
        {
            const pillar = this.add.graphics();
            pillar.fillStyle(0x6d725f, 1);
            pillar.fillRect(19, 12, 26, 45);
            pillar.fillStyle(0x96927a, 1);
            pillar.fillRect(12, 7, 40, 10);
            pillar.fillRect(12, 54, 40, 8);
            pillar.fillStyle(0x3f7042, 1);
            pillar.fillCircle(17, 18, 12);
            pillar.fillCircle(46, 42, 14);
            pillar.generateTexture('village-house', 64, 64);
            pillar.destroy();
        }

        [
            'treasure', 'final-treasure', 'tree', 'rock',
            'crashed-plane', 'port', 'village-house'
        ].forEach(key =>
        {
            if (this.textures.exists(key))
            {
                this.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
            }
        });
        this.createProgressionTextures();
    }

    createProgressionTextures ()
    {
        ['locked-clue', 'coin', 'portal', 'gem-red', 'gem-blue', 'gem-emerald', 'gem-amber']
            .forEach(key =>
            {
                if (this.textures.exists(key)) this.textures.remove(key);
            });

        const locked = this.add.graphics();
        locked.fillStyle(0x3a2e22);
        locked.fillRoundedRect(4, 10, 24, 18, 4);
        locked.lineStyle(4, 0xe0b75d);
        locked.beginPath();
        locked.arc(16, 10, 8, Math.PI, 0);
        locked.strokePath();
        locked.fillStyle(0xe0b75d);
        locked.fillCircle(16, 19, 3);
        locked.generateTexture('locked-clue', 32, 32);
        locked.destroy();

        const coin = this.add.graphics();
        coin.fillStyle(0xb97925);
        coin.fillCircle(16, 16, 13);
        coin.fillStyle(0xffdf73);
        coin.fillCircle(16, 16, 9);
        coin.lineStyle(2, 0xb97925);
        coin.lineBetween(16, 8, 16, 24);
        coin.generateTexture('coin', 32, 32);
        coin.destroy();

        const portal = this.add.graphics();
        portal.fillStyle(0x1d3a35);
        portal.fillCircle(32, 32, 29);
        portal.fillStyle(0x6fdbca, 0.78);
        portal.fillCircle(32, 32, 21);
        portal.fillStyle(0xd8fff7, 0.58);
        portal.fillCircle(32, 32, 11);
        portal.generateTexture('portal', 64, 64);
        portal.destroy();

        const gemColors: Array<[GemKind, number]> = [
            ['red', 0xd94b45],
            ['blue', 0x3d80d9],
            ['emerald', 0x32b06c],
            ['amber', 0xd79a35]
        ];
        gemColors.forEach(([kind, color]) =>
        {
            const gem = this.add.graphics();
            gem.fillStyle(0x172a25);
            gem.fillCircle(16, 16, 13);
            gem.fillStyle(color);
            gem.fillTriangle(16, 3, 27, 10, 16, 25);
            gem.fillTriangle(16, 3, 16, 25, 5, 10);
            gem.fillTriangle(5, 10, 16, 25, 9, 25);
            gem.fillTriangle(27, 10, 23, 25, 16, 25);
            gem.fillStyle(0xffffff, 0.48);
            gem.fillTriangle(16, 5, 20, 11, 13, 11);
            gem.generateTexture(`gem-${kind}`, 32, 32);
            gem.destroy();
        });
    }

    createChristmasTextures ()
    {
        ['treasure', 'final-treasure', 'tree', 'rock', 'crashed-plane',
            'port', 'village-house', 'spike-trap', 'blade-trap', 'vine-trap'
        ].forEach(key =>
        {
            if (this.textures.exists(key)) this.textures.remove(key);
        });

        const clue = this.add.graphics();
        clue.fillStyle(0xf7f1df);
        clue.fillRect(4, 7, 24, 18);
        clue.fillStyle(0xb72f37);
        clue.fillTriangle(4, 7, 16, 16, 28, 7);
        clue.fillStyle(0xe3b55c);
        clue.fillCircle(16, 16, 3);
        clue.generateTexture('treasure', 32, 32);
        clue.destroy();

        const gift = this.add.graphics();
        gift.fillStyle(0xb72f37);
        gift.fillRect(4, 18, 56, 42);
        gift.fillStyle(0xe3b55c);
        gift.fillRect(27, 18, 10, 42);
        gift.fillRect(4, 31, 56, 9);
        gift.fillStyle(0xf8f5ed);
        gift.fillCircle(32, 14, 8);
        gift.fillCircle(21, 17, 7);
        gift.fillCircle(43, 17, 7);
        gift.generateTexture('final-treasure', 64, 64);
        gift.destroy();

        const pine = this.add.graphics();
        pine.fillStyle(0x5a3b26);
        pine.fillRect(24, 38, 8, 18);
        pine.fillStyle(0x1f6546);
        pine.fillTriangle(28, 2, 10, 34, 46, 34);
        pine.fillTriangle(28, 15, 6, 48, 50, 48);
        pine.fillStyle(0xeaf6f7);
        pine.fillTriangle(28, 2, 20, 14, 36, 14);
        pine.fillTriangle(28, 15, 14, 34, 42, 34);
        pine.fillStyle(0xe3b55c);
        pine.fillCircle(20, 30, 2);
        pine.fillCircle(36, 34, 2);
        pine.fillStyle(0xb72f37);
        pine.fillCircle(28, 39, 2);
        pine.generateTexture('tree', 56, 56);
        pine.destroy();

        const present = this.add.graphics();
        present.fillStyle(0xb72f37);
        present.fillRect(8, 16, 32, 28);
        present.fillStyle(0xe3b55c);
        present.fillRect(21, 16, 6, 28);
        present.fillRect(8, 25, 32, 6);
        present.fillStyle(0xf8f5ed);
        present.fillCircle(24, 14, 5);
        present.fillCircle(17, 16, 4);
        present.fillCircle(31, 16, 4);
        present.generateTexture('rock', 48, 48);
        present.destroy();

        const sleigh = this.add.graphics();
        sleigh.fillStyle(0xb72f37);
        sleigh.fillRoundedRect(16, 42, 84, 38, 12);
        sleigh.fillStyle(0xe3b55c);
        sleigh.fillRect(28, 49, 60, 8);
        sleigh.fillStyle(0x2f8c55);
        sleigh.fillRect(34, 35, 18, 15);
        sleigh.fillStyle(0xe3b55c);
        sleigh.fillRect(41, 35, 4, 15);
        sleigh.fillStyle(0xb72f37);
        sleigh.fillRect(58, 32, 22, 18);
        sleigh.fillStyle(0xf8f5ed);
        sleigh.fillRect(67, 32, 4, 18);
        sleigh.fillStyle(0xf8f5ed);
        sleigh.fillCircle(28, 34, 12);
        sleigh.fillCircle(72, 34, 12);
        sleigh.fillStyle(0x8b5a3c);
        sleigh.fillRect(10, 85, 96, 5);
        sleigh.fillRect(10, 85, 5, 18);
        sleigh.fillRect(101, 85, 5, 18);
        sleigh.fillStyle(0x8b5a3c);
        sleigh.fillCircle(96, 28, 9);
        sleigh.fillRect(91, 35, 10, 32);
        sleigh.fillRect(91, 64, 4, 18);
        sleigh.fillRect(101, 64, 4, 18);
        sleigh.fillStyle(0xe3b55c);
        sleigh.fillTriangle(88, 18, 82, 8, 91, 20);
        sleigh.fillTriangle(104, 18, 110, 8, 101, 20);
        sleigh.generateTexture('crashed-plane', 120, 120);
        sleigh.destroy();

        const port = this.add.graphics();
        port.fillStyle(0x4d6f7d);
        port.fillRect(14, 32, 100, 82);
        port.fillStyle(0xeaf6f7);
        port.fillRect(24, 20, 80, 94);
        port.fillStyle(0x8b5a3c);
        port.fillRect(43, 46, 42, 68);
        port.fillStyle(0xe3b55c);
        port.fillTriangle(18, 26, 64, 2, 110, 26);
        port.generateTexture('port', 128, 120);
        port.destroy();

        const house = this.add.graphics();
        house.fillStyle(0x8b5a3c);
        house.fillRect(19, 12, 26, 45);
        house.fillStyle(0xeaf6f7);
        house.fillRect(12, 7, 40, 10);
        house.fillRect(12, 54, 40, 8);
        house.fillStyle(0xb72f37);
        house.fillCircle(17, 18, 12);
        house.fillCircle(46, 42, 14);
        house.generateTexture('village-house', 64, 64);
        house.destroy();

        this.createChristmasTrapTexture('spike-trap', 'icicle');
        this.createChristmasTrapTexture('blade-trap', 'nutcracker');
        this.createChristmasTrapTexture('vine-trap', 'gift');
    }

    createChristmasTrapTexture (key: string, kind: 'icicle' | 'nutcracker' | 'gift')
    {
        const trap = this.add.graphics();
        trap.fillStyle(0x8fbccc, 0.86);
        trap.fillEllipse(48, 58, 82, 34);
        if (kind === 'icicle')
        {
            trap.fillStyle(0xeaf6f7);
            for (let i = 0; i < 5; i++)
            {
                trap.fillTriangle(14 + i * 17, 66, 22 + i * 17, 12, 30 + i * 17, 66);
            }
        }
        else if (kind === 'nutcracker')
        {
            trap.fillStyle(0xb72f37);
            trap.fillRoundedRect(24, 18, 48, 64, 12);
            trap.fillStyle(0xe3b55c);
            trap.fillRect(39, 30, 18, 6);
            trap.fillStyle(0xf8f5ed);
            trap.fillCircle(38, 46, 4);
            trap.fillCircle(58, 46, 4);
        }
        else
        {
            trap.fillStyle(0xb72f37);
            trap.fillRect(18, 28, 60, 48);
            trap.fillStyle(0xe3b55c);
            trap.fillRect(43, 28, 10, 48);
            trap.fillRect(18, 47, 60, 9);
        }
        trap.generateTexture(key, 96, 96);
        trap.destroy();
    }

    createExplorerTexture (key: string, variant: 'male' | 'female')
    {
        if (this.textures.exists(key)) return;

        const explorer = this.add.graphics();
        explorer.fillStyle(0x1c2e24, 0.42);
        explorer.fillEllipse(64, 111, 76, 26);
        explorer.fillStyle(variant === 'female' ? 0x7f3f32 : 0x3f4f35, 1);
        explorer.fillRoundedRect(34, 68, 60, 47, 18);
        explorer.fillStyle(0x8f6a45, 1);
        explorer.fillRoundedRect(41, 72, 46, 38, 14);
        explorer.fillStyle(0xd4a467, 1);
        explorer.fillRect(47, 75, 34, 8);
        explorer.fillStyle(0x2d2a25, 1);
        explorer.fillRoundedRect(26, 101, 28, 16, 7);
        explorer.fillRoundedRect(74, 101, 28, 16, 7);
        explorer.fillStyle(0xf1c58f, 1);
        explorer.fillCircle(64, 49, 28);
        explorer.fillStyle(variant === 'female' ? 0x5b302b : 0x3b3127, 1);
        explorer.fillCircle(64, 33, 27);
        explorer.fillStyle(0xf1c58f, 1);
        explorer.fillCircle(64, 53, 23);
        explorer.fillStyle(0x4a3526, 1);
        explorer.fillRect(35, 30, 58, 12);
        explorer.fillTriangle(39, 33, 89, 33, 64, 10);
        explorer.fillStyle(0x83c9d1, 1);
        explorer.fillRoundedRect(42, 48, 44, 13, 6);
        explorer.fillStyle(0x273d3d, 1);
        explorer.fillRoundedRect(47, 50, 14, 9, 4);
        explorer.fillRoundedRect(67, 50, 14, 9, 4);
        explorer.fillStyle(0x2d2a25, 1);
        explorer.fillCircle(54, 54, 2);
        explorer.fillCircle(74, 54, 2);
        explorer.fillStyle(0x6d402e, 1);
        explorer.fillRect(58, 66, 12, 3);
        explorer.fillStyle(0xd1aa63, 1);
        explorer.fillRoundedRect(43, 79, 42, 8, 4);
        explorer.generateTexture(key, 128, 128);
        explorer.destroy();
        this.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    }

    createTrapTexture (key: string, kind: 'spike' | 'blade' | 'vine')
    {
        if (this.textures.exists(key)) return;

        const trap = this.add.graphics();
        trap.fillStyle(0x4b4d40, 0.9);
        trap.fillEllipse(48, 58, 82, 34);
        if (kind === 'spike')
        {
            trap.fillStyle(0xbac0a9, 1);
            for (let i = 0; i < 5; i++)
            {
                trap.fillTriangle(14 + i * 17, 62, 22 + i * 17, 14, 30 + i * 17, 62);
            }
            trap.fillStyle(0xd9d7bd, 1);
            for (let i = 0; i < 5; i++)
            {
                trap.fillTriangle(18 + i * 17, 58, 22 + i * 17, 22, 26 + i * 17, 58);
            }
        }
        else if (kind === 'blade')
        {
            trap.fillStyle(0x7a836f, 1);
            trap.fillCircle(48, 48, 34);
            trap.fillStyle(0xcbd1bf, 1);
            trap.fillTriangle(48, 8, 70, 76, 26, 76);
            trap.fillStyle(0x8a6b45, 1);
            trap.fillCircle(48, 48, 9);
        }
        else
        {
            trap.lineStyle(8, 0x3f7042, 1);
            trap.beginPath();
            trap.moveTo(10, 62);
            for (let i = 1; i <= 20; i++)
            {
                const x = 10 + i * 3.9;
                const y = 62 - Math.sin(i / 20 * Math.PI * 2) * 26 - i * 1.2;
                trap.lineTo(x, y);
            }
            trap.strokePath();
            trap.fillStyle(0x65a65b, 1);
            trap.fillCircle(18, 60, 9);
            trap.fillCircle(76, 48, 11);
        }
        trap.generateTexture(key, 96, 96);
        trap.destroy();
        this.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    }

    createMap ()
    {
        this.riverPhase = Math.random() * Math.PI * 2;
        this.riverPhase2 = Math.random() * Math.PI * 2;
        this.bridges = [];
        this.featurePositions = [];

        const map = this.make.graphics({ x: 0, y: 0 });
        map.fillStyle(this.christmasMode
            ? 0xe3edf0
            : this.isMultiplayer ? 0x31553a : 0x31593b);
        map.fillRect(0, 0, this.mapWidth, this.mapHeight);
        map.fillStyle(0x172724);
        map.fillRect(this.mapWidth - 850, this.mapHeight - 700, 800, 650);
        map.fillStyle(0x344d43);
        map.fillRect(this.mapWidth - 820, this.mapHeight - 670, 740, 590);
        map.lineStyle(8, 0xb59a63, 0.72);
        map.strokeRect(this.mapWidth - 820, this.mapHeight - 670, 740, 590);

        for (let y = 0; y < this.mapHeight; y += 64)
        {
            for (let x = 0; x < this.mapWidth; x += 64)
            {
                const shade = this.christmasMode
                    ? (Math.random() < 0.5 ? 0xf2f7f7 : 0xe3edf0)
                    : this.isMultiplayer
                    ? (Math.random() < 0.5 ? 0x3d6842 : 0x2f5038)
                    : (Math.random() < 0.5 ? 0x456f46 : 0x345d3b);
                map.fillStyle(shade);
                map.fillRect(x, y, 64, 64);

                if (Math.random() < 0.34)
                {
                    map.fillStyle(this.christmasMode ? 0xffffff : 0x86a05e,
                        this.christmasMode ? 0.72 : 0.36);
                    map.fillCircle(x + Math.random() * 64, y + Math.random() * 64, 2 + Math.random() * 3);
                }

                for (let y = 90; y < this.mapHeight; y += 410)
                {
                    for (let x = 80; x < this.mapWidth; x += 520)
                    {
                        map.fillStyle(this.christmasMode ? 0x8fbccc : 0x7d806d,
                            this.christmasMode ? 0.42 : 0.8);
                        map.fillRect(x, y, 54, 88);
                        map.fillStyle(this.christmasMode ? 0xeaf6f7 : 0x626756,
                            this.christmasMode ? 0.62 : 0.9);
                        map.fillRect(x - 8, y - 10, 70, 16);
                        map.lineStyle(3, 0x4d5848, 0.65);
                        map.lineBetween(x + 12, y + 18, x + 42, y + 18);
                        map.lineBetween(x + 12, y + 50, x + 42, y + 50);
                        map.fillStyle(this.christmasMode ? 0x65a685 : 0x4f7f47,
                            this.christmasMode ? 0.54 : 0.82);
                        map.fillCircle(x + 8, y + 4, 19);
                        map.fillCircle(x + 52, y + 82, 24);
                    }
                }
            }
        }

        this.drawRailroad(map);

        if (this.difficulty === 'hard')
        {
            map.fillStyle(0x77684b, 0.8);
            map.fillRect(this.mapWidth * 0.19, 0, 90, this.mapHeight);
            map.fillRect(this.mapWidth * 0.73, 0, 120, this.mapHeight);
            map.fillStyle(0x9b8058, 0.55);
            map.fillRect(this.mapWidth * 0.19 + 18, 0, 54, this.mapHeight);
            map.fillRect(this.mapWidth * 0.73 + 22, 0, 76, this.mapHeight);
            this.bridges = [];
        }
        else
        {
            const riverPoints = [];
            for (let x = 0; x <= this.mapWidth; x += 48)
            {
                riverPoints.push({ x, y: this.riverCenterY(x) });
            }
            this.drawRiverStroke(map, riverPoints, this.riverWidth + 100,
                this.christmasMode ? 0xc8dce5 : this.isMultiplayer ? 0x9b8058 : 0x89734f);
            this.drawRiverStroke(map, riverPoints, this.riverWidth,
                this.christmasMode ? 0xb6dce8 : this.isMultiplayer ? 0x2b7278 : 0x34757a);
            this.drawRiverStroke(map, riverPoints, 14,
                this.christmasMode ? 0xf4fbfc : this.isMultiplayer ? 0x91c1a8 : 0x78aaa3,
                this.christmasMode ? 0.82 : 0.65);

            this.bridges = [this.mapWidth * 0.31, this.mapWidth * 0.69].map((x) => ({
                x,
                y: this.riverCenterY(x)
            }));
            this.drawBridges(map);
        }

        if (this.textures.exists('island-map'))
        {
            this.textures.remove('island-map');
        }
        map.generateTexture('island-map', this.mapWidth, this.mapHeight);
        map.destroy();
        this.textures.get('island-map').setFilter(Phaser.Textures.FilterMode.LINEAR);

        this.add.image(this.mapWidth / 2, this.mapHeight / 2, 'island-map').setDepth(-10);
    }

    riverCenterY (x: number)
    {
        return this.mapHeight * 0.5 +
            Math.sin(x / 360 + this.riverPhase) * 125 +
            Math.sin(x / 850 + this.riverPhase2) * 90;
    }

    drawRiverStroke (
        graphics: Phaser.GameObjects.Graphics,
        points: Array<{ x: number; y: number }>,
        width: number,
        color: number,
        alpha = 1
    )
    {
        graphics.lineStyle(width, color, alpha);
        graphics.beginPath();
        graphics.moveTo(points[0].x, points[0].y);
        points.slice(1).forEach(point => graphics.lineTo(point.x, point.y));
        graphics.strokePath();
    }

    drawBridges (map: Phaser.GameObjects.Graphics)
    {
        const deckWidth = 112;
        const deckLength = this.riverWidth + 150;
        this.bridges.forEach((bridge, index) =>
        {
            map.fillStyle(0x463c2d);
            map.fillRect(bridge.x - deckWidth / 2 - 8, bridge.y - deckLength / 2 - 8, deckWidth + 16, deckLength + 16);
            map.fillStyle(0x8a7049);
            map.fillRect(bridge.x - deckWidth / 2, bridge.y - deckLength / 2, deckWidth, deckLength);
            map.fillStyle(0x604c34);
            const railX = bridge.x - deckWidth / 2 + 8;
            if (index === 0)
            {
                const gap = 22;
                map.fillRect(railX, bridge.y - deckLength / 2, 8, deckLength / 2 - gap / 2);
                map.fillRect(railX, bridge.y + gap / 2, 8, deckLength / 2 - gap / 2);
            }
            else
            {
                map.fillRect(railX, bridge.y - deckLength / 2, 8, deckLength);
            }
            map.fillRect(bridge.x + deckWidth / 2 - 16, bridge.y - deckLength / 2, 8, deckLength);

            map.lineStyle(3, 0x59462f, 0.9);
            for (let y = bridge.y - deckLength / 2 + 8; y < bridge.y + deckLength / 2; y += 18)
            {
                map.lineBetween(bridge.x - deckWidth / 2 + 18, y, bridge.x + deckWidth / 2 - 18, y);
            }
        });
    }

    drawRailroad (map: Phaser.GameObjects.Graphics)
    {
        let previousY = 0;
        let previousX = this.mapWidth * 0.48;
        for (let y = 0; y <= this.mapHeight; y += 28)
        {
            const x = this.railroadCenterX(y);
            map.lineStyle(5, 0x514638, 0.95);
            if (y > 0)
            {
                map.lineBetween(previousX - 13, previousY, x - 13, y);
                map.lineBetween(previousX + 13, previousY, x + 13, y);
            }
            map.lineStyle(4, 0x786447, 0.95);
            map.lineBetween(x - 25, y, x + 25, y);
            previousX = x;
            previousY = y;
        }
    }

    railroadCenterX (y: number)
    {
        return this.mapWidth * 0.48 + Math.sin(y / 290 + this.riverPhase2) * 150;
    }

    randomLandPosition ()
    {
        for (let attempt = 0; attempt < 600; attempt++)
        {
            const position = {
                x: 90 + Math.random() * (this.mapWidth - 180),
                y: 90 + Math.random() * (this.mapHeight - 180)
            };
            if (this.difficulty === 'hard' ||
                Math.abs(position.y - this.riverCenterY(position.x)) > this.riverWidth / 2 + 70)
            {
                return position;
            }
        }

        return { x: this.mapWidth * 0.9, y: this.mapHeight * 0.85 };
    }

    randomPortPosition ()
    {
        if (this.difficulty === 'hard') return this.randomLandPosition();
        for (let attempt = 0; attempt < 200; attempt++)
        {
            const x = this.mapWidth * (0.08 + Math.random() * 0.84);
            if (this.bridges.some(bridge => Math.abs(bridge.x - x) < 180)) continue;

            const side = Math.random() < 0.5 ? -1 : 1;
            const position = {
                x,
                y: this.riverCenterY(x) + side * (this.riverWidth / 2 + 118)
            };
            if (Phaser.Math.Distance.Between(
                position.x, position.y, this.planePosition.x, this.planePosition.y
            ) > 220)
            {
                return position;
            }
        }

        return this.randomLandPosition();
    }

    isNearFeature (x: number, y: number, distance: number)
    {
        return this.featurePositions.some(feature =>
            Phaser.Math.Distance.Between(x, y, feature.x, feature.y) < distance + feature.radius
        );
    }

    addLandmark (position: { x: number; y: number }, texture: string, width: number, height: number, bodyWidth: number, bodyHeight: number)
    {
        const landmark = this.obstacles.create(position.x, position.y, texture) as Phaser.Physics.Arcade.Sprite;
        landmark.setDisplaySize(width, height);
        landmark.setSize(bodyWidth, bodyHeight);
        landmark.setDepth(position.y);
        landmark.refreshBody();
    }

    createObstacles ()
    {
        this.obstacles = this.physics.add.staticGroup();
        this.planePosition = this.randomLandPosition();
        this.portPosition = this.randomPortPosition();
        this.featurePositions.push(
            { ...this.playerStart, radius: 100 },
            { ...this.planePosition, radius: 120 },
            { ...this.portPosition, radius: 120 }
        );
        if (this.isMultiplayer)
        {
            for (let slot = 0; slot < 5; slot++)
            {
                this.featurePositions.push({
                    x: this.mapWidth * (0.36 + slot * 0.07),
                    y: this.mapHeight * 0.86,
                    radius: 110
                });
            }
            this.finalTreasurePosition = { x: this.mapWidth * 0.82, y: this.mapHeight * 0.84 };
            this.featurePositions.push({ ...this.finalTreasurePosition, radius: 140 });
        }
        this.bridges.forEach(bridge =>
        {
            this.featurePositions.push({ ...bridge, radius: 100 });
        });

        this.villagePosition = this.randomVillagePosition();
        this.featurePositions.push({ ...this.villagePosition, radius: 160 });

        this.addLandmark(this.planePosition, 'crashed-plane', 120, 120, 86, 76);
        this.addLandmark(this.portPosition, 'port', 128, 120, 112, 95);
        this.addVillage();
        this.clueSites = this.createClueSites();
        this.clueSites.forEach(site =>
        {
            this.featurePositions.push({ ...site.position, radius: 70 });
        });

        for (let i = 0; i < 115; i++)
        {
            const position = this.randomLandPosition();
            if (this.isNearFeature(position.x, position.y, 74)) continue;

            const isRock = Math.random() < 0.34;
            const obstacle = this.obstacles.create(position.x, position.y, isRock ? 'rock' : 'tree') as Phaser.Physics.Arcade.Sprite;
            obstacle.setDepth(position.y);
            obstacle.refreshBody();
            this.featurePositions.push({ ...position, radius: isRock ? 32 : 40 });
        }

        for (let x = 20; x < this.mapWidth && this.difficulty !== 'hard'; x += 42)
        {
            if (this.bridges.some(bridge => Math.abs(bridge.x - x) < 48)) continue;
            const blocker = this.obstacles.create(x, this.riverCenterY(x), 'rock') as Phaser.Physics.Arcade.Sprite;
            blocker.setDisplaySize(48, this.riverWidth);
            blocker.setVisible(false);
            blocker.refreshBody();
        }
    }

    randomVillagePosition ()
    {
        for (let attempt = 0; attempt < 400; attempt++)
        {
            const position = this.randomLandPosition();
            if (this.isNearFeature(position.x, position.y, 160)) continue;
            if (Math.abs(position.x - this.railroadCenterX(position.y)) < 150) continue;
            return position;
        }

        return this.randomLandPosition();
    }

    addVillage ()
    {
        this.add.ellipse(this.villagePosition.x, this.villagePosition.y, 128, 100, 0xb09d73)
            .setStrokeStyle(3, 0x6c5a3f)
            .setDepth(this.villagePosition.y - 1);
        this.add.ellipse(this.villagePosition.x, this.villagePosition.y, 98, 72, 0xc3b184)
            .setStrokeStyle(2, 0xd6c696)
            .setDepth(this.villagePosition.y);

        const houses = [
            { x: this.villagePosition.x - 68, y: this.villagePosition.y - 46 },
            { x: this.villagePosition.x + 68, y: this.villagePosition.y - 46 },
            { x: this.villagePosition.x, y: this.villagePosition.y + 72 }
        ];
        houses.forEach(position =>
        {
            this.addLandmark(position, 'village-house', 68, 68, 44, 38);
        });
    }

    createClueSites (): ClueSite[]
    {
        if (this.difficulty === 'hard')
        {
            const sites: ClueSite[] = [];
            for (let index = 0; index < 13; index++)
            {
                let position = this.randomLandPosition();
                for (let attempt = 0; attempt < 100 && (
                    this.isNearFeature(position.x, position.y, 120) ||
                    sites.some(site =>
                        Phaser.Math.Distance.Between(position.x, position.y, site.position.x, site.position.y) < 220
                    )
                ); attempt++)
                {
                    position = this.randomLandPosition();
                }
                sites.push({
                    position,
                    riddle: t('game.hardClue', { index: index + 1 }),
                    riddleKey: 'game.hardClue',
                    riddleIndex: index + 1
                });
            }
            return sites;
        }

        const riverPosition = this.randomRiverBankPosition();
        const railroadPosition = this.randomRailroadPosition();
        const planePosition = this.findPlaneCluePosition();

        const sites: ClueSite[] = [
            {
                position: riverPosition,
                riddle: 'Beside the sunlit riverbank, where vines curtain the old stone, seek the first carved clue.',
                riddleKey: 'game.clueRiver'
            },
            {
                position: railroadPosition,
                riddle: 'Follow the abandoned rails beneath the jungle canopy; a clue waits near the sleepers.',
                riddleKey: 'game.clueTracks'
            },
            {
                position: planePosition,
                riddle: 'Search the shadow of the fallen iron bird, swallowed by moss and ancient roots.',
                riddleKey: 'game.cluePlane'
            },
            {
                position: { x: this.bridges[0].x, y: this.bridges[0].y },
                riddle: 'At the crumbling crossing, where the rail has broken, a marker lies among the planks.',
                riddleKey: 'game.clueBrokenBridge'
            },
            {
                position: { x: this.bridges[1].x, y: this.bridges[1].y },
                riddle: 'Cross the twin-railed span and search the stone beyond the overgrown path.',
                riddleKey: 'game.clueTwinBridge'
            },
            {
                position: { ...this.villagePosition },
                riddle: 'Three ruined roofs gather around a silent square; search the heart of the abandoned village.',
                riddleKey: 'game.clueVillage'
            }
        ];
        const extraCount = this.difficulty === 'normal' ? 2 : 0;
        for (let index = 0; index < extraCount; index++)
        {
            let position = this.randomLandPosition();
            for (let attempt = 0; attempt < 100 && this.isNearFeature(position.x, position.y, 120); attempt++)
            {
                position = this.randomLandPosition();
            }
            sites.push({
                position,
                riddle: t('game.additionalClue', { index: index + 1 }),
                riddleKey: 'game.additionalClue',
                riddleIndex: index + 1
            });
        }
        return sites;
    }

    getClueText (site: ClueSite)
    {
        if (!site.riddleKey) return site.riddle;
        return site.riddleIndex
            ? t(site.riddleKey, { index: site.riddleIndex })
            : t(site.riddleKey);
    }

    randomRiverBankPosition ()
    {
        for (let attempt = 0; attempt < 200; attempt++)
        {
            const x = 150 + Math.random() * (this.mapWidth - 300);
            if (this.bridges.some(bridge => Math.abs(bridge.x - x) < 190)) continue;

            const side = Math.random() < 0.5 ? -1 : 1;
            const position = {
                x,
                y: this.riverCenterY(x) + side * (this.riverWidth / 2 + 72)
            };
            if (position.y < 90 || position.y > this.mapHeight - 90) continue;
            if (!this.isNearFeature(position.x, position.y, 35)) return position;
        }

        const x = this.mapWidth * 0.12;
        return { x, y: this.riverCenterY(x) + this.riverWidth / 2 + 72 };
    }

    randomRailroadPosition ()
    {
        for (let attempt = 0; attempt < 400; attempt++)
        {
            const y = 100 + Math.random() * (this.mapHeight - 200);
            const position = { x: this.railroadCenterX(y) + 60, y };
            if (this.difficulty !== 'hard' &&
                Math.abs(y - this.riverCenterY(position.x)) < this.riverWidth / 2 + 75) continue;
            if (!this.isNearFeature(position.x, position.y, 35)) return position;
        }

        const y = 300;
        return { x: this.railroadCenterX(y) + 60, y };
    }

    findPlaneCluePosition ()
    {
        const offsets = [
            { x: 175, y: 0 },
            { x: -175, y: 0 },
            { x: 0, y: 175 },
            { x: 0, y: -175 }
        ];
        const position = offsets
            .map(offset => ({ x: this.planePosition.x + offset.x, y: this.planePosition.y + offset.y }))
            .find(candidate =>
                candidate.x > 80 &&
                candidate.x < this.mapWidth - 80 &&
                candidate.y > 80 &&
                candidate.y < this.mapHeight - 80 &&
                !this.isNearFeature(candidate.x, candidate.y, 25)
            );

        return position || {
            x: Math.min(this.mapWidth - 100, this.planePosition.x + 175),
            y: this.planePosition.y
        };
    }

    createHints ()
    {
        this.collectibles = this.physics.add.staticGroup();
        this.clueRoute = this.clueSites.slice();
        let state = this.isMultiplayer && this.multiplayerMatch
            ? this.multiplayerMatch.seed >>> 0
            : Math.floor(Math.random() * 0x7fffffff);
        const nextRandom = () =>
        {
            state = (state * 1664525 + 1013904223) >>> 0;
            return state / 0x100000000;
        };
        for (let index = this.clueRoute.length - 1; index > 0; index--)
        {
            const swapIndex = Math.floor(nextRandom() * (index + 1));
            [this.clueRoute[index], this.clueRoute[swapIndex]] = [this.clueRoute[swapIndex], this.clueRoute[index]];
        }
        if (this.isMultiplayer && this.multiplayerMatch)
        {
            const offset = this.multiplayerMatch.slot % this.clueRoute.length;
            this.clueRoute = this.clueRoute.slice(offset).concat(this.clueRoute.slice(0, offset));
        }

        this.hintPositions = this.clueRoute.slice(0, this.totalHints).map(site => site.position);
        if (!this.isMultiplayer)
        {
            this.finalTreasurePosition = this.clueRoute[this.totalHints].position;
        }
        this.revealHint(0);
        this.createEconomyCollectibles();
        this.createPortal();
        this.createInteriorGems();
    }

    createTraps ()
    {
        this.traps = this.physics.add.staticGroup();
        const kinds = ['spike', 'blade', 'vine'] as const;
        let created = 0;
        const trapCount = this.difficulty === 'hard' ? 48 : this.difficulty === 'easy' ? 12 : 24;
        for (let attempt = 0; attempt < 650 && created < trapCount; attempt++)
        {
            const position = this.randomLandPosition();
            if (this.isNearFeature(position.x, position.y, 105)) continue;
            if (Phaser.Math.Distance.Between(position.x, position.y, this.playerStart.x, this.playerStart.y) < 190) continue;

            const kind = kinds[created % kinds.length];
            const trap = this.traps.create(position.x, position.y, `${kind}-trap`) as Phaser.Physics.Arcade.Sprite;
            trap.setDisplaySize(72, 72);
            trap.setDepth(position.y - 1);
            trap.setData('kind', kind);
            trap.refreshBody();
            created++;
        }
    }

    revealHint (index: number)
    {
        const position = this.hintPositions[index];
        if (!position) return;

        const hint = this.collectibles.create(position.x, position.y, 'locked-clue') as Phaser.Physics.Arcade.Sprite;
        hint.setData('type', 'hint');
        hint.setData('locked', true);
        hint.setDepth(position.y);
        hint.refreshBody();

        this.tweens.add({
            targets: hint,
            y: position.y - 7,
            duration: 700,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut'
        });
    }

    createEconomyCollectibles ()
    {
        const occupied = this.hintPositions.slice();
        const gemKinds: GemKind[] = ['red', 'blue', 'emerald', 'amber'];
        const mainGemCount = Math.max(0, this.gemTarget - 3);
        for (let index = 0; index < mainGemCount; index++)
        {
            const kind = gemKinds[index % gemKinds.length];
            this.createRandomEconomyCollectible(
                `gem-${kind}`,
                'gem',
                { kind, value: this.getGemValue(kind) },
                occupied
            );
        }

        for (let index = 0; index < 12; index++)
        {
            this.createRandomEconomyCollectible('coin', 'coin', { value: 1 }, occupied);
        }
    }

    createRandomEconomyCollectible (
        texture: string,
        type: 'gem' | 'coin',
        data: { kind?: GemKind; value: number },
        occupied: Array<{ x: number; y: number }>
    )
    {
        let position = this.randomLandPosition();
        for (let attempt = 0; attempt < 420; attempt++)
        {
            position = this.randomLandPosition();
            const tooClose = occupied.some(site =>
                Phaser.Math.Distance.Between(position.x, position.y, site.x, site.y) < 110
            ) || Phaser.Math.Distance.Between(
                position.x, position.y, this.playerStart.x, this.playerStart.y
            ) < 180;
            if (!tooClose) break;
        }
        occupied.push(position);
        const collectible = this.collectibles.create(position.x, position.y, texture) as Phaser.Physics.Arcade.Sprite;
        collectible.setData('type', type);
        collectible.setData('value', data.value);
        if (data.kind) collectible.setData('kind', data.kind);
        collectible.setDisplaySize(type === 'gem' ? 38 : 34, type === 'gem' ? 38 : 34);
        collectible.setDepth(position.y);
        collectible.refreshBody();
        this.tweens.add({
            targets: collectible,
            y: position.y - 8,
            duration: 700,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut'
        });
    }

    createPortal ()
    {
        this.portalPosition = { x: Math.min(this.mapWidth - 180, 240), y: 240 };
        this.interiorStart = {
            x: this.mapWidth - 760,
            y: this.mapHeight - 610
        };
        this.interiorExitPosition = {
            x: this.mapWidth - 185,
            y: this.mapHeight - 145
        };

        const mainPortal = this.collectibles.create(
            this.portalPosition.x, this.portalPosition.y, 'portal'
        ) as Phaser.Physics.Arcade.Sprite;
        mainPortal.setData('type', 'portal');
        mainPortal.setData('portalAction', 'enter');
        mainPortal.setDisplaySize(72, 72);
        mainPortal.setDepth(this.portalPosition.y);
        mainPortal.refreshBody();

        const exitPortal = this.collectibles.create(
            this.interiorExitPosition.x, this.interiorExitPosition.y, 'portal'
        ) as Phaser.Physics.Arcade.Sprite;
        exitPortal.setData('type', 'portal');
        exitPortal.setData('portalAction', 'exit');
        exitPortal.setDisplaySize(72, 72);
        exitPortal.setDepth(this.interiorExitPosition.y);
        exitPortal.refreshBody();
    }

    createInteriorGems ()
    {
        const kinds: GemKind[] = ['red', 'blue', 'emerald'];
        kinds.forEach((kind, index) =>
        {
            const position = {
                x: this.interiorStart.x + 120 + index * 150,
                y: this.interiorStart.y + 170 + (index % 2) * 120
            };
            const gem = this.collectibles.create(position.x, position.y, `gem-${kind}`) as Phaser.Physics.Arcade.Sprite;
            gem.setData('type', 'gem');
            gem.setData('kind', kind);
            gem.setData('value', this.getGemValue(kind));
            gem.setDisplaySize(38, 38);
            gem.setDepth(position.y);
            gem.refreshBody();
        });
    }

    getGemValue (kind: GemKind)
    {
        return kind === 'red' ? 1 : kind === 'blue' ? 2 : kind === 'emerald' ? 3 : 4;
    }

    revealFinalTreasure ()
    {
        const treasure = this.collectibles.create(
            this.finalTreasurePosition.x, this.finalTreasurePosition.y, 'final-treasure'
        ) as Phaser.Physics.Arcade.Sprite;
        treasure.setDisplaySize(84, 84);
        treasure.setSize(64, 48);
        treasure.setData('type', 'final-treasure');
        treasure.setDepth(this.finalTreasurePosition.y);
        treasure.refreshBody();
    }

    createPlayer ()
    {
        const slot = this.multiplayerMatch?.slot ?? 0;
        const start = this.isMultiplayer
            ? { x: this.mapWidth * (0.36 + slot * 0.07), y: this.mapHeight * 0.86 }
            : this.playerStart;
        const character = this.registry.get('explorerCharacter') === 'female'
            ? 'female'
            : 'male';
        this.player = this.physics.add.sprite(start.x, start.y, `explorer-${character}`);
        this.player.setCollideWorldBounds(true);
        this.player.setDisplaySize(68, 68);
        this.player.setDepth(1000);
        this.player.setCircle(26, 38, 38);
    }

    createHud ()
    {
        const mode = this.isMultiplayer
            ? t('game.modeMulti', { username: this.multiplayerUsername })
            : t('game.modeSingle');
        this.modeText = this.add.text(512, 20, mode, {
            fontFamily: 'Arial, sans-serif',
            fontSize: '13px',
            color: '#c1cdaa',
            letterSpacing: 2,
            align: 'center'
        }).setOrigin(0.5).setScrollFactor(0).setDepth(5001);

        this.hintCounter = this.add.text(512, 48, t('game.hints', { found: 0, total: this.totalHints }), {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: '21px',
            color: '#f4d78b',
            align: 'center'
        }).setOrigin(0.5).setScrollFactor(0).setDepth(5001);

        this.hintStatus = this.add.text(512, 88, this.getClueText(this.clueRoute[0]), {
            fontFamily: 'Arial, sans-serif',
            fontSize: '12px',
            color: '#edf1df',
            align: 'center',
            wordWrap: { width: 680 }
        }).setOrigin(0.5).setScrollFactor(0).setDepth(5001).setVisible(false);

        this.livesText = this.add.text(24, 136, `${t('game.lives')}  ${'♥ '.repeat(this.lives).trim()}`, {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: '18px',
            color: '#ffe28a',
            backgroundColor: '#102119aa',
            padding: { x: 12, y: 8 }
        }).setOrigin(0, 0.5).setScrollFactor(0).setDepth(5001);

        this.controlsHint = this.add.text(24, 736, [
            t('game.movePc'),
            t('game.interact'),
            ...(this.isMultiplayer ? [t('game.chatHint')] : [])
        ].join('\n'), {
            fontFamily: 'Arial, sans-serif',
            fontSize: '13px',
            color: '#edf1df',
            backgroundColor: '#102119aa',
            padding: { x: 12, y: 7 },
            align: 'left'
        }).setOrigin(0, 0.5).setAlpha(0.62).setScrollFactor(0).setDepth(5001);

        this.interactionPrompt = this.add.text(0, 0, '', {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: '15px',
            color: '#fff2d6',
            backgroundColor: '#102119dd',
            padding: { x: 12, y: 8 },
            align: 'center'
        }).setOrigin(0.5).setDepth(4000).setVisible(false);
    }

    createStartOverlay ()
    {
        this.overlayBackdrop = this.add.rectangle(
            this.scale.width / 2, this.scale.height / 2, this.scale.width, this.scale.height, 0x07100c, 0.72
        ).setScrollFactor(0).setDepth(5999);
        this.startOverlay = this.add.container(512, 384);
        this.startOverlay.add([
            this.add.rectangle(0, 0, 700, 420, 0xc5ad75),
            this.add.rectangle(0, 0, 690, 410, 0x1d3027),
            this.add.text(0, -157, t('game.welcome'), {
                fontFamily: 'Arial Black, sans-serif',
                fontSize: '32px',
                color: '#f4e9c7',
                align: 'center'
            }).setOrigin(0.5),
            this.add.text(0, -104, t('game.welcomeDescription'), {
                fontFamily: 'Arial, sans-serif',
                fontSize: '17px',
                color: '#d5ddcb',
                align: 'center'
            }).setOrigin(0.5),
            this.add.text(0, -52, this.deviceMode === 'mobile'
                ? t('game.moveWelcomeMobile')
                : t('game.moveWelcomePc'), {
                fontFamily: 'Arial Black, sans-serif',
                fontSize: '21px',
                color: '#f4d78b',
                align: 'center'
            }).setOrigin(0.5),
            this.add.text(0, 4, t('game.firstRiddle'), {
                fontFamily: 'Arial, sans-serif',
                fontSize: '14px',
                color: '#c1cdaa',
                letterSpacing: 3,
                align: 'center'
            }).setOrigin(0.5),
            this.add.text(0, 57, this.getClueText(this.clueRoute[0]), {
                fontFamily: 'Arial, sans-serif',
                fontSize: '18px',
                color: '#f1ead5',
                align: 'center',
                wordWrap: { width: 580 }
            }).setOrigin(0.5),
            this.add.text(0, 159, this.deviceMode === 'mobile'
                ? t('game.startMobile')
                : t('game.startPc'), {
                fontFamily: 'Arial Black, sans-serif',
                fontSize: '20px',
                color: '#ffe28a',
                align: 'center'
            }).setOrigin(0.5)
        ]);
        this.startOverlay.setScrollFactor(0);
        this.startOverlay.setDepth(6000);
        if (this.deviceMode === 'mobile')
        {
            this.startOverlay.setSize(700, 420).setInteractive(
                new Phaser.Geom.Rectangle(-350, -210, 700, 420),
                Phaser.Geom.Rectangle.Contains
            );
            this.startOverlay.input!.cursor = 'pointer';
            this.startOverlay.on('pointerup', this.dismissStartOverlay, this);
        }
    }

    createDeviceControls ()
    {
        if (this.deviceMode !== 'mobile')
        {
            return;
        }

        this.controlsHint.setVisible(false);

        this.joystickBase = this.add.circle(0, 0, 60, 0x152338, 0.38)
            .setStrokeStyle(2, 0xe7d2a7, 0.5)
            .setScrollFactor(0)
            .setDepth(5500);
        this.joystickThumb = this.add.circle(0, 0, 26, 0xc5ad75, 0.76)
            .setStrokeStyle(2, 0xffe6b2, 0.88)
            .setScrollFactor(0)
            .setDepth(5501);

        this.actionButton = this.add.container(0, 0);
        const actionShadow = this.add.circle(3, 5, 58, 0x06101c, 0.5);
        const actionFace = this.add.circle(0, 0, 55, 0x9b713b, 0.95)
            .setStrokeStyle(4, 0xf0d49a, 1);
        const tapIcon = this.add.graphics();
        tapIcon.lineStyle(5, 0xfff2d6, 1);
        tapIcon.beginPath();
        tapIcon.moveTo(-12, 12);
        tapIcon.lineTo(-12, -9);
        tapIcon.lineTo(-8, -14);
        tapIcon.lineTo(-4, -10);
        tapIcon.lineTo(-4, 2);
        tapIcon.lineTo(0, -4);
        tapIcon.lineTo(5, -2);
        tapIcon.lineTo(5, 3);
        tapIcon.lineTo(9, 0);
        tapIcon.lineTo(14, 3);
        tapIcon.lineTo(14, 12);
        tapIcon.lineTo(8, 19);
        tapIcon.lineTo(-4, 19);
        tapIcon.lineTo(-12, 12);
        tapIcon.strokePath();
        const tapLabel = this.add.text(0, 36, t('game.tap'), {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: '13px',
            color: '#fff2d6',
            letterSpacing: 2
        }).setOrigin(0.5);
        this.actionButton.add([actionShadow, actionFace, tapIcon, tapLabel]);
        this.actionButton.setSize(116, 116);
        this.actionButton.setInteractive(
            new Phaser.Geom.Rectangle(-58, -58, 116, 116),
            Phaser.Geom.Rectangle.Contains
        );
        this.actionButton.input!.cursor = 'pointer';
        this.actionButton.setScrollFactor(0).setDepth(5502);
        this.actionButton.on('pointerdown', this.tryInteract, this);

        this.portraitOverlay = this.add.container(0, 0);
        this.portraitBackdrop = this.add.rectangle(
            0, 0, this.scale.width, this.scale.height, 0x07101c, 0.92
        );
        this.portraitFrame = this.add.rectangle(0, 0, 640, 210, 0x273b50, 0.98)
            .setStrokeStyle(3, 0xc5ad75, 1);
        this.portraitPrompt = this.add.text(0, 0,
            t('game.portrait'), {
                fontFamily: 'Arial Black, sans-serif',
                fontSize: '27px',
                color: '#f4e9c7',
                align: 'center',
                wordWrap: { width: 560 }
            }).setOrigin(0.5);
        this.portraitOverlay.add([this.portraitBackdrop, this.portraitFrame, this.portraitPrompt]);
        this.portraitOverlay.setScrollFactor(0).setDepth(10000).setVisible(false);
    }

    handleResize (gameSize: Phaser.Structs.Size)
    {
        this.applyDetectedDeviceMode();
        this.layoutUi(gameSize.width, gameSize.height);
    }

    handleWindowOrientation = () =>
    {
        this.applyDetectedDeviceMode();
        this.layoutUi(this.scale.width, this.scale.height);
    };

    applyDetectedDeviceMode ()
    {
        const nextMode = detectDeviceMode();
        if (nextMode === this.deviceMode) return;

        this.deviceMode = nextMode;
        this.registry.set('deviceMode', nextMode);
        this.registry.set('isMobileMode', nextMode === 'mobile');
        this.input.off('pointerdown', this.handleTouchPointerDown, this);
        this.input.off('pointermove', this.handleTouchPointerMove, this);
        this.input.off('pointerup', this.handleTouchPointerUp, this);
        this.input.off('pointerupoutside', this.handleTouchPointerUp, this);
        this.joystickBase?.destroy();
        this.joystickThumb?.destroy();
        this.actionButton?.destroy();
        this.portraitOverlay?.destroy();
        this.joystickBase = undefined;
        this.joystickThumb = undefined;
        this.actionButton = undefined;
        this.portraitOverlay = undefined;
        this.portraitBackdrop = undefined;
        this.portraitFrame = undefined;
        this.portraitPrompt = undefined;
        this.createDeviceControls();
        this.applyStartOverlayMode();
        if (nextMode === 'mobile')
        {
            this.input.on('pointerdown', this.handleTouchPointerDown, this);
            this.input.on('pointermove', this.handleTouchPointerMove, this);
            this.input.on('pointerup', this.handleTouchPointerUp, this);
            this.input.on('pointerupoutside', this.handleTouchPointerUp, this);
        }
        this.layoutUi(this.scale.width, this.scale.height);
    }

    applyStartOverlayMode ()
    {
        if (!this.startOverlay) return;
        this.startOverlay.off('pointerup', this.dismissStartOverlay, this);
        if (this.deviceMode === 'mobile')
        {
            this.startOverlay.setSize(700, 420).setInteractive(
                new Phaser.Geom.Rectangle(-350, -210, 700, 420),
                Phaser.Geom.Rectangle.Contains
            );
            this.startOverlay.input!.cursor = 'pointer';
            this.startOverlay.on('pointerup', this.dismissStartOverlay, this);
        }
        else
        {
            this.startOverlay.removeInteractive();
        }
    }

    layoutUi (width: number, height: number)
    {
        const centerX = width / 2;
        const hudInset = width < 560 ? 112 : 0;
        const hudCenterX = centerX + hudInset / 2;
        const hudWidth = Math.max(160, Math.min(720, width - 24 - hudInset));
        this.modeText.setPosition(hudCenterX, 20);
        this.hintCounter.setPosition(hudCenterX, 48);
        this.hintStatus.setPosition(hudCenterX, 88).setWordWrapWidth(hudWidth - 32);
        this.livesText.setPosition(24, 136);
        this.controlsHint.setVisible(this.deviceMode === 'pc')
            .setPosition(24, height - 38);
        if (this.overlayBackdrop)
        {
            this.overlayBackdrop.setPosition(centerX, height / 2).setSize(width, height);
        }
        if (this.startOverlay)
        {
            this.startOverlay.setPosition(centerX, height / 2);
            this.startOverlay.setScale(Math.min(1, width / 740, height / 460));
        }
        if (this.completionPanel)
        {
            this.completionPanel.setPosition(centerX, height / 2);
            this.completionPanel.setScale(Math.min(1, width / 540, height / 180));
        }
        if (this.victoryModal)
        {
            this.refreshVictoryModal();
        }
        this.waypointOverlay?.setPosition(centerX, height / 2);
        if (this.mapOverlay)
        {
            const fullMap = this.mapOverlay.getData('fullMap') === true;
            const widthLimit = fullMap ? 900 : 660;
            const heightLimit = fullMap ? 700 : 560;
            this.mapOverlay.setPosition(centerX, height / 2)
                .setScale(Math.min(1, width / widthLimit, height / heightLimit));
        }
        if (this.clueOverlay)
        {
            this.clueOverlay.setPosition(centerX, height / 2)
                .setScale(Math.min(1, width / 900, height / 690));
        }
        this.layoutMultiplayerChat(width, height);
        this.victoryPanel?.setPosition(centerX, height / 2);

        if (this.deviceMode === 'mobile')
        {
            this.portraitMode = height > width;
            this.portraitOverlay?.setPosition(centerX, height / 2)
                .setVisible(this.portraitMode);
            this.portraitBackdrop?.setSize(width, height);

            const frameWidth = Math.max(240, Math.min(640, width - 40));
            const frameHeight = Math.min(210, height * 0.38);
            this.portraitFrame?.setSize(frameWidth, frameHeight);
            this.portraitPrompt?.setPosition(0, 0)
                .setFontSize(Math.min(27, width * 0.06))
                .setWordWrapWidth(frameWidth - 48);

            this.joystickRadius = Math.min(60, Math.max(38, width * 0.12));
            const joystickX = this.joystickRadius + 24;
            const controlY = height - this.joystickRadius - 28;
            this.joystickBase?.setPosition(joystickX, controlY).setScale(this.joystickRadius / 60);
            this.joystickThumb?.setPosition(joystickX, controlY).setScale(this.joystickRadius / 60);

            const actionX = width - this.joystickRadius - 28;
            this.actionButton?.setPosition(actionX, controlY)
                .setScale(Math.min(1, this.joystickRadius / 48));
        }
    }

    handleStartKey (event: KeyboardEvent)
    {
        if (this.gameModalOpen) return;
        playOptionalSound(this, 'MODAL_OPEN');
        if (![
            'KeyW', 'KeyA', 'KeyS', 'KeyD',
            'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'
        ].includes(event.code))
        {
            return;
        }

        this.dismissStartOverlay();
    }

    handleChatHotkey (event: KeyboardEvent)
    {
        if (!this.isMultiplayer || this.deviceMode !== 'pc' || event.code !== 'KeyT' ||
            this.gameModalOpen || this.isChatInputFocused() || this.chatInputElement === undefined)
        {
            return;
        }

        event.preventDefault();
        this.chatInputElement.focus();
    }

    handleGameEscape ()
    {
        if (this.clueOverlayOpen)
        {
            this.closeClueOverlay();
            return;
        }
        if (this.mapOverlayOpen)
        {
            this.closeMapOverlay();
            return;
        }
        if (this.settingsModal)
        {
            this.settingsModal.close();
            return;
        }
        if (this.leaveModal)
        {
            this.leaveModal.close();
            return;
        }
        if (this.isChatInputFocused())
        {
            this.releaseChatFocus();
            return;
        }

        this.openLeaveConfirmation();
    }

    handleEscapeKey = (event: KeyboardEvent) =>
    {
        if (event.code === 'Escape')
        {
            event.preventDefault();
            this.handleGameEscape();
        };
    }

    handleMapHotkey (event: KeyboardEvent)
    {
        if (event.code !== 'KeyM' || this.gameModalOpen || this.isChatInputFocused())
        {
            return;
        }
        event.preventDefault();
        this.toggleMapOverlay();
    }

    toggleMapOverlay ()
    {
        if (this.mapOverlayOpen)
        {
            this.closeMapOverlay();
            return;
        }
        this.closeClueOverlay();
        this.openMapOverlay(true);
    }

    openMapOverlay (fullMap: boolean)
    {
        if (!this.gameStarted || this.gameModalOpen || this.mapOverlayOpen)
        {
            return;
        }

        const width = fullMap ? 860 : 620;
        const height = fullMap ? 650 : 500;
        const mapDisplayWidth = fullMap ? 760 : 540;
        const mapDisplayHeight = mapDisplayWidth * this.mapHeight / this.mapWidth;
        this.closeClueOverlay();
        stopLoopingSfx();
        const container = this.add.container(this.scale.width / 2, this.scale.height / 2);
        container.add(this.add.rectangle(0, 0, width, height, 0x071812, 0.97)
            .setStrokeStyle(4, 0xc5ad75));
        container.add(this.add.text(0, -height / 2 + 33,
            fullMap ? t('game.mapFull') : t('game.mapOverview'), {
                fontFamily: 'Arial Black, sans-serif',
                fontSize: fullMap ? '24px' : '21px',
                color: '#ffe28a',
                align: 'center'
            }).setOrigin(0.5));
        container.add(this.add.image(0, 10, 'island-map')
            .setDisplaySize(mapDisplayWidth, mapDisplayHeight)
            .setAlpha(0.92));
        this.mapOverlayLockText = this.add.text(0, 10, t('game.mapLocked'), {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: '28px',
            color: '#ffe28a',
            align: 'center',
            backgroundColor: '#071812cc',
            padding: { x: 18, y: 12 }
        }).setOrigin(0.5).setVisible(!this.mapUnlocked);
        container.add(this.mapOverlayLockText);

        const playerX = (this.player.x / this.mapWidth) * mapDisplayWidth - mapDisplayWidth / 2;
        const playerY = (this.player.y / this.mapHeight) * mapDisplayHeight - mapDisplayHeight / 2 + 10;
        const marker = this.add.triangle(
            playerX, playerY, 0, -18, 14, 13, -14, 13, 0xffe28a
        ).setOrigin(0.5).setRotation(this.playerFacing);
        container.add(this.add.circle(playerX, playerY, 25, 0xffe28a, 0.18)
            .setStrokeStyle(3, 0xffe28a));
        container.add(marker);

        container.setData('fullMap', fullMap);
        container.setScrollFactor(0).setDepth(6800);
        this.mapOverlay = container;
        this.mapOverlayOpen = true;
        playOptionalSound(this, 'map_open');
        this.player.setVelocity(0, 0);
        this.createMapCloseButton();
        if (!this.mapUnlocked) this.createMapUnlockButton();
        this.layoutUi(this.scale.width, this.scale.height);
    }

    createMapCloseButton ()
    {
        this.mapCloseButton?.remove();
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'map-close-button';
        button.textContent = t('game.closeMap');
        button.addEventListener('pointerdown', event => event.stopPropagation());
        button.addEventListener('pointerup', event => event.stopPropagation());
        button.addEventListener('click', event =>
        {
            event.preventDefault();
            event.stopPropagation();
            this.closeMapOverlay();
        });
        document.body.append(button);
        this.mapCloseButton = button;
    }

    createMapUnlockButton ()
    {
        this.mapUnlockButton?.remove();
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'map-unlock-button';
        button.textContent = t('game.unlockMap', { cost: this.mapUnlockCost });
        button.addEventListener('pointerdown', event => event.stopPropagation());
        button.addEventListener('click', event =>
        {
            event.preventDefault();
            event.stopPropagation();
            this.unlockMapWithCoins();
        });
        document.body.append(button);
        this.mapUnlockButton = button;
    }

    unlockMapWithCoins ()
    {
        if (this.mapUnlocked) return;
        if (this.coins < this.mapUnlockCost)
        {
            this.showMessage(t('game.notEnoughCoins'), '#ff9b83');
            return;
        }
        this.coins -= this.mapUnlockCost;
        this.mapUnlocked = true;
        this.mapOverlayLockText?.setVisible(false);
        this.clueMapLockText?.setVisible(false);
        this.mapUnlockButton?.remove();
        this.mapUnlockButton = undefined;
        this.refreshEconomyWidget();
        if (!this.isMultiplayer)
        {
            saveRunEconomy({ coins: this.coins, mapUnlocked: this.mapUnlocked });
        }
        this.syncEconomy();
    }

    closeMapOverlay ()
    {
        this.mapOverlay?.destroy();
        playOptionalSound(this, 'MODAL_CLOSE');
        this.mapOverlay = undefined;
        this.mapOverlayOpen = false;
        this.mapCloseButton?.remove();
        this.mapCloseButton = undefined;
        this.mapUnlockButton?.remove();
        this.mapUnlockButton = undefined;
        this.mapOverlayLockText = undefined;
        this.game.canvas.focus();
    }

    handleClueHotkey (event: KeyboardEvent)
    {
        if (event.code !== 'KeyH' || this.gameModalOpen || this.isChatInputFocused())
        {
            return;
        }
        event.preventDefault();
        this.toggleClueOverlay();
    }

    toggleClueOverlay ()
    {
        if (this.clueOverlayOpen)
        {
            this.closeClueOverlay();
            return;
        }
        this.openClueOverlay();
    }

    openClueOverlay ()
    {
        if (!this.gameStarted || this.gameModalOpen || this.clueOverlayOpen)
        {
            return;
        }
        this.closeMapOverlay();
        stopLoopingSfx();
        const target = this.hintsFound < this.totalHints
            ? this.clueRoute[this.hintsFound].position
            : this.finalTreasurePosition;
        const clue = this.hintsFound < this.totalHints
            ? this.getClueText(this.clueRoute[this.hintsFound])
            : t('game.finalRiddle');
        const width = 860;
        const height = 650;
        const mapWidth = 620;
        const mapHeight = mapWidth * this.mapHeight / this.mapWidth;
        const container = this.add.container(this.scale.width / 2, this.scale.height / 2);
        container.add(this.add.rectangle(0, 0, width, height, 0x071812, 0.97)
            .setStrokeStyle(4, 0xc5ad75));
        this.clueOverlayTitle = this.add.text(0, -height / 2 + 34, t('game.clueTitle'), {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: '24px',
            color: '#ffe28a',
            align: 'center'
        }).setOrigin(0.5);
        container.add(this.clueOverlayTitle);
        container.add(this.add.image(0, -40, 'island-map')
            .setDisplaySize(mapWidth, mapHeight)
            .setAlpha(0.92));
        this.clueMapLockText = this.add.text(0, -40, t('game.mapLocked'), {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: '26px',
            color: '#ffe28a',
            align: 'center',
            backgroundColor: '#071812cc',
            padding: { x: 16, y: 10 }
        }).setOrigin(0.5).setVisible(!this.mapUnlocked);
        container.add(this.clueMapLockText);
        const targetX = (target.x / this.mapWidth) * mapWidth - mapWidth / 2;
        const targetY = (target.y / this.mapHeight) * mapHeight - mapHeight / 2 - 40;
        container.add(this.add.triangle(targetX, targetY, 0, -18, 14, 13, -14, 13, 0xffdc78)
            .setOrigin(0.5));
        container.add(this.add.circle(targetX, targetY, 24, 0xffdc78, 0.18)
            .setStrokeStyle(3, 0xffdc78));
        this.clueOverlayText = this.add.text(0, height / 2 - 93, clue, {
            fontFamily: 'Arial, sans-serif',
            fontSize: '18px',
            color: '#f1ead5',
            align: 'center',
            wordWrap: { width: width - 80 }
        }).setOrigin(0.5);
        container.add(this.clueOverlayText);
        container.setScrollFactor(0).setDepth(6900);
        this.clueOverlay = container;
        this.clueOverlayOpen = true;
        playOptionalSound(this, 'map_open');
        this.createClueCloseButton();
        if (!this.mapUnlocked) this.createMapUnlockButton();
        this.layoutUi(this.scale.width, this.scale.height);
    }

    createClueCloseButton ()
    {
        this.clueCloseButton?.remove();
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'map-close-button clue-close-button';
        button.textContent = t('game.closeClue');
        button.addEventListener('pointerdown', event => event.stopPropagation());
        button.addEventListener('click', event =>
        {
            event.preventDefault();
            event.stopPropagation();
            this.closeClueOverlay();
        });
        document.body.append(button);
        this.clueCloseButton = button;
    }

    closeClueOverlay ()
    {
        this.clueOverlay?.destroy();
        playOptionalSound(this, 'MODAL_CLOSE');
        this.clueOverlay = undefined;
        this.clueOverlayOpen = false;
        this.clueOverlayTitle = undefined;
        this.clueOverlayText = undefined;
        this.clueMapLockText = undefined;
        this.clueCloseButton?.remove();
        this.clueCloseButton = undefined;
        this.mapUnlockButton?.remove();
        this.mapUnlockButton = undefined;
    }

    isChatInputFocused ()
    {
        return this.chatTyping || this.chatInputElement === document.activeElement;
    }

    releaseChatFocus ()
    {
        this.chatInputElement?.blur();
        this.chatTyping = false;
        this.game.canvas.focus();
    }

    handleChatInputKeyDown = (event: KeyboardEvent) =>
    {
        event.stopPropagation();
        if (event.key === 'Escape')
        {
            event.preventDefault();
            this.releaseChatFocus();
        }
    };

    handleChatOutsidePointerDown = (event: PointerEvent) =>
    {
        if (this.isChatInputFocused() && !this.networkChatInput?.node.contains(event.target as Node))
        {
            this.releaseChatFocus();
        }
    };

    openGameSettings ()
    {
        if (this.gameModalOpen) return;
        this.pauseForModal();
        playOptionalSound(this, 'CLUE_LOCKED_INTERACT');
        this.settingsModal = createSettingsModal(
            this.deviceMode,
            () =>
            {
                this.refreshLocalizedUi();
                this.gameHud?.refresh();
            },
            () =>
            {
                playOptionalSound(this, 'MODAL_CLOSE');
                this.settingsModal = undefined;
                this.gameModalOpen = false;
                this.game.canvas.focus();
            }
        );
    }

    openLeaveConfirmation ()
    {
        if (this.gameModalOpen) return;
        this.pauseForModal();
        this.leaveModal = createLeaveConfirmationModal(
            () => this.returnToMainMenu(),
            () =>
            {
                this.leaveModal = undefined;
                this.gameModalOpen = false;
                this.game.canvas.focus();
            }
        );
    }

    returnToMainMenu ()
    {
        this.player.setVelocity(0, 0);
        this.player.setPosition(this.playerStart.x, this.playerStart.y);
        this.hintsFound = 0;
        this.gameStarted = false;
        this.gameComplete = false;
        this.nearbyCollectible = undefined;
        this.finalTreasurePosition = { x: 0, y: 0 };
        this.hintPositions = [];
        this.clueRoute = [];
        this.clueSites = [];
        this.networkChat = [];
        this.joystickVector = { x: 0, y: 0 };
        this.joystickPointerId = null;
        this.remotePlayers.forEach(remote =>
        {
            remote.sprite.destroy();
            remote.label.destroy();
        });
        this.remotePlayers.clear();

        if (this.multiplayerSocket && this.multiplayerSocket.readyState < WebSocket.CLOSING)
        {
            this.multiplayerSocket.close(1000, 'Player left the match');
        }
        this.registry.set('gameMode', null);
        this.registry.set('multiplayerMatch', null);
        this.registry.set('multiplayerUsername', '');
        this.registry.set('multiplayerSocket', null);
        this.gameHud?.destroy();
        this.gameHud = undefined;
        this.scene.start('MainMenu');
    }

    pauseForModal ()
    {
        this.gameModalOpen = true;
        stopLoopingSfx();
        this.releaseChatFocus();
        this.player.setVelocity(0, 0);
        this.joystickVector = { x: 0, y: 0 };
        this.joystickPointerId = null;
        if (this.joystickBase && this.joystickThumb)
        {
            this.joystickThumb.setPosition(this.joystickBase.x, this.joystickBase.y);
        }
    }

    refreshLocalizedUi ()
    {
        this.modeText.setText(this.isMultiplayer
            ? t('game.modeMulti', { username: this.multiplayerUsername })
            : t('game.modeSingle'));
        this.hintCounter.setText(t('game.hints', {
            found: this.hintsFound,
            total: this.totalHints
        }));
        this.livesText.setText(`${t('game.lives')}  ${'♥ '.repeat(this.lives).trim()}`);
        const riddle = this.gameComplete
            ? t('game.treasureFound')
            : this.hintsFound < this.hintPositions.length
                ? this.getClueText(this.clueRoute[this.hintsFound])
                : this.isMultiplayer
                    ? t('game.finalRiddle')
                    : this.getClueText(this.clueRoute[this.hintsFound]);
        this.hintStatus.setText(riddle);
        this.controlsHint.setText([
            t('game.movePc'),
            t('game.interact'),
            ...(this.isMultiplayer ? [t('game.chatHint')] : [])
        ].join('\n'));
        if (this.mapOverlayOpen)
        {
            const title = this.mapOverlay?.getAt(1);
            if (title instanceof Phaser.GameObjects.Text)
            {
                title.setText(this.mapOverlay?.getData('fullMap')
                    ? t('game.mapFull')
                    : t('game.mapOverview'));
            }
            if (this.mapCloseButton) this.mapCloseButton.textContent = t('game.closeMap');
            this.mapOverlayLockText?.setText(t('game.mapLocked'));
        }
        if (this.clueOverlayOpen)
        {
            this.clueOverlayTitle?.setText(t('game.clueTitle'));
            this.clueOverlayText?.setText(this.hintsFound < this.totalHints
                ? this.getClueText(this.clueRoute[this.hintsFound])
                : t('game.finalRiddle'));
            if (this.clueCloseButton) this.clueCloseButton.textContent = t('game.closeClue');
            this.clueMapLockText?.setText(t('game.mapLocked'));
        }
        if (this.mapUnlockButton)
        {
            this.mapUnlockButton.textContent = t('game.unlockMap', { cost: this.mapUnlockCost });
        }
        const waypointTitle = this.waypointOverlay?.getAt(1);
        if (waypointTitle instanceof Phaser.GameObjects.Text)
        {
            waypointTitle.setText(t('game.waypointTitle'));
        }
        if (this.gameOverOverlay)
        {
            const title = this.gameOverOverlay.querySelector('.game-over-overlay__title');
            const reason = this.gameOverOverlay.querySelector('.game-over-overlay__reason');
            const restart = this.gameOverOverlay.querySelector('[data-action="restart"]');
            const menu = this.gameOverOverlay.querySelector('[data-action="menu"]');
            if (title) title.textContent = t('game.over');
            if (reason) reason.textContent = t('game.deathReason', { reason: t('game.deathTrap') });
            if (restart) restart.textContent = t('game.restart');
            if (menu) menu.textContent = t('game.mainMenu');
        }

        if (this.interactionPrompt.visible)
        {
            this.interactionPrompt.setText(this.deviceMode === 'pc'
                ? t('game.collectPc')
                : t('game.collectMobile'));
        }
        if (this.chatInputElement)
        {
            this.chatInputElement.placeholder = t('multiplayer.chatGamePlaceholder');
            const sendButton = this.networkChatInput?.node.querySelector('button');
            if (sendButton) sendButton.textContent = t('multiplayer.send');
        }
        this.remotePlayers.forEach(remote =>
        {
            remote.label.setText(t('game.playerLabel', {
                username: remote.username,
                hints: remote.hintsFound,
                total: this.totalHints
            }));
        });

        if (this.startOverlay)
        {
            const texts = [
                t('game.welcome'),
                t('game.welcomeDescription'),
                this.deviceMode === 'mobile' ? t('game.moveWelcomeMobile') : t('game.moveWelcomePc'),
                t('game.firstRiddle'),
                this.getClueText(this.clueRoute[0]),
                this.deviceMode === 'mobile' ? t('game.startMobile') : t('game.startPc')
            ];
            texts.forEach((text, index) =>
            {
                const child = this.startOverlay!.getAt(index + 2);
                if (child instanceof Phaser.GameObjects.Text) child.setText(text);
            });
        }
        const tapLabel = this.actionButton?.getAt(3);
        if (tapLabel instanceof Phaser.GameObjects.Text) tapLabel.setText(t('game.tap'));
        this.portraitPrompt?.setText(t('game.portrait'));
        this.refreshVictoryModal();

        if (this.completionPanel)
        {
            const title = this.completionPanel.getAt(1);
            const text = this.completionPanel.getAt(2);
            if (title instanceof Phaser.GameObjects.Text) title.setText(t('game.islandComplete'));
            if (text instanceof Phaser.GameObjects.Text) text.setText(t('game.youFoundTreasure'));
        }
        if (this.victoryPanel)
        {
            const title = this.victoryPanel.getAt(1);
            const message = this.victoryPanel.getAt(2);
            const summary = this.victoryPanel.getAt(3);
            if (title instanceof Phaser.GameObjects.Text)
            {
                title.setText(t('game.victoryTitle', {
                    username: this.victoryUsername || this.multiplayerUsername
                }));
            }
            if (message instanceof Phaser.GameObjects.Text) message.setText(t('game.victoryMessage'));
            if (summary instanceof Phaser.GameObjects.Text)
            {
                summary.setText(t('game.victorySummary', {
                    username: this.victoryUsername || this.multiplayerUsername
                }));
            }
            const returnButton = this.victoryPanel.getAt(4);
            const replayButton = this.victoryPanel.getAt(5);
            if (returnButton instanceof Phaser.GameObjects.Text) returnButton.setText(t('game.returnMenu'));
            if (replayButton instanceof Phaser.GameObjects.Text) replayButton.setText(t('game.playAgain'));
        }
    }

    dismissStartOverlay ()
    {
        if (this.gameStarted) return;

        this.gameStarted = true;
        this.startOverlay?.destroy();
        this.overlayBackdrop?.destroy();
        this.startOverlay = undefined;
        this.overlayBackdrop = undefined;
        this.input.keyboard!.off('keydown', this.handleStartKey, this);
    }

    handleTouchPointerDown (pointer: Phaser.Input.Pointer)
    {
        if (this.isGameUiPointer(pointer) || this.portraitMode || this.gameModalOpen ||
            !this.gameStarted || !this.joystickBase)
        {
            return;
        }

        const distance = Phaser.Math.Distance.Between(
            pointer.x, pointer.y, this.joystickBase.x, this.joystickBase.y
        );
        if (distance > this.joystickRadius * 1.5) return;

        this.joystickPointerId = pointer.id;
        this.updateJoystick(pointer);
    }

    handleTouchPointerMove (pointer: Phaser.Input.Pointer)
    {
        if (this.isGameUiPointer(pointer)) return;
        if (pointer.id === this.joystickPointerId)
        {
            this.updateJoystick(pointer);
        }
    }

    handleTouchPointerUp (pointer: Phaser.Input.Pointer)
    {
        if (this.isGameUiPointer(pointer))
        {
            if (pointer.id !== this.joystickPointerId) return;
            this.joystickPointerId = null;
            this.joystickVector = { x: 0, y: 0 };
            if (this.joystickBase && this.joystickThumb)
            {
                this.joystickThumb.setPosition(this.joystickBase.x, this.joystickBase.y);
            }
            return;
        }
        if (pointer.id !== this.joystickPointerId) return;

        this.joystickPointerId = null;
        this.joystickVector = { x: 0, y: 0 };
        this.joystickThumb?.setPosition(this.joystickBase!.x, this.joystickBase!.y);
    }

    isGameUiPointer (pointer: Phaser.Input.Pointer)
    {
        return [pointer.event.target, pointer.downElement, pointer.upElement].some(target =>
            target instanceof Element && target.closest('.hud-controls, .game-modal, .map-close-button') !== null
        );
    }

    updateJoystick (pointer: Phaser.Input.Pointer)
    {
        if (!this.joystickBase || !this.joystickThumb) return;

        const dx = pointer.x - this.joystickBase.x;
        const dy = pointer.y - this.joystickBase.y;
        const maxDistance = this.joystickRadius * 0.9;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const scale = distance > maxDistance ? maxDistance / distance : 1;
        const limitedX = dx * scale;
        const limitedY = dy * scale;

        this.joystickThumb.setPosition(
            this.joystickBase.x + limitedX,
            this.joystickBase.y + limitedY
        );
        if (distance < maxDistance * 0.12)
        {
            this.joystickVector = { x: 0, y: 0 };
            return;
        }

        this.joystickVector = {
            x: limitedX / maxDistance,
            y: limitedY / maxDistance
        };
    }

    updateNearbyCollectible ()
    {
        let nearest: Phaser.Physics.Arcade.Sprite | undefined;
        let nearestDistance = 70;

        this.collectibles.getChildren().forEach(child =>
        {
            const collectible = child as Phaser.Physics.Arcade.Sprite;
            if (!collectible.active || !collectible.visible) return;

            const distance = Phaser.Math.Distance.Between(
                this.player.x, this.player.y, collectible.x, collectible.y
            );
            if (distance < nearestDistance)
            {
                nearest = collectible;
                nearestDistance = distance;
            }
        });

        this.nearbyCollectible = nearest;
        if (nearest)
        {
            const type = nearest.getData('type') as string;
            const prompt = type === 'portal'
                ? nearest.getData('portalAction') === 'exit'
                    ? t('game.portalExit')
                    : t('game.portalEnter')
                : type === 'hint'
                    ? t('game.unlockClue')
                    : t('game.collectPc');
            this.interactionPrompt.setText(this.deviceMode === 'pc'
                ? prompt
                : prompt);
            this.interactionPrompt.setPosition(nearest.x, nearest.y - 44).setVisible(true);
        }
        else
        {
            this.interactionPrompt.setVisible(false);
        }
    }

    tryInteract ()
    {
        if (this.gameModalOpen || !this.gameStarted || this.portraitMode || !this.nearbyCollectible) return;
        this.collectCollectible(this.nearbyCollectible);
    }

    collectCollectible (collectible: Phaser.Physics.Arcade.Sprite)
    {
        if (!collectible.active || this.gameComplete) return;

        const type = collectible.getData('type') as string;
        if (type === 'hint')
        {
            this.openClueMiniGame(collectible);
            return;
        }

        if (type === 'portal')
        {
            if (collectible.getData('portalAction') === 'exit')
            {
                this.exitInterior();
            }
            else
            {
                this.enterInterior();
            }
            return;
        }

        collectible.disableBody(true, true);
        if (type === 'coin')
        {
            this.awardCoins(1);
            this.showMessage(`+1 ${t('game.coins')}`, '#ffe28a');
            playOptionalSound(this, 'COIN_COLLECT');
            return;
        }
        if (type === 'gem')
        {
            const kind = collectible.getData('kind') as GemKind;
            const value = Number(collectible.getData('value')) || 1;
            if (kind in this.gemCounts)
            {
                this.gemCounts[kind]++;
            }
            this.gemCollected++;
            this.awardCoins(value);
            this.refreshEconomyWidget();
            this.showMessage(`${t('game.gems')} +1 · ${t('game.coins')} +${value}`, '#8fe0bd');
            playOptionalSound(this, 'GEM_COLLECT');
            return;
        }

        if (this.isMultiplayer)
        {
            this.awardCoins(25);
            this.multiplayerSocket?.send(JSON.stringify({ type: 'claim-treasure' }));
            return;
        }

        this.awardCoins(25);
        this.gameComplete = true;
        this.player.setVelocity(0, 0);
        this.nearbyCollectible = undefined;
        this.interactionPrompt.setVisible(false);
        this.hintStatus.setText(t('game.treasureFound'));
        this.showMessage(t('game.youFoundTreasure'), '#ffe28a');
        playOptionalSound(this, this.christmasMode ? 'xmas_gift_open' : 'victory');

        this.createVictoryModal();
    }

    openClueMiniGame (collectible: Phaser.Physics.Arcade.Sprite)
    {
        if (this.gameModalOpen) return;
        this.pauseForModal();
        this.clueMiniGameOverlay = openSequenceMiniGame(
            sourceRect =>
            {
                this.completeHintUnlock(collectible, sourceRect);
            },
            () =>
            {
                playOptionalSound(this, 'MINIGAME_FAIL');
                this.clueMiniGameOverlay = undefined;
                this.gameModalOpen = false;
                this.game.canvas.focus();
            },
            () => playOptionalSound(this, 'MINIGAME_FAIL')
        );
    }

    completeHintUnlock (
        collectible: Phaser.Physics.Arcade.Sprite,
        sourceRect: DOMRect
    )
    {
        collectible.disableBody(true, true);
        this.clueMiniGameOverlay = undefined;
        this.gameModalOpen = false;
        this.hintsFound++;
        this.hintCounter.setText(t('game.hints', { found: this.hintsFound, total: this.totalHints }));
        animateInventoryPickup(sourceRect, this.hintCounter.x, this.hintCounter.y);
        playOptionalSound(this, 'MINIGAME_SUCCESS');
        playOptionalSound(this, 'CLUE_COLLECT_FLY');
        this.awardCoins(2);

        if (this.hintsFound < this.hintPositions.length)
        {
            const nextRiddle = this.getClueText(this.clueRoute[this.hintsFound]);
            this.revealHint(this.hintsFound);
            this.hintStatus.setText(nextRiddle);
            this.showMessage(t('game.newRiddle'), '#ffe28a');
            this.showWaypoint(this.clueRoute[this.hintsFound].position);
        }
        else
        {
            this.revealFinalTreasure();
            this.hintStatus.setText(this.isMultiplayer
                ? t('game.finalRiddle')
                : this.getClueText(this.clueRoute[this.hintsFound]));
            this.showMessage(t('game.finalRiddleRevealed'), '#ffe28a');
            this.showWaypoint(this.finalTreasurePosition);
        }

        playOptionalSound(this, 'clue_pickup');
        this.game.canvas.focus();
    }

    enterInterior ()
    {
        this.mainMapPosition = { x: this.player.x, y: this.player.y };
        this.interiorActive = true;
        this.player.setPosition(this.interiorStart.x, this.interiorStart.y);
        this.player.setVelocity(0, 0);
        this.cameras.main.setBounds(
            this.interiorStart.x - 90,
            this.interiorStart.y - 90,
            820,
            640
        );
        this.showMessage(t('game.portalEnter'), '#8fe0bd');
        playOptionalSound(this, 'PORTAL_ENTER');
        this.syncMultiplayerPosition();
    }

    exitInterior ()
    {
        this.interiorActive = false;
        this.player.setPosition(this.mainMapPosition.x, this.mainMapPosition.y);
        this.player.setVelocity(0, 0);
        this.cameras.main.setBounds(0, 0, this.mapWidth, this.mapHeight);
        this.showMessage(t('game.portalExit'), '#8fe0bd');
        playOptionalSound(this, 'PORTAL_EXIT');
        this.syncMultiplayerPosition();
    }

    awardCoins (amount: number)
    {
        this.coins = Math.max(0, this.coins + amount);
        this.refreshEconomyWidget();
        if (!this.isMultiplayer) saveRunEconomy({ coins: this.coins, mapUnlocked: this.mapUnlocked });
        this.syncEconomy();
    }

    refreshEconomyWidget ()
    {
        this.economyWidget?.update(this.coins, this.gemCounts, this.gemTarget);
    }

    syncEconomy ()
    {
        if (!this.isMultiplayer || this.multiplayerSocket?.readyState !== WebSocket.OPEN) return;
        this.multiplayerSocket.send(JSON.stringify({
            type: 'economy',
            coins: this.coins,
            gems: this.gemCollected,
            mapUnlocked: this.mapUnlocked
        }));
    }

    syncMultiplayerPosition ()
    {
        if (!this.isMultiplayer || this.multiplayerSocket?.readyState !== WebSocket.OPEN) return;
        this.multiplayerSocket.send(JSON.stringify({
            type: 'position',
            x: this.player.x,
            y: this.player.y,
            hintsFound: this.hintsFound,
            instance: this.interiorActive ? 'interior' : 'main',
            character: this.registry.get('explorerCharacter') === 'female'
                ? 'female'
                : 'male'
        }));
    }

    createVictoryModal ()
    {
        stopLoopingSfx();
        stopSceneMusic();
        this.victoryModal?.remove();
        document.querySelectorAll<HTMLElement>('.victory-modal').forEach(element => element.remove());
        const overlay = document.createElement('div');
        overlay.id = 'victory-overlay';
        overlay.className = 'victory-modal';
        overlay.innerHTML =
            '<section id="victory-card" class="victory-modal__card" role="dialog" aria-modal="true">' +
            '<p id="victory-eyebrow" class="victory-modal__eyebrow"></p>' +
            '<h2 id="victory-title" class="victory-modal__title"></h2>' +
            '<p id="victory-subtitle" class="victory-modal__subtitle"></p>' +
            '<div class="victory-modal__actions">' +
            '<button id="victory-play-again" type="button" class="victory-modal__button victory-modal__button--primary" data-action="replay"></button>' +
            '<button id="victory-main-menu" type="button" class="victory-modal__button victory-modal__button--secondary" data-action="menu"></button>' +
            '</div></section>';
        overlay.addEventListener('pointerdown', event => event.stopPropagation());
        overlay.querySelector<HTMLButtonElement>('[data-action="replay"]')!.addEventListener('click', event =>
        {
            event.preventDefault();
            event.stopPropagation();
            playOptionalSound(this, 'ui_click');
            this.scene.restart();
        });
        overlay.querySelector<HTMLButtonElement>('[data-action="menu"]')!.addEventListener('click', event =>
        {
            event.preventDefault();
            event.stopPropagation();
            playOptionalSound(this, 'ui_click');
            this.registry.set('gameMode', null);
            this.scene.start('MainMenu');
        });
        document.body.append(overlay);
        this.victoryModal = overlay;
        this.populateVictoryModal(overlay);
    }

    localizedText (key: Parameters<typeof t>[0], fallback: string)
    {
        return t(key) || fallback;
    }

    refreshVictoryModal ()
    {
        if (!this.victoryModal) return;
        this.populateVictoryModal(this.victoryModal);
    }

    populateVictoryModal (overlay: HTMLElement)
    {
        const eyebrow = overlay.querySelector<HTMLElement>('#victory-eyebrow');
        const title = overlay.querySelector<HTMLElement>('#victory-title');
        const subtitle = overlay.querySelector<HTMLElement>('#victory-subtitle');
        const replay = overlay.querySelector<HTMLButtonElement>('#victory-play-again');
        const menu = overlay.querySelector<HTMLButtonElement>('#victory-main-menu');
        if (eyebrow) eyebrow.textContent = this.localizedText('game.victoryEyebrow', 'VICTORY');
        if (title) title.textContent = this.localizedText(
            'victory.title',
            'Great job! Well done! YOU HAVE COMPLETED THE TREASURE HUNT'
        );
        if (subtitle) subtitle.textContent = this.localizedText(
            'victory.subtitle',
            'You found the treasure!'
        );
        if (replay)
        {
            replay.textContent = this.localizedText('victory.playAgain', 'Play Again');
            replay.setAttribute('aria-label', replay.textContent);
        }
        if (menu)
        {
            menu.textContent = this.localizedText('victory.mainMenu', 'Main Menu');
            menu.setAttribute('aria-label', menu.textContent);
        }
        overlay.style.display = 'grid';
        overlay.style.visibility = 'visible';
        overlay.style.opacity = '1';
        overlay.querySelectorAll<HTMLElement>(
            '#victory-eyebrow, #victory-title, #victory-subtitle, #victory-play-again, #victory-main-menu'
        ).forEach(element =>
        {
            element.style.visibility = 'visible';
            element.style.opacity = '1';
            element.style.height = 'auto';
            element.style.fontSize = '';
            element.style.color = element instanceof HTMLButtonElement
                ? element.id === 'victory-play-again' ? '#111' : '#fff'
                : element.id === 'victory-title' ? '#ffe28a' : '#f4e9c7';
        });
    }

    showWaypoint (target: { x: number; y: number })
    {
        this.waypointOverlay?.destroy();
        const width = 540;
        const height = 430;
        const mapWidth = 500;
        const mapHeight = 375;
        const container = this.add.container(this.scale.width / 2, this.scale.height / 2);
        container.add(this.add.rectangle(0, 0, width, height, 0x091914, 0.96)
            .setStrokeStyle(3, 0xc5ad75));
        container.add(this.add.text(0, -188, t('game.waypointTitle'), {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: '22px',
            color: '#ffe28a',
            align: 'center'
        }).setOrigin(0.5));
        container.add(this.add.image(0, 6, 'island-map').setDisplaySize(mapWidth, mapHeight));
        const line = this.add.graphics();
        const playerX = (this.player.x / this.mapWidth) * mapWidth - mapWidth / 2;
        const playerY = (this.player.y / this.mapHeight) * mapHeight - mapHeight / 2;
        const targetX = (target.x / this.mapWidth) * mapWidth - mapWidth / 2;
        const targetY = (target.y / this.mapHeight) * mapHeight - mapHeight / 2;
        line.lineStyle(5, 0xffdc78, 0.95);
        line.lineBetween(playerX, playerY, targetX, targetY);
        container.add(line);
        const marker = this.add.triangle(
            targetX, targetY,
            0, -16, 14, 12, -14, 12,
            0xffdc78
        ).setOrigin(0.5).setRotation(Math.atan2(targetY - playerY, targetX - playerX) + Math.PI / 2);
        container.add(marker);
        container.add(this.add.circle(targetX, targetY, 23, 0xffdc78, 0.18)
            .setStrokeStyle(3, 0xffdc78));
        container.setScrollFactor(0).setDepth(6500);
        this.waypointOverlay = container;
        this.time.delayedCall(3200, () =>
        {
            if (this.waypointOverlay === container)
            {
                container.destroy();
                this.waypointOverlay = undefined;
            }
        });
    }

    hitTrap (
        _player: Phaser.Types.Physics.Arcade.GameObjectWithBody |
            Phaser.Physics.Arcade.Body |
            Phaser.Physics.Arcade.StaticBody |
            Phaser.Tilemaps.Tile,
        trap: Phaser.Types.Physics.Arcade.GameObjectWithBody |
            Phaser.Physics.Arcade.Body |
            Phaser.Physics.Arcade.StaticBody |
            Phaser.Tilemaps.Tile
    )
    {
        if (this.invulnerable || this.gameComplete || this.lives <= 0) return;

        this.lives--;
        this.invulnerable = true;
        this.livesText.setText(`${t('game.lives')}  ${'♥ '.repeat(this.lives).trim()}`);
        this.player.setTint(0xff6b63);
        this.tweens.add({
            targets: this.player,
            alpha: 0.35,
            duration: 90,
            yoyo: true,
            repeat: 5,
            onComplete: () =>
            {
                this.player.setAlpha(1).clearTint();
                this.invulnerable = false;
            }
        });
        this.cameras.main.shake(180, 0.012);
        this.showMessage(t('game.trapHit'), '#ff8b72');
        playOptionalSound(this, this.difficulty === 'hard' ? 'hard_trap_hit' : 'trap_hit');

        const trapSprite = trap as Phaser.Physics.Arcade.Sprite;
        trapSprite.setTint(0xff826b);
        this.time.delayedCall(500, () => trapSprite.clearTint());

        if (this.lives <= 0)
        {
            this.triggerGameOver();
        }
    }

    triggerGameOver ()
    {
        stopSceneMusic();
        stopLoopingSfx();
        this.gameComplete = true;
        this.player.setVelocity(0, 0);
        playOptionalSound(this, 'player_death');
        this.createGameOverOverlay();
    }

    createGameOverOverlay ()
    {
        this.gameOverOverlay?.remove();
        const overlay = document.createElement('div');
        overlay.className = 'game-over-overlay';
        overlay.innerHTML =
            '<section class="game-over-overlay__card" role="dialog" aria-modal="true">' +
            '<h2 class="game-over-overlay__title"></h2>' +
            '<p class="game-over-overlay__reason"></p>' +
            '<div class="game-over-overlay__actions">' +
            '<button type="button" data-action="restart"></button>' +
            '<button type="button" data-action="menu"></button>' +
            '</div>' +
            '</section>';
        overlay.addEventListener('pointerdown', event => event.stopPropagation());
        overlay.querySelector<HTMLButtonElement>('[data-action="restart"]')!.addEventListener('click', event =>
        {
            event.stopPropagation();
            playOptionalSound(this, 'ui_click');
            this.scene.restart();
        });
        overlay.querySelector<HTMLButtonElement>('[data-action="menu"]')!.addEventListener('click', event =>
        {
            event.stopPropagation();
            playOptionalSound(this, 'ui_click');
            this.registry.set('gameMode', null);
            this.scene.start('MainMenu');
        });
        document.body.append(overlay);
        this.gameOverOverlay = overlay;
        this.refreshLocalizedUi();
    }

    showMessage (text: string, color: string)
    {
        const message = this.add.text(this.player.x, this.player.y - 40, text, {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: '18px',
            color,
            stroke: '#2e2819',
            strokeThickness: 4,
            wordWrap: { width: 300 },
            align: 'center'
        }).setOrigin(0.5).setDepth(2000);

        this.tweens.add({
            targets: message,
            y: message.y - 35,
            alpha: 0,
            duration: 900,
            onComplete: () => message.destroy()
        });
    }

    update ()
    {
        if (!this.player || this.gameComplete)
        {
            stopLoopingSfx();
            return;
        }
        if (this.portraitMode)
        {
            this.player.setVelocity(0, 0);
            stopLoopingSfx();
            return;
        }
        if (!this.gameStarted)
        {
            this.player.setVelocity(0, 0);
            stopLoopingSfx();
            return;
        }
        if (this.gameModalOpen || this.mapOverlayOpen || this.clueOverlayOpen)
        {
            this.player.setVelocity(0, 0);
            stopLoopingSfx();
            return;
        }
        if (this.isChatInputFocused())
        {
            this.player.setVelocity(0, 0);
            stopLoopingSfx();
            return;
        }

        this.updateNearbyCollectible();
        if (this.deviceMode === 'pc' && Phaser.Input.Keyboard.JustDown(this.interactKey))
        {
            this.tryInteract();
        }

        const velocity = 220;
        let x = 0;
        let y = 0;

        if (this.deviceMode === 'mobile')
        {
            x = this.joystickVector.x * velocity;
            y = this.joystickVector.y * velocity;
        }
        else
        {
            const left = this.cursors.left.isDown || this.moveKeys.A.isDown;
            const right = this.cursors.right.isDown || this.moveKeys.D.isDown;
            const up = this.cursors.up.isDown || this.moveKeys.W.isDown;
            const down = this.cursors.down.isDown || this.moveKeys.S.isDown;

            if (left) x -= velocity;
            if (right) x += velocity;
            if (up) y -= velocity;
            if (down) y += velocity;

            if (x !== 0 && y !== 0)
            {
                x *= 0.707;
                y *= 0.707;
            }
        }

        if (x !== 0 || y !== 0)
        {
            this.playerFacing = Math.atan2(y, x) + Math.PI / 2;
        }
        this.player.setVelocity(x, y);
        if (x !== 0 || y !== 0)
        {
            playLoopingSfx(
                this,
                this.christmasMode ? 'FOOTSTEP_SNOW' : 'FOOTSTEP_GRASS'
            );
        }
        else
        {
            stopLoopingSfx();
        }
        if (this.isMultiplayer && this.multiplayerSocket?.readyState === WebSocket.OPEN &&
            this.time.now - this.lastPositionSentAt >= 50)
        {
            this.lastPositionSentAt = this.time.now;
            this.multiplayerSocket.send(JSON.stringify({
                type: 'position',
                x: this.player.x,
                y: this.player.y,
                hintsFound: this.hintsFound,
                instance: this.interiorActive ? 'interior' : 'main',
                character: this.registry.get('explorerCharacter') === 'female'
                    ? 'female'
                    : 'male'
            }));
        }
    }

    createMultiplayerChat ()
    {
        const width = this.scale.width;
        const height = this.scale.height;
        this.networkChatPanel = this.add.rectangle(width - 180, height - 108, 330, 170, 0x102119, 0.88)
            .setScrollFactor(0).setDepth(5200);
        this.networkChatMessages = this.add.dom(width - 180, height - 108).createFromHTML(
            '<div class="multiplayer-chat-messages" role="log" aria-live="polite"></div>'
        ).setOrigin(0.5).setScrollFactor(0).setDepth(5201);
        this.chatMessagesElement = this.networkChatMessages.node
            .querySelector<HTMLDivElement>('.multiplayer-chat-messages') ?? undefined;
        if (!this.chatMessagesElement)
        {
            throw new Error('Multiplayer chat message list was not created.');
        }
        this.networkChatInput = this.add.dom(width - 180, height - 43).createFromHTML(
            '<form style="display:flex;gap:5px;font:13px Arial,sans-serif">' +
            `<input name="message" maxlength="300" autocomplete="off" placeholder="${t('multiplayer.chatGamePlaceholder')}" ` +
            'style="width:218px;padding:8px;border:1px solid #c5ad75;border-radius:4px;background:#17283b;color:#fff">' +
            `<button style="padding:8px;border:0;border-radius:4px;background:#c5ad75;color:#17283b;font-weight:bold;cursor:pointer">${t('multiplayer.send')}</button>` +
            '</form>'
        ).setOrigin(0.5).setScrollFactor(0).setDepth(5202);
        this.chatInputElement = this.networkChatInput.node.querySelector('input') ?? undefined;
        if (!this.chatInputElement)
        {
            throw new Error('Multiplayer chat input element was not created.');
        }
        this.chatInputElement.addEventListener('focus', () =>
        {
            this.chatTyping = true;
        });
        this.chatInputElement.addEventListener('blur', () =>
        {
            this.chatTyping = false;
        });
        this.chatInputElement.addEventListener('keydown', this.handleChatInputKeyDown);
        this.chatOutsidePointerHandler = this.handleChatOutsidePointerDown;
        document.addEventListener('pointerdown', this.chatOutsidePointerHandler);
        this.networkChatInput.addListener('submit');
        this.networkChatInput.on('submit', (event: Event) =>
        {
            event.preventDefault();
            event.stopPropagation();
            const form = event.target as HTMLFormElement;
            const input = form.elements.namedItem('message') as HTMLInputElement | null;
            const text = input?.value.trim();
            if (text && this.multiplayerSocket?.readyState === WebSocket.OPEN)
            {
                this.multiplayerSocket.send(JSON.stringify({ type: 'chat', text }));
            }
            if (input) input.value = '';
            this.releaseChatFocus();
        });
    }

    attachMultiplayerSocket ()
    {
        if (!this.multiplayerSocket) return;
        this.networkMessageHandler = event =>
        {
            let message: MultiplayerMessage;
            try
            {
                message = JSON.parse(event.data) as MultiplayerMessage;
            }
            catch
            {
                return;
            }

            if (message.type === 'position' && message.slot !== undefined &&
                message.username && message.x !== undefined && message.y !== undefined)
            {
                let remote = this.remotePlayers.get(message.slot);
                if (!remote)
                {
                    const character = message.character === 'female' ? 'female' : 'male';
                    const sprite = this.add.sprite(message.x, message.y, `explorer-${character}`)
                        .setDisplaySize(68, 68).setDepth(1000);
                    const label = this.add.text(message.x, message.y - 27,
                        t('game.playerLabel', {
                            username: message.username,
                            hints: message.hintsFound || 0,
                            total: this.totalHints
                        }), {
                        fontFamily: 'Arial, sans-serif',
                        fontSize: '13px',
                        color: '#fff2d6',
                        backgroundColor: '#102119cc',
                        padding: { x: 4, y: 2 }
                    }).setOrigin(0.5).setDepth(1001);
                    remote = {
                        sprite,
                        label,
                        username: message.username,
                        hintsFound: message.hintsFound || 0,
                        character,
                        instance: message.instance === 'interior' ? 'interior' : 'main'
                    };
                    this.remotePlayers.set(message.slot, remote);
                }
                remote.sprite.setPosition(message.x, message.y);
                const localInstance = this.interiorActive ? 'interior' : 'main';
                const visible = remote.instance === localInstance;
                remote.sprite.setVisible(visible);
                remote.label.setVisible(visible);
                const character = message.character === 'female' ? 'female' : 'male';
                if (remote.character !== character)
                {
                    remote.character = character;
                    remote.sprite.setTexture(`explorer-${character}`);
                }
                remote.label.setPosition(message.x, message.y - 27);
                remote.username = message.username;
                remote.hintsFound = message.hintsFound || 0;
                remote.instance = message.instance === 'interior' ? 'interior' : 'main';
                remote.sprite.setVisible(remote.instance === (this.interiorActive ? 'interior' : 'main'));
                remote.label.setVisible(remote.instance === (this.interiorActive ? 'interior' : 'main'));
                remote.label.setText(t('game.playerLabel', {
                    username: message.username,
                    hints: message.hintsFound || 0,
                    total: this.totalHints
                }));
            }
            else if (message.type === 'chat')
            {
                const timestamp = message.timestamp
                    ? new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                    : '';
                const chatLine = `[${timestamp}] ${message.username || t('multiplayer.player')}: ${message.text || ''}`;
                this.networkChat.push(chatLine);
                this.appendNetworkChatMessage(chatLine);
            }
            else if (message.type === 'victory' && message.username)
            {
                this.showMultiplayerVictory(message.username);
            }
            else if (message.type === 'player-left' && message.username)
            {
                this.showMessage(t('game.leftMatch', { username: message.username }), '#f4d78b');
            }
            else if (message.type === 'error' && message.text)
            {
                this.showMessage(localizeServerMessage(message.text), '#ff9b83');
            }
        };
        this.multiplayerSocket.addEventListener('message', this.networkMessageHandler);
    }

    appendNetworkChatMessage (text: string)
    {
        if (!this.chatMessagesElement) return;

        const message = document.createElement('div');
        message.className = 'multiplayer-chat-message';
        message.textContent = text;
        this.chatMessagesElement.append(message);
        this.chatMessagesElement.scrollTop = this.chatMessagesElement.scrollHeight;
    }

    showMultiplayerVictory (username: string)
    {
        if (this.gameComplete) return;
        stopLoopingSfx();
        stopSceneMusic();
        this.victoryUsername = username;
        this.gameComplete = true;
        this.player.setVelocity(0, 0);
        playOptionalSound(this, this.christmasMode ? 'xmas_gift_open' : 'victory');
        this.victoryPanel = this.add.container(this.scale.width / 2, this.scale.height / 2);
        const panelWidth = Math.min(700, this.scale.width - 32);
        this.victoryPanel.add(this.add.rectangle(0, 0, panelWidth, 270, 0x101b16, 0.97)
            .setStrokeStyle(3, 0xc5ad75));
        this.victoryPanel.add(this.add.text(0, -82, t('game.victoryTitle', { username }), {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: `${Math.min(34, this.scale.width * 0.055)}px`,
            color: '#ffe28a',
            align: 'center',
            wordWrap: { width: panelWidth - 36 }
        }).setOrigin(0.5));
        this.victoryPanel.add(this.add.text(0, -32, t('game.victoryMessage'), {
            fontFamily: 'Arial, sans-serif',
            fontSize: '20px',
            color: '#f4e9c7',
            align: 'center'
        }).setOrigin(0.5));
        this.victoryPanel.add(this.add.text(0, 8, t('game.victorySummary', { username }), {
            fontFamily: 'Arial, sans-serif',
            fontSize: '16px',
            color: '#d5ddcb',
            align: 'center',
            wordWrap: { width: panelWidth - 48 }
        }).setOrigin(0.5));

        const addButton = (label: string, x: number, action: () => void) =>
        {
            const button = this.add.text(x, 82, label, {
                fontFamily: 'Arial Black, sans-serif',
                fontSize: '16px',
                color: '#17283b',
                backgroundColor: '#c5ad75',
                padding: { x: 15, y: 10 }
            }).setOrigin(0.5).setInteractive({ useHandCursor: true });
            button.on('pointerdown', action);
            this.victoryPanel!.add(button);
        };
        addButton(t('game.returnMenu'), -105, () => this.scene.start('MainMenu'));
        addButton(t('game.playAgain'), 105, () => this.scene.start('Multiplayer'));
        this.victoryPanel.setScrollFactor(0).setDepth(7000);
        this.layoutUi(this.scale.width, this.scale.height);
    }

    layoutMultiplayerChat (width: number, height: number)
    {
        this.networkChatPanel?.setPosition(width - 180, height - 108);
        this.networkChatMessages?.setPosition(width - 180, height - 108);
        this.networkChatInput?.setPosition(width - 180, height - 43);
    }

    changeScene ()
    {
        this.scene.start('GameOver');
    }
}
