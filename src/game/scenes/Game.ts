import { EventBus } from '../EventBus';
import * as Phaser from 'phaser';

export class Game extends Phaser.Scene
{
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
    totalTreasures = 12;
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

        this.physics.world.setBounds(0, 0, 2048, 1536);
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
        this.cameras.main.setBounds(0, 0, 2048, 1536);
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
    }

    createMap ()
    {
        const map = this.make.graphics({ x: 0, y: 0 });
        map.fillStyle(0x5f805e);
        map.fillRect(0, 0, 2048, 1536);

        for (let y = 0; y < 1536; y += 64)
        {
            for (let x = 0; x < 2048; x += 64)
            {
                const shade = ((x / 64 + y / 64) % 2 === 0) ? 0x668a61 : 0x5b8058;
                map.fillStyle(shade);
                map.fillRect(x, y, 64, 64);

                if ((x * 7 + y * 3) % 5 === 0)
                {
                    map.fillStyle(0x78936c, 0.35);
                    map.fillCircle(x + 18, y + 22, 3);
                    map.fillCircle(x + 44, y + 48, 2);
                }
            }
        }

        // Wide path across the island.
        map.fillStyle(0xb5a875);
        map.fillRect(0, 680, 2048, 150);
        map.fillStyle(0xc7b986);
        map.fillRect(0, 710, 2048, 90);

        // Secondary path.
        map.fillStyle(0xb0a36f);
        map.fillRect(930, 0, 130, 1536);
        map.fillStyle(0xc1b485);
        map.fillRect(958, 0, 74, 1536);

        // Pond and shoreline.
        map.fillStyle(0x9b8659);
        map.fillEllipse(1640, 390, 520, 330);
        map.fillStyle(0x4d7f79);
        map.fillEllipse(1640, 390, 470, 280);
        map.fillStyle(0x79a59a, 0.75);
        map.fillEllipse(1590, 350, 150, 50);

        map.generateTexture('island-map', 2048, 1536);
        map.destroy();

        this.add.image(1024, 768, 'island-map').setDepth(-10);
    }

    createObstacles ()
    {
        this.obstacles = this.physics.add.staticGroup();
        const blockedAreas = [
            { x: 1640, y: 390, width: 520, height: 330 },
            { x: 930, y: 680, width: 150, height: 150 }
        ];

        const positions = [
            [180, 220], [310, 300], [520, 180], [680, 410], [150, 540],
            [390, 620], [760, 260], [820, 560], [1120, 220], [1280, 340],
            [1400, 610], [1740, 760], [1880, 980], [1560, 1180], [1320, 1380],
            [1120, 1120], [820, 1260], [560, 1080], [250, 1280], [180, 920],
            [430, 900], [720, 950], [1200, 760], [1460, 950], [1780, 1320]
        ];

        for (const [x, y] of positions)
        {
            const inPond = blockedAreas.some(area =>
                x > area.x - area.width / 2 - 40 &&
                x < area.x + area.width / 2 + 40 &&
                y > area.y - area.height / 2 - 40 &&
                y < area.y + area.height / 2 + 40
            );
            if (inPond) continue;

            const isRock = (x + y) % 3 === 0;
            const obstacle = this.obstacles.create(x, y, isRock ? 'rock' : 'tree') as Phaser.Physics.Arcade.Sprite;
            obstacle.setDepth(y);
            obstacle.refreshBody();
        }
    }

    createTreasures ()
    {
        this.treasures = this.physics.add.staticGroup();
        const positions = [
            [220, 340], [430, 190], [700, 520], [870, 810],
            [1080, 300], [1210, 620], [1360, 840], [1510, 1300],
            [1780, 1080], [1880, 720], [620, 1390], [300, 1120]
        ];

        positions.forEach(([x, y], index) =>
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
        this.player = this.physics.add.sprite(512, 755, 'player');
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
