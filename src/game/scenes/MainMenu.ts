import { GameObjects, Scene } from 'phaser';

import { EventBus } from '../EventBus';

export class MainMenu extends Scene
{
    background!: GameObjects.Graphics;
    title: GameObjects.Text;
    menuButtons: GameObjects.Container[] = [];
    settingsPanel?: GameObjects.Container;
    quitPanel?: GameObjects.Container;

    constructor ()
    {
        super('MainMenu');
    }

    create ()
    {
        this.background = this.add.graphics().setDepth(-10);
        this.drawBackground(this.scale.width, this.scale.height);

        this.title = this.add.text(512, 175, 'TREASURE HUNT', {
            fontFamily: 'Arial Black, Impact, sans-serif',
            fontSize: '58px',
            color: '#f4e9c7',
            stroke: '#c5ad75',
            strokeThickness: 7,
            align: 'center'
        }).setOrigin(0.5).setDepth(100);

        this.menuButtons = [
            this.createMenuButton('Singleplayer', () => this.startGame('single')),
            this.createMenuButton('Multiplayer', () => this.startGame('multi')),
            this.createMenuButton('Settings', () => this.openSettings()),
            this.createMenuButton('Quit', () => this.quitGame())
        ];
        this.layoutMenu(this.scale.width, this.scale.height);
        this.scale.on('resize', this.handleResize, this);
        this.events.once('shutdown', () =>
        {
            this.scale.off('resize', this.handleResize, this);
        });

        this.input.keyboard?.on('keydown-ESC', () =>
        {
            if (this.settingsPanel)
            {
                this.closeSettings();
            }
        });

        EventBus.emit('current-scene-ready', this);
    }

    drawBackground (width: number, height: number)
    {
        this.background.clear();
        this.background.fillGradientStyle(0x07152f, 0x101b34, 0x59351d, 0x9a6228, 1);
        this.background.fillRect(0, 0, width, height);
    }

    handleResize (gameSize: Phaser.Structs.Size)
    {
        this.layoutMenu(gameSize.width, gameSize.height);
    }

    layoutMenu (width: number, height: number)
    {
        const scale = Math.min(1, width / 500, height / 680);
        const centerX = width / 2;
        const titleY = height * 0.23;
        const buttonStartY = height * 0.44;
        const buttonSpacing = Math.min(76, height * 0.1);

        this.drawBackground(width, height);
        this.title.setPosition(centerX, titleY).setFontSize(Math.min(58, width * 0.09));
        this.menuButtons.forEach((button, index) =>
        {
            button.setPosition(centerX, buttonStartY + index * buttonSpacing);
            button.setScale(scale);
        });

        if (this.settingsPanel)
        {
            this.settingsPanel.setPosition(centerX, height / 2);
            (this.settingsPanel.getAt(0) as GameObjects.Rectangle).setSize(width, height);
        }

        if (this.quitPanel)
        {
            this.quitPanel.setPosition(centerX, height / 2);
            (this.quitPanel.getAt(0) as GameObjects.Rectangle).setSize(width, height);
        }
    }

    createMenuButton (label: string, action: () => void)
    {
        const container = this.add.container(0, 0);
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
        return container;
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

        const panel = this.add.container(this.scale.width / 2, this.scale.height / 2);
        const backdrop = this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0x07100c, 0.72);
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

        if (!window.closed && !this.quitPanel)
        {
            this.quitPanel = this.add.container(this.scale.width / 2, this.scale.height / 2);
            this.quitPanel.add(this.add.rectangle(
                0, 0, this.scale.width, this.scale.height, 0x0a120e, 0.92
            ));
            this.quitPanel.add(this.add.text(0, 0, 'Close this tab to quit', {
                fontFamily: 'Arial, sans-serif',
                fontSize: '30px',
                color: '#f1ead5',
                align: 'center'
            }).setOrigin(0.5));
            this.quitPanel.setDepth(700);
        }
    }
}
