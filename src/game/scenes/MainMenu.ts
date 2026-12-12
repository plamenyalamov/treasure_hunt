import { GameObjects, Scene } from 'phaser';
import * as Phaser from 'phaser';

import { EventBus } from '../EventBus';
import { t } from '../i18n';
import { createSettingsModal, SettingsModal } from '../settingsModal';
import { playOptionalSound } from '../soundManager';

export class MainMenu extends Scene
{
    background!: GameObjects.Graphics;
    title: GameObjects.Text;
    versionTag!: GameObjects.Text;
    menuButtons: GameObjects.Container[] = [];
    characterCards: GameObjects.Container[] = [];
    selectedCharacter: 'male' | 'female' = 'male';
    settingsModal?: SettingsModal;
    quitPanel?: GameObjects.Container;

    constructor ()
    {
        super('MainMenu');
    }

    create ()
    {
        this.selectedCharacter = this.registry.get('explorerCharacter') === 'female'
            ? 'female'
            : 'male';
        this.registry.set('explorerCharacter', this.selectedCharacter);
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
        this.characterCards = [
            this.createCharacterCard('MALE EXPLORER', 'male'),
            this.createCharacterCard('FEMALE EXPLORER', 'female')
        ];
        this.versionTag = this.add.text(0, 0, 'V 0.9', {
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
        this.background.fillStyle(0xffd78a, 0.18);
        this.background.fillCircle(width * 0.78, height * 0.18, Math.min(width, height) * 0.15);
        this.background.fillStyle(0x173c2b, 0.72);
        for (let i = 0; i < 18; i++)
        {
            const x = (i * 97) % width;
            const y = height * (0.78 + (i % 4) * 0.055);
            this.background.fillCircle(x, y, 46 + (i % 3) * 11);
        }
        this.background.fillStyle(0x8a7b62, 0.38);
        this.background.fillRect(width * 0.06, height * 0.15, 42, height * 0.55);
        this.background.fillRect(width * 0.89, height * 0.12, 54, height * 0.62);
        this.background.lineStyle(3, 0x4f7c43, 0.55);
        for (let i = 0; i < 7; i++)
        {
            const x = width * (0.08 + i * 0.14);
            this.background.lineBetween(x, 0, x + 35, height);
        }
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
        const compact = width < 1100;
        this.characterCards.forEach((card, index) =>
        {
            const x = compact ? centerX + (index === 0 ? -70 : 70) : centerX + 315;
            const y = compact ? height * 0.88 : height * 0.55;
            card.setPosition(x, y).setScale(compact ? 0.62 : 0.88);
            this.drawCharacterCard(card, card.getData('variant') === this.selectedCharacter);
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
            playOptionalSound(this, 'click');
            action();
        });
        return container;
    }

    createCharacterCard (label: string, variant: 'male' | 'female')
    {
        const container = this.add.container(0, 0);
        const face = this.add.graphics();
        const portrait = this.add.graphics();
        const text = this.add.text(0, 51, label, {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: '13px',
            color: '#f4e9c7',
            align: 'center'
        }).setOrigin(0.5);
        container.add([face, portrait, text]);
        container.setData('variant', variant);
        container.setData('face', face);
        container.setData('portrait', portrait);
        container.setSize(128, 150);
        container.setInteractive(
            new Phaser.Geom.Rectangle(-64, -75, 128, 150),
            Phaser.Geom.Rectangle.Contains
        );
        container.input!.cursor = 'pointer';
        container.on('pointerover', () => this.drawCharacterCard(container, true));
        container.on('pointerout', () => this.drawCharacterCard(container, container.getData('variant') === this.selectedCharacter));
        container.on('pointerup', () =>
        {
            playOptionalSound(this, 'click');
            this.selectedCharacter = variant;
            this.registry.set('explorerCharacter', variant);
            this.characterCards.forEach(card =>
            {
                this.drawCharacterCard(card, card.getData('variant') === variant);
            });
        });
        return container;
    }

    drawCharacterCard (container: GameObjects.Container, selected: boolean)
    {
        const face = container.getData('face') as GameObjects.Graphics;
        const portrait = container.getData('portrait') as GameObjects.Graphics;
        const variant = container.getData('variant') as 'male' | 'female';
        face.clear();
        face.fillStyle(0x0d1b16, 0.72);
        face.fillRoundedRect(-63, -74, 126, 148, 18);
        face.lineStyle(selected ? 4 : 2, selected ? 0xffd678 : 0xc5ad75, 1);
        face.strokeRoundedRect(-63, -74, 126, 148, 18);
        portrait.clear();
        portrait.fillStyle(variant === 'female' ? 0x9b4935 : 0x4b3527, 1);
        portrait.fillCircle(0, -23, 23);
        portrait.fillStyle(0xf1c58f, 1);
        portrait.fillCircle(0, -18, 17);
        portrait.fillStyle(0x5d422c, 1);
        portrait.fillRect(-28, -45, 56, 10);
        portrait.fillTriangle(-23, -42, 23, -42, 0, -67);
        portrait.fillStyle(0x83c9d1, 1);
        portrait.fillRoundedRect(-14, -22, 28, 8, 4);
        portrait.fillStyle(variant === 'female' ? 0x8d4b3f : 0x4f6b46, 1);
        portrait.fillRoundedRect(-28, 14, 56, 48, 12);
        portrait.fillStyle(0xd8a85c, 1);
        portrait.fillRect(-21, 19, 42, 7);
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
