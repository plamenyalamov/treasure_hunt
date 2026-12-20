import * as Phaser from 'phaser';
import { Scene } from 'phaser';

export class Preloader extends Scene
{
    background!: Phaser.GameObjects.Image;
    progressOutline!: Phaser.GameObjects.Rectangle;
    progressBar!: Phaser.GameObjects.Rectangle;
    progress = 0;

    constructor ()
    {
        super('Preloader');
    }

    init ()
    {
        this.progress = 0;
        this.background = this.add.image(0, 0, 'background');
        this.progressOutline = this.add.rectangle(0, 0, 468, 32).setStrokeStyle(1, 0xffffff);
        this.progressBar = this.add.rectangle(0, 0, 4, 28, 0xffffff).setOrigin(0, 0.5);
        this.layout(this.scale.width, this.scale.height);

        this.load.on('progress', (progress: number) =>
        {
            this.progress = progress;
            this.layout(this.scale.width, this.scale.height);
        });
        this.scale.on('resize', this.handleResize, this);
        this.events.once('shutdown', () =>
        {
            this.scale.off('resize', this.handleResize, this);
        });
    }

    handleResize (gameSize: Phaser.Structs.Size)
    {
        this.layout(gameSize.width, gameSize.height);
    }

    layout (width: number, height: number)
    {
        const centerX = width / 2;
        const centerY = height / 2;
        const barWidth = Math.max(100, Math.min(468, width - 40));

        this.background.setPosition(centerX, centerY).setDisplaySize(width, height);
        this.progressOutline.setPosition(centerX, centerY).setSize(barWidth, 32);
        this.progressBar.setPosition(centerX - barWidth / 2 + 4, centerY)
            .setSize((barWidth - 8) * this.progress, 28);
    }

    preload ()
    {
        //  Load the assets for the game - Replace with your own assets
        this.load.setPath('assets');

        this.load.image('logo', 'logo.png');
        this.load.image('star', 'star.png');

    }

    create ()
    {
        //  When all the assets have loaded, it's often worth creating global objects here that the rest of the game can use.
        //  For example, you can define global animations here, so we can use them in other scenes.

        ['logo', 'star', 'background'].forEach(key =>
        {
            if (this.textures.exists(key))
            {
                this.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
            }
        });

        this.progressOutline.setVisible(false);
        this.progressBar.setVisible(false);
        this.loadOptionalAudio();
    }

    private async loadOptionalAudio ()
    {
        const audioFiles = [
            'ui_click',
            'footstep',
            'clue_pickup',
            'map_open',
            'trap_hit',
            'player_death',
            'victory',
            'bg_jungle',
            'hard_enter',
            'hard_trap_hit',
            'hard_ambient',
            'xmas_ambient',
            'xmas_gift_open'
        ];

        const available: string[] = [];
        await Promise.all(audioFiles.map(async key =>
        {
            try
            {
                const response = await fetch(`assets/sounds/${key}.mp3`, {
                    method: 'HEAD',
                    cache: 'no-store'
                });
                const contentType = response.headers.get('content-type') || '';
                if (response.ok && contentType.includes('audio'))
                {
                    available.push(key);
                }
            }
            catch
            {
                // Optional MP3s are allowed to be absent.
            }
        }));

        if (available.length === 0)
        {
            this.scene.start('MainMenu');
            return;
        }

        available.forEach(key =>
        {
            // TODO: Place <filename>.mp3 in assets/sounds/.
            this.load.audio(key, `sounds/${key}.mp3`);
        });
        this.load.once('complete', () => this.scene.start('MainMenu'));
        this.load.start();
    }
}
