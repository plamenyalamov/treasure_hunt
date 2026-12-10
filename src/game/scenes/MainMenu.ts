import { GameObjects, Scene } from 'phaser';
import * as Phaser from 'phaser';

import { EventBus } from '../EventBus';
import { t } from '../i18n';
import { createSettingsModal, SettingsModal } from '../settingsModal';

export class MainMenu extends Scene
{
    background!: GameObjects.Graphics;
    title: GameObjects.Text;
    versionTag!: GameObjects.Text;
    menuButtons: GameObjects.Container[] = [];
    settingsModal?: SettingsModal;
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
            this.createMenuButton(t('menu.singleplayer'), () => this.startGame('single')),
            this.createMenuButton(t('menu.multiplayer'), () => this.startGame('multi')),
            this.createMenuButton(t('menu.settings'), () => this.openSettings()),
            this.createMenuButton(t('menu.quit'), () => this.quitGame())
        ];
        this.versionTag = this.add.text(0, 0, 'V 0.8.2 beta', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '14px',
            color: '#f4e9c7',
            backgroundColor: '#101b34aa',
            padding: { x: 8, y: 4 }
        }).setOrigin(1, 1).setAlpha(0.82).setDepth(100);
        this.layoutMenu(this.scale.width, this.scale.height);
        this.scale.on('resize', this.handleResize, this);
        this.events.once('shutdown', () =>
        {
            this.scale.off('resize', this.handleResize, this);
            this.input.keyboard?.off('keydown-ESC', this.handleEscape, this);
            this.settingsModal?.close();
        });

        this.input.keyboard?.on('keydown-ESC', this.handleEscape, this);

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
            button.setData('baseScale', scale);
            button.setScale(scale);
        });
        this.versionTag.setPosition(width - 18, height - 14)
            .setFontSize(Math.max(12, Math.min(15, width * 0.015)));

        if (this.quitPanel)
        {
            this.quitPanel.setPosition(centerX, height / 2);
            (this.quitPanel.getAt(0) as GameObjects.Rectangle).setSize(width, height);
        }
    }

    createMenuButton (label: string, action: () => void)
    {
        const container = this.add.container(0, 0);
        const shadow = this.add.graphics();
        shadow.fillStyle(0x050c16, 0.35);
        shadow.fillRoundedRect(-192, -23, 390, 58, 14);
        const face = this.add.graphics();
        const text = this.add.text(0, -1, label, {
            fontFamily: 'Arial, sans-serif',
            fontSize: '25px',
            color: '#fff3d8',
            align: 'center'
        }).setOrigin(0.5);

        const drawButton = (state: 'rest' | 'hover' | 'active') =>
        {
            face.clear();
            const colors = state === 'hover'
                ? [0x52667c, 0x354c63, 0x967447, 0x735b3d]
                : state === 'active'
                    ? [0x35475d, 0x283c53, 0x765a37, 0x5b452d]
                    : [0x40566e, 0x2d435a, 0x866a43, 0x675238];
            face.fillGradientStyle(colors[0], colors[1], colors[2], colors[3], 0.96);
            face.fillRoundedRect(-191, -25, 382, 50, 12);
            face.lineStyle(state === 'hover' ? 3 : 2, state === 'hover' ? 0xffdf9a : 0xc5ad75, 1);
            face.strokeRoundedRect(-191, -25, 382, 50, 12);
            face.fillStyle(0xe4c98a, state === 'active' ? 0.65 : 0.9);
            face.fillRoundedRect(-187, -20, 4, 40, 2);
        };
        drawButton('rest');
        container.add([shadow, face, text]);
        container.setSize(390, 58);
        container.setInteractive(
            new Phaser.Geom.Rectangle(-195, -29, 390, 58),
            Phaser.Geom.Rectangle.Contains
        );
        container.input!.cursor = 'pointer';
        container.on('pointerover', () =>
        {
            drawButton('hover');
            this.tweens.killTweensOf(container);
            this.tweens.add({ targets: container, scale: container.getData('baseScale') * 1.025, duration: 120, ease: 'Sine.easeOut' });
        });
        container.on('pointerout', () =>
        {
            drawButton('rest');
            this.tweens.killTweensOf(container);
            this.tweens.add({ targets: container, scale: container.getData('baseScale'), duration: 120, ease: 'Sine.easeOut' });
        });
        container.on('pointerdown', () =>
        {
            drawButton('active');
            this.tweens.killTweensOf(container);
            this.tweens.add({ targets: container, scale: container.getData('baseScale') * 0.97, duration: 65, ease: 'Sine.easeOut' });
        });
        container.on('pointerup', () =>
        {
            action();
        });
        return container;
    }

    startGame (mode: 'single' | 'multi')
    {
        if (mode === 'multi')
        {
            this.scene.start('Multiplayer');
            return;
        }

        this.registry.set('gameMode', mode);
        this.scene.start('Game');
    }

    openSettings ()
    {
        if (this.settingsModal) return;
        this.settingsModal = createSettingsModal(
            this.registry.get('deviceMode') === 'mobile' ? 'mobile' : 'pc',
            this.refreshMenuLabels,
            () =>
            {
                this.settingsModal = undefined;
                this.game.canvas.focus();
            }
        );
    }

    refreshMenuLabels = () =>
    {
        const keys = ['menu.singleplayer', 'menu.multiplayer', 'menu.settings', 'menu.quit'] as const;
        this.menuButtons.forEach((button, index) =>
        {
            (button.getAt(2) as GameObjects.Text).setText(t(keys[index]));
        });
    }

    handleEscape ()
    {
        this.settingsModal?.close();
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
            this.quitPanel.add(this.add.text(0, 0, t('menu.quitTab'), {
                fontFamily: 'Arial, sans-serif',
                fontSize: '30px',
                color: '#f1ead5',
                align: 'center'
            }).setOrigin(0.5));
            this.quitPanel.setDepth(700);
        }
    }
}
