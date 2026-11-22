import { GameObjects, Scene } from 'phaser';

import { EventBus } from '../EventBus';

export class MainMenu extends Scene
{
    background: GameObjects.Image;
    title: GameObjects.Text;
    settingsPanel?: GameObjects.Container;

    constructor ()
    {
        super('MainMenu');
    }

    create ()
    {
        this.background = this.add.image(512, 384, 'background').setTint(0x3f4f48);
        this.add.rectangle(512, 384, 1024, 768, 0x0a120e, 0.38);

        this.title = this.add.text(512, 175, 'EMBER ISLANDS', {
            fontFamily: 'Arial Black, Impact, sans-serif',
            fontSize: '58px',
            color: '#f4e9c7',
            stroke: '#1a241e',
            strokeThickness: 12,
            align: 'center'
        }).setOrigin(0.5).setDepth(100);

        this.add.text(512, 231, 'TREASURE HUNT', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '18px',
            color: '#bdcdb8',
            stroke: '#1a241e',
            strokeThickness: 4,
            letterSpacing: 7,
            align: 'center'
        }).setOrigin(0.5).setDepth(100);

        this.createMenuButton(512, 338, 'Singleplayer', () => this.startGame('single'));
        this.createMenuButton(512, 414, 'Multiplayer', () => this.startGame('multi'));
        this.createMenuButton(512, 490, 'Settings', () => this.openSettings());
        this.createMenuButton(512, 566, 'Quit', () => this.quitGame());

        this.input.keyboard?.on('keydown-ESC', () =>
        {
            if (this.settingsPanel)
            {
                this.closeSettings();
            }
        });

        EventBus.emit('current-scene-ready', this);
    }

    createMenuButton (x: number, y: number, label: string, action: () => void)
    {
        const container = this.add.container(x, y);
        const shadow = this.add.rectangle(3, 5, 390, 58, 0x08100c, 0.72);
        const border = this.add.rectangle(0, 0, 390, 58, 0xc5ad75);
        const fill = this.add.rectangle(0, 0, 382, 50, 0x27382f);
        const text = this.add.text(0, -1, label, {
            fontFamily: 'Arial, sans-serif',
            fontSize: '25px',
            color: '#f1ead5',
            align: 'center'
        }).setOrigin(0.5);

        container.add([shadow, border, fill, text]);
        container.setSize(390, 58);
        container.setInteractive({ useHandCursor: true });
        container.on('pointerover', () =>
        {
            fill.setFillStyle(0x526456);
            border.setFillStyle(0xe4c98a);
            text.setColor('#ffffff');
        });
        container.on('pointerout', () =>
        {
            fill.setFillStyle(0x27382f);
            border.setFillStyle(0xc5ad75);
            text.setColor('#f1ead5');
        });
        container.on('pointerdown', action);
    }

    startGame (mode: 'single' | 'multi')
    {
        this.registry.set('gameMode', mode);
        this.scene.start('Game');
    }

    openSettings ()
    {
        if (this.settingsPanel)
        {
            return;
        }

        const panel = this.add.container(512, 384);
        const backdrop = this.add.rectangle(0, 0, 1024, 768, 0x07100c, 0.72);
        const frame = this.add.rectangle(0, 0, 520, 330, 0xb49b68);
        const fill = this.add.rectangle(0, 0, 512, 322, 0x1d3027);
        const heading = this.add.text(0, -112, 'Settings', {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: '34px',
            color: '#f4e9c7',
            align: 'center'
        }).setOrigin(0.5);

        const volume = this.add.text(0, -36, 'Master Volume  100%', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '22px',
            color: '#dbe2d3',
            align: 'center'
        }).setOrigin(0.5);

        const controls = this.add.text(0, 12, 'Controls  WASD / ARROW KEYS', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '18px',
            color: '#aebdab',
            align: 'center'
        }).setOrigin(0.5);

        panel.add([backdrop, frame, fill, heading, volume, controls]);
        panel.setDepth(500);

        const close = this.add.container(0, 140);
        const closeBorder = this.add.rectangle(0, 0, 220, 48, 0xc5ad75);
        const closeFill = this.add.rectangle(0, 0, 212, 40, 0x394d40);
        const closeText = this.add.text(0, 0, 'Back', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '20px',
            color: '#f1ead5'
        }).setOrigin(0.5);
        close.add([closeBorder, closeFill, closeText]);
        close.setSize(220, 48);
        close.setInteractive({ useHandCursor: true });
        close.on('pointerover', () => closeFill.setFillStyle(0x526456));
        close.on('pointerout', () => closeFill.setFillStyle(0x394d40));
        close.on('pointerdown', () => this.closeSettings());
        close.setDepth(501);

        panel.add(close);
        this.settingsPanel = panel;
    }

    closeSettings ()
    {
        this.settingsPanel?.destroy();
        this.settingsPanel = undefined;
    }

    quitGame ()
    {
        window.close();

        if (!window.closed)
        {
            this.add.rectangle(512, 384, 1024, 768, 0x0a120e, 0.92).setDepth(700);
            this.add.text(512, 384, 'Close this tab to quit', {
                fontFamily: 'Arial, sans-serif',
                fontSize: '30px',
                color: '#f1ead5',
                align: 'center'
            }).setOrigin(0.5).setDepth(701);
        }
    }
}
