import { EventBus } from '../EventBus';
import * as Phaser from 'phaser';
import { localizeServerMessage, t } from '../i18n';
import { createGameHudControls, GameHudControls } from '../gameHud';
import {
    createLeaveConfirmationModal,
    createSettingsModal,
    ModalController,
    SettingsModal
} from '../settingsModal';

type ClueSite = {
    position: { x: number; y: number };
    riddleKey: 'game.clueRiver' | 'game.clueTracks' | 'game.cluePlane' |
        'game.clueBrokenBridge' | 'game.clueTwinBridge' | 'game.clueVillage';
    riddle: string;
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
    totalHints = 5;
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
    hintsFound = 0;
    clueSites: ClueSite[] = [];
    clueRoute: ClueSite[] = [];
    hintPositions: Array<{ x: number; y: number }> = [];
    finalTreasurePosition = { x: 0, y: 0 };
    gameStarted = false;
    gameComplete = false;
    hintCounter!: Phaser.GameObjects.Text;
    hintStatus!: Phaser.GameObjects.Text;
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
        sprite: Phaser.GameObjects.Arc;
        label: Phaser.GameObjects.Text;
        username: string;
        hintsFound: number;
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

    constructor ()
    {
        super('Game');
    }

    create ()
    {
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
            this.mapWidth = 3072;
            this.mapHeight = 2304;
            this.riverWidth = 190;
            this.playerStart = { x: 480, y: 1900 };
        }
        this.hintsFound = 0;
        this.remotePlayers.clear();
        this.networkChat = [];
        this.victoryPanel = undefined;
        this.deviceMode = this.registry.get('deviceMode') === 'mobile' ? 'mobile' : 'pc';
        this.gameStarted = false;
        this.gameComplete = false;
        this.camera = this.cameras.main;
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
        this.createPlayer();
        this.createHud();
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
        this.gameHud = createGameHudControls(
            () => this.openLeaveConfirmation(),
            () => this.openGameSettings()
        );
        this.layoutUi(this.scale.width, this.scale.height);
        this.scale.on('resize', this.handleResize, this);
        this.events.once('shutdown', () =>
        {
            this.scale.off('resize', this.handleResize, this);
            this.input.off('pointerdown', this.handleTouchPointerDown, this);
            this.input.off('pointermove', this.handleTouchPointerMove, this);
            this.input.off('pointerup', this.handleTouchPointerUp, this);
            this.input.off('pointerupoutside', this.handleTouchPointerUp, this);
            this.input.keyboard!.off('keydown', this.handleChatHotkey, this);
            this.input.keyboard!.off('keydown-ESC', this.handleGameEscape, this);
            this.settingsModal?.close();
            this.leaveModal?.close();
            this.gameHud?.destroy();
            this.gameHud = undefined;
            this.multiplayerSocket?.removeEventListener('message', this.networkMessageHandler!);
            this.multiplayerSocket?.close();
            if (this.chatOutsidePointerHandler)
            {
                document.removeEventListener('pointerdown', this.chatOutsidePointerHandler);
            }
            this.networkChatInput?.destroy();
            this.registry.set('multiplayerSocket', null);
        });

        this.physics.add.collider(this.player, this.obstacles);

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
        this.input.keyboard!.on('keydown-ESC', this.handleGameEscape, this);

        EventBus.emit('current-scene-ready', this);
    }

    createTextures ()
    {
        if (!this.textures.exists('player'))
        {
            const player = this.add.graphics();
            player.fillStyle(0x17241d);
            player.fillCircle(16, 16, 16);
            player.fillStyle(0x5e8f70);
            player.fillCircle(16, 16, 12);
            player.fillStyle(0xd9c58b);
            player.fillCircle(16, 12, 5);
            player.fillStyle(0x26362d);
            player.fillRect(8, 16, 16, 12);
            player.generateTexture('player', 32, 32);
            player.destroy();
        }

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
            const plane = this.add.graphics();
            plane.fillStyle(0x343b37);
            plane.fillRect(42, 8, 36, 104);
            plane.fillStyle(0x69736a);
            plane.fillTriangle(4, 38, 116, 48, 42, 62);
            plane.fillTriangle(22, 86, 96, 95, 42, 104);
            plane.fillStyle(0x9a4935);
            plane.fillRect(48, 18, 24, 8);
            plane.fillStyle(0x252b28);
            plane.fillCircle(60, 16, 8);
            plane.generateTexture('crashed-plane', 120, 120);
            plane.destroy();
        }

        if (!this.textures.exists('port'))
        {
            const port = this.add.graphics();
            port.fillStyle(0x644b30);
            port.fillRect(8, 54, 112, 22);
            port.fillRect(28, 72, 15, 42);
            port.fillRect(88, 72, 15, 42);
            port.fillStyle(0x8e7048);
            port.fillRect(18, 17, 58, 38);
            port.fillStyle(0x5c4230);
            port.fillTriangle(12, 19, 47, 0, 82, 19);
            port.fillStyle(0x343b37);
            port.fillRect(85, 35, 29, 19);
            port.fillStyle(0xb59a68);
            port.fillRect(28, 27, 12, 16);
            port.fillRect(51, 27, 12, 16);
            port.generateTexture('port', 128, 120);
            port.destroy();
        }

        if (!this.textures.exists('village-house'))
        {
            const house = this.add.graphics();
            house.fillStyle(0x4c3928);
            house.fillRect(12, 27, 40, 31);
            house.fillStyle(0x9a6841);
            house.fillTriangle(6, 30, 32, 7, 58, 30);
            house.fillStyle(0xc5a16b);
            house.fillRect(15, 31, 34, 24);
            house.fillStyle(0x4b3930);
            house.fillRect(28, 41, 9, 17);
            house.fillStyle(0x9bc0b2);
            house.fillRect(18, 35, 7, 8);
            house.fillRect(39, 35, 7, 8);
            house.generateTexture('village-house', 64, 64);
            house.destroy();
        }
    }

    createMap ()
    {
        this.riverPhase = Math.random() * Math.PI * 2;
        this.riverPhase2 = Math.random() * Math.PI * 2;
        this.bridges = [];
        this.featurePositions = [];

        const map = this.make.graphics({ x: 0, y: 0 });
        map.fillStyle(this.isMultiplayer ? 0x948659 : 0x5f805e);
        map.fillRect(0, 0, this.mapWidth, this.mapHeight);

        for (let y = 0; y < this.mapHeight; y += 64)
        {
            for (let x = 0; x < this.mapWidth; x += 64)
            {
                const shade = this.isMultiplayer
                    ? (Math.random() < 0.5 ? 0xa59561 : 0x91804f)
                    : (Math.random() < 0.5 ? 0x668a61 : 0x5b8058);
                map.fillStyle(shade);
                map.fillRect(x, y, 64, 64);

                if (Math.random() < 0.34)
                {
                    map.fillStyle(0x78936c, 0.35);
                    map.fillCircle(x + Math.random() * 64, y + Math.random() * 64, 2 + Math.random() * 3);
                }
            }
        }

        this.drawRailroad(map);

        const riverPoints = [];
        for (let x = 0; x <= this.mapWidth; x += 48)
        {
            riverPoints.push({ x, y: this.riverCenterY(x) });
        }
        this.drawRiverStroke(map, riverPoints, this.riverWidth + 100, this.isMultiplayer ? 0xc7a45e : 0x9b8659);
        this.drawRiverStroke(map, riverPoints, this.riverWidth, this.isMultiplayer ? 0x267d83 : 0x397d83);
        this.drawRiverStroke(map, riverPoints, 14, this.isMultiplayer ? 0x91c1a8 : 0x78aaa3, 0.65);

        this.bridges = [this.mapWidth * 0.31, this.mapWidth * 0.69].map((x) => ({
            x,
            y: this.riverCenterY(x)
        }));
        this.drawBridges(map);

        if (this.textures.exists('island-map'))
        {
            this.textures.remove('island-map');
        }
        map.generateTexture('island-map', this.mapWidth, this.mapHeight);
        map.destroy();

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
            if (Math.abs(position.y - this.riverCenterY(position.x)) > this.riverWidth / 2 + 70)
            {
                return position;
            }
        }

        return { x: this.mapWidth * 0.9, y: this.mapHeight * 0.85 };
    }

    randomPortPosition ()
    {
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

        for (let x = 20; x < this.mapWidth; x += 42)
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
        const riverPosition = this.randomRiverBankPosition();
        const railroadPosition = this.randomRailroadPosition();
        const planePosition = this.findPlaneCluePosition();

        return [
            {
                position: riverPosition,
                riddleKey: 'game.clueRiver',
                riddle: t('game.clueRiver')
            },
            {
                position: railroadPosition,
                riddleKey: 'game.clueTracks',
                riddle: t('game.clueTracks')
            },
            {
                position: planePosition,
                riddleKey: 'game.cluePlane',
                riddle: t('game.cluePlane')
            },
            {
                position: { x: this.bridges[0].x, y: this.bridges[0].y },
                riddleKey: 'game.clueBrokenBridge',
                riddle: t('game.clueBrokenBridge')
            },
            {
                position: { x: this.bridges[1].x, y: this.bridges[1].y },
                riddleKey: 'game.clueTwinBridge',
                riddle: t('game.clueTwinBridge')
            },
            {
                position: { ...this.villagePosition },
                riddleKey: 'game.clueVillage',
                riddle: t('game.clueVillage')
            }
        ];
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
            if (Math.abs(y - this.riverCenterY(position.x)) < this.riverWidth / 2 + 75) continue;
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
    }

    revealHint (index: number)
    {
        const position = this.hintPositions[index];
        if (!position) return;

        const hint = this.collectibles.create(position.x, position.y, 'treasure') as Phaser.Physics.Arcade.Sprite;
        hint.setData('type', 'hint');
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
        this.player = this.physics.add.sprite(start.x, start.y, 'player');
        this.player.setCollideWorldBounds(true);
        this.player.setDepth(1000);
        this.player.setCircle(13, 3, 3);
    }

    createHud ()
    {
        const mode = this.isMultiplayer
            ? t('game.modeMulti', { username: this.multiplayerUsername })
            : t('game.modeSingle');
        this.hudBackground = this.add.rectangle(512, 70, 720, 132, 0x102119, 0.9)
            .setOrigin(0.5)
            .setScrollFactor(0)
            .setDepth(5000);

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

        this.hintStatus = this.add.text(512, 88, this.clueRoute[0].riddle, {
            fontFamily: 'Arial, sans-serif',
            fontSize: '12px',
            color: '#edf1df',
            align: 'center',
            wordWrap: { width: 680 }
        }).setOrigin(0.5).setScrollFactor(0).setDepth(5001);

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
            this.add.text(0, 57, this.clueRoute[0].riddle, {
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
        this.layoutUi(gameSize.width, gameSize.height);
    }

    layoutUi (width: number, height: number)
    {
        const centerX = width / 2;
        const hudInset = width < 560 ? 112 : 0;
        const hudCenterX = centerX + hudInset / 2;
        const hudWidth = Math.max(160, Math.min(720, width - 24 - hudInset));
        this.hudBackground.setPosition(hudCenterX, 70).setSize(hudWidth, 132);
        this.modeText.setPosition(hudCenterX, 20);
        this.hintCounter.setPosition(hudCenterX, 48);
        this.hintStatus.setPosition(hudCenterX, 88).setWordWrapWidth(hudWidth - 32);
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
        this.settingsModal = createSettingsModal(
            this.deviceMode,
            () =>
            {
                this.refreshLocalizedUi();
                this.gameHud?.refresh();
            },
            () =>
            {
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
        for (const site of this.clueRoute)
        {
            site.riddle = t(site.riddleKey);
        }
        this.modeText.setText(this.isMultiplayer
            ? t('game.modeMulti', { username: this.multiplayerUsername })
            : t('game.modeSingle'));
        this.hintCounter.setText(t('game.hints', {
            found: this.hintsFound,
            total: this.totalHints
        }));
        const riddle = this.gameComplete
            ? t('game.treasureFound')
            : this.hintsFound < this.hintPositions.length
                ? this.clueRoute[this.hintsFound].riddle
                : this.isMultiplayer
                    ? t('game.finalRiddle')
                    : this.clueRoute[this.hintsFound].riddle;
        this.hintStatus.setText(riddle);
        this.controlsHint.setText([
            t('game.movePc'),
            t('game.interact'),
            ...(this.isMultiplayer ? [t('game.chatHint')] : [])
        ].join('\n'));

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
                this.clueRoute[0].riddle,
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
            target instanceof Element && target.closest('.hud-controls, .game-modal') !== null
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
            this.interactionPrompt.setText(this.deviceMode === 'pc'
                ? t('game.collectPc')
                : t('game.collectMobile'));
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

        collectible.disableBody(true, true);

        if (collectible.getData('type') === 'hint')
        {
            this.hintsFound++;
            this.hintCounter.setText(t('game.hints', { found: this.hintsFound, total: this.totalHints }));

            if (this.hintsFound < this.hintPositions.length)
            {
                const nextRiddle = this.clueRoute[this.hintsFound].riddle;
                this.revealHint(this.hintsFound);
                this.hintStatus.setText(nextRiddle);
                this.showMessage(t('game.newRiddle'), '#ffe28a');
            }
            else
            {
                this.revealFinalTreasure();
                this.hintStatus.setText(this.isMultiplayer ? t('game.finalRiddle') : this.clueRoute[this.hintsFound].riddle);
                this.showMessage(t('game.finalRiddleRevealed'), '#ffe28a');
            }

            return;
        }

        if (this.isMultiplayer)
        {
            this.multiplayerSocket?.send(JSON.stringify({ type: 'claim-treasure' }));
            return;
        }

        this.gameComplete = true;
        this.player.setVelocity(0, 0);
        this.hintStatus.setText(t('game.treasureFound'));
        this.showMessage(t('game.youFoundTreasure'), '#ffe28a');

        this.completionPanel = this.add.container(this.scale.width / 2, this.scale.height / 2);
        this.completionPanel.add(this.add.rectangle(0, 0, 510, 150, 0x101b16, 0.94));
        this.completionPanel.add(this.add.text(0, -19, t('game.islandComplete'), {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: '38px',
            color: '#ffe28a',
            align: 'center'
        }).setOrigin(0.5));
        this.completionPanel.add(this.add.text(0, 36, t('game.youFoundTreasure'), {
            fontFamily: 'Arial, sans-serif',
            fontSize: '18px',
            color: '#d5ddcb',
            align: 'center'
        }).setOrigin(0.5));
        this.completionPanel.setScrollFactor(0).setDepth(6000);
        this.layoutUi(this.scale.width, this.scale.height);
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
        if (!this.player || this.gameComplete) return;
        if (this.portraitMode)
        {
            this.player.setVelocity(0, 0);
            return;
        }
        if (!this.gameStarted)
        {
            this.player.setVelocity(0, 0);
            return;
        }
        if (this.gameModalOpen)
        {
            this.player.setVelocity(0, 0);
            return;
        }
        if (this.isChatInputFocused())
        {
            this.player.setVelocity(0, 0);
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

        this.player.setVelocity(x, y);
        if (this.isMultiplayer && this.multiplayerSocket?.readyState === WebSocket.OPEN &&
            this.time.now - this.lastPositionSentAt >= 50)
        {
            this.lastPositionSentAt = this.time.now;
            this.multiplayerSocket.send(JSON.stringify({
                type: 'position',
                x: this.player.x,
                y: this.player.y,
                hintsFound: this.hintsFound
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
                    const sprite = this.add.circle(message.x, message.y, 13, 0xd9895b)
                        .setStrokeStyle(3, 0xf4e9c7).setDepth(1000);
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
                        hintsFound: message.hintsFound || 0
                    };
                    this.remotePlayers.set(message.slot, remote);
                }
                remote.sprite.setPosition(message.x, message.y);
                remote.label.setPosition(message.x, message.y - 27);
                remote.username = message.username;
                remote.hintsFound = message.hintsFound || 0;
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
        this.victoryUsername = username;
        this.gameComplete = true;
        this.player.setVelocity(0, 0);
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
