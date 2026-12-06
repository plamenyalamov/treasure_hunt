import { EventBus } from '../EventBus';
import * as Phaser from 'phaser';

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
    playerStart = { x: 480, y: 1900 };
    camera: Phaser.Cameras.Scene2D.Camera;
    player!: Phaser.Physics.Arcade.Sprite;
    cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
    moveKeys!: {
        W: Phaser.Input.Keyboard.Key;
        A: Phaser.Input.Keyboard.Key;
        S: Phaser.Input.Keyboard.Key;
        D: Phaser.Input.Keyboard.Key;
    };
    treasures!: Phaser.Physics.Arcade.StaticGroup;
    obstacles!: Phaser.Physics.Arcade.StaticGroup;
    collected = 0;
    totalTreasures = 20;
    treasureText!: Phaser.GameObjects.Text;
    modeText!: Phaser.GameObjects.Text;

    constructor ()
    {
        super('Game');
    }

    create ()
    {
        this.collected = 0;
        this.camera = this.cameras.main;
        this.camera.setBackgroundColor(0x3d6b4a);

        this.physics.world.setBounds(0, 0, this.mapWidth, this.mapHeight);
        this.createTextures();
        this.createMap();
        this.createObstacles();
        this.createTreasures();
        this.createPlayer();
        this.createHud();

        this.physics.add.collider(this.player, this.obstacles);
        this.physics.add.overlap(this.player, this.treasures, (_player, treasure) =>
        {
            this.collectTreasure(treasure as Phaser.Physics.Arcade.Sprite);
        });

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

        this.input.keyboard!.on('keydown-ESC', () =>
        {
            this.scene.start('MainMenu');
        });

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
    }

    createMap ()
    {
        this.riverPhase = Math.random() * Math.PI * 2;
        this.riverPhase2 = Math.random() * Math.PI * 2;
        this.bridges = [];
        this.featurePositions = [];

        const map = this.make.graphics({ x: 0, y: 0 });
        map.fillStyle(0x5f805e);
        map.fillRect(0, 0, this.mapWidth, this.mapHeight);

        for (let y = 0; y < this.mapHeight; y += 64)
        {
            for (let x = 0; x < this.mapWidth; x += 64)
            {
                const shade = Math.random() < 0.5 ? 0x668a61 : 0x5b8058;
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
        this.drawRiverStroke(map, riverPoints, this.riverWidth + 100, 0x9b8659);
        this.drawRiverStroke(map, riverPoints, this.riverWidth, 0x397d83);
        this.drawRiverStroke(map, riverPoints, 14, 0x78aaa3, 0.65);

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
        for (const bridge of this.bridges)
        {
            map.fillStyle(0x463c2d);
            map.fillRect(bridge.x - deckWidth / 2 - 8, bridge.y - deckLength / 2 - 8, deckWidth + 16, deckLength + 16);
            map.fillStyle(0x8a7049);
            map.fillRect(bridge.x - deckWidth / 2, bridge.y - deckLength / 2, deckWidth, deckLength);
            map.fillStyle(0x604c34);
            map.fillRect(bridge.x - deckWidth / 2 + 8, bridge.y - deckLength / 2, 8, deckLength);
            map.fillRect(bridge.x + deckWidth / 2 - 16, bridge.y - deckLength / 2, 8, deckLength);

            map.lineStyle(3, 0x59462f, 0.9);
            for (let y = bridge.y - deckLength / 2 + 8; y < bridge.y + deckLength / 2; y += 18)
            {
                map.lineBetween(bridge.x - deckWidth / 2 + 18, y, bridge.x + deckWidth / 2 - 18, y);
            }
        }
    }

    drawRailroad (map: Phaser.GameObjects.Graphics)
    {
        let previousY = 0;
        let previousX = this.mapWidth * 0.48;
        for (let y = 0; y <= this.mapHeight; y += 28)
        {
            const x = this.mapWidth * 0.48 + Math.sin(y / 290 + this.riverPhase2) * 150;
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

        this.addLandmark(this.planePosition, 'crashed-plane', 120, 120, 86, 76);
        this.addLandmark(this.portPosition, 'port', 128, 120, 112, 95);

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

    createTreasures ()
    {
        this.treasures = this.physics.add.staticGroup();
        const positions: Array<{ x: number; y: number }> = [];
        for (let attempts = 0; positions.length < this.totalTreasures && attempts < 1200; attempts++)
        {
            const position = this.randomLandPosition();
            if (this.isNearFeature(position.x, position.y, 90)) continue;
            if (positions.some(treasure => Phaser.Math.Distance.Between(
                treasure.x, treasure.y, position.x, position.y
            ) < 190)) continue;
            positions.push(position);
        }

        positions.forEach(({ x, y }, index) =>
        {
            const treasure = this.treasures.create(x, y, 'treasure') as Phaser.Physics.Arcade.Sprite;
            treasure.setData('index', index);
            treasure.setDepth(y);
            treasure.refreshBody();

            this.tweens.add({
                targets: treasure,
                y: y - 7,
                duration: 700,
                yoyo: true,
                repeat: -1,
                ease: 'Sine.easeInOut'
            });
        });

        this.totalTreasures = positions.length;
    }

    createPlayer ()
    {
        this.player = this.physics.add.sprite(this.playerStart.x, this.playerStart.y, 'player');
        this.player.setCollideWorldBounds(true);
        this.player.setDepth(1000);
        this.player.setCircle(13, 3, 3);
    }

    createHud ()
    {
        const mode = this.registry.get('gameMode') === 'multi' ? 'MULTIPLAYER' : 'SINGLEPLAYER';
        this.add.rectangle(512, 58, 318, 72, 0x102119, 0.9)
            .setOrigin(0.5)
            .setScrollFactor(0)
            .setDepth(2000);

        this.modeText = this.add.text(512, 38, mode, {
            fontFamily: 'Arial, sans-serif',
            fontSize: '13px',
            color: '#c1cdaa',
            letterSpacing: 2,
            align: 'center'
        }).setOrigin(0.5).setScrollFactor(0).setDepth(2001);

        this.treasureText = this.add.text(512, 66, `Treasures  0 / ${this.totalTreasures}`, {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: '24px',
            color: '#f4d78b',
            align: 'center'
        }).setOrigin(0.5).setScrollFactor(0).setDepth(2001);

        this.add.text(512, 736, 'WASD / ARROWS  Move     ESC  Menu', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '14px',
            color: '#edf1df',
            backgroundColor: '#102119cc',
            padding: { x: 12, y: 7 },
            align: 'center'
        }).setOrigin(0.5).setScrollFactor(0).setDepth(2001);
    }

    collectTreasure (treasure: Phaser.Physics.Arcade.Sprite)
    {
        if (!treasure.active) return;

        treasure.disableBody(true, true);
        this.collected++;
        this.treasureText.setText(`Treasures  ${this.collected} / ${this.totalTreasures}`);

        const message = this.add.text(this.player.x, this.player.y - 40, '+ Treasure', {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: '18px',
            color: '#ffe28a',
            stroke: '#2e2819',
            strokeThickness: 4
        }).setOrigin(0.5).setDepth(2000);

        this.tweens.add({
            targets: message,
            y: message.y - 35,
            alpha: 0,
            duration: 900,
            onComplete: () => message.destroy()
        });

        if (this.collected === this.totalTreasures)
        {
            this.add.rectangle(512, 384, 510, 150, 0x101b16, 0.94)
                .setScrollFactor(0)
                .setDepth(3000);
            this.add.text(512, 365, 'Island complete!', {
                fontFamily: 'Arial Black, sans-serif',
                fontSize: '38px',
                color: '#ffe28a',
                align: 'center'
            }).setOrigin(0.5).setScrollFactor(0).setDepth(3001);
            this.add.text(512, 420, 'All treasures collected', {
                fontFamily: 'Arial, sans-serif',
                fontSize: '18px',
                color: '#d5ddcb',
                align: 'center'
            }).setOrigin(0.5).setScrollFactor(0).setDepth(3001);
        }
    }

    update ()
    {
        if (!this.player) return;

        const left = this.cursors.left.isDown || this.moveKeys.A.isDown;
        const right = this.cursors.right.isDown || this.moveKeys.D.isDown;
        const up = this.cursors.up.isDown || this.moveKeys.W.isDown;
        const down = this.cursors.down.isDown || this.moveKeys.S.isDown;

        const velocity = 220;
        let x = 0;
        let y = 0;

        if (left) x -= velocity;
        else if (right) x += velocity;

        if (up) y -= velocity;
        else if (down) y += velocity;

        if (x !== 0 && y !== 0)
        {
            x *= 0.707;
            y *= 0.707;
        }

        this.player.setVelocity(x, y);
    }

    changeScene ()
    {
        this.scene.start('GameOver');
    }
}
