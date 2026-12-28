import { GameObjects, Scene } from 'phaser';
import * as Phaser from 'phaser';

import { EventBus } from '../EventBus';
import { t } from '../i18n';
import { createSettingsModal, SettingsModal } from '../settingsModal';
import { playOptionalSound, playSceneMusic, stopSceneMusic } from '../soundManager';
import { applyTheme, createChristmasSky, getTheme, setTheme, Theme } from '../theme';

export class MainMenu extends Scene
{
    background!: GameObjects.Graphics;
    backgroundFar!: GameObjects.Graphics;
    backgroundNear!: GameObjects.Graphics;
    menuButtons: GameObjects.Container[] = [];
    menuDom?: HTMLDivElement;
    versionDom?: HTMLDivElement;
    themeToggle?: HTMLButtonElement;
    logoImage?: HTMLImageElement;
    christmasLogoImage?: HTMLImageElement;
    menuBackgroundImage?: HTMLImageElement;
    christmasMenuBackgroundImage?: HTMLImageElement;
    menuBackground?: HTMLDivElement;
    snowDom?: HTMLDivElement;
    menuDomButtons: HTMLButtonElement[] = [];
    settingsModal?: SettingsModal;
    quitPanel?: GameObjects.Container;

    constructor ()
    {
        super('MainMenu');
    }

    create ()
    {
        applyTheme(getTheme());
        playSceneMusic(this, 'menu', getTheme() === 'christmas');
        this.background = this.add.graphics().setDepth(-10);
        this.backgroundFar = this.add.graphics().setDepth(-9);
        this.backgroundNear = this.add.graphics().setDepth(-8);
        this.background.setVisible(false);
        this.backgroundFar.setVisible(false);
        this.backgroundNear.setVisible(false);

        this.menuButtons = [
            this.createMenuButton(t('menu.singleplayer'), () => this.startGame('single')),
            this.createMenuButton(t('menu.multiplayer'), () => this.startGame('multi')),
            this.createMenuButton(t('menu.settings'), () => this.openSettings()),
            this.createMenuButton(t('menu.quit'), () => this.quitGame())
        ];
        this.createDomMenuButtons();
        this.createMenuBackground();
        this.createSnowOverlay();
        this.createThemeToggle();
        this.layoutMenu(this.scale.width, this.scale.height);
        this.scale.on('resize', this.handleResize, this);
        this.events.once('shutdown', () =>
        {
            stopSceneMusic();
            this.scale.off('resize', this.handleResize, this);
            this.input.keyboard?.off('keydown-ESC', this.handleEscape, this);
            this.settingsModal?.close();
            this.menuDom?.remove();
            this.versionDom?.remove();
            this.themeToggle?.remove();
            this.logoImage = undefined;
            this.christmasLogoImage = undefined;
            this.menuBackground?.remove();
            this.menuBackground = undefined;
            this.menuBackgroundImage = undefined;
            this.christmasMenuBackgroundImage = undefined;
            this.snowDom?.remove();
        });

        this.input.keyboard?.on('keydown-ESC', this.handleEscape, this);

        EventBus.emit('current-scene-ready', this);
    }

    drawBackground (width: number, height: number)
    {
        this.background.clear();
        this.backgroundFar.clear();
        this.backgroundNear.clear();
        if (getTheme() === 'christmas')
        {
            this.background.fillGradientStyle(0x173b64, 0x315c7c, 0x8c6e67, 0xd9b886, 1);
        }
        else
        {
            this.background.fillGradientStyle(0x07152f, 0x101b34, 0x59351d, 0x9a6228, 1);
        }
        this.background.fillRect(0, 0, width, height);
        if (getTheme() === 'christmas')
        {
            this.drawChristmasBackground(width, height);
        }
        else
        {
            this.drawDistantRuins(width, height);
            this.drawJungleSilhouettes(width, height);
        }
    }

    drawChristmasBackground (width: number, height: number)
    {
        const far = this.backgroundFar;
        const near = this.backgroundNear;
        far.fillStyle(0x16304a, 0.72);
        far.fillRect(0, height * 0.78, width, height * 0.22);
        far.fillStyle(0x10243a, 0.82);
        for (let i = 0; i < 9; i++)
        {
            const x = (i + 0.5) * width / 9;
            const baseY = height * (0.86 + (i % 3) * 0.025);
            const treeHeight = Math.min(220, height * 0.27);
            far.fillTriangle(x, baseY - treeHeight, x - treeHeight * 0.28, baseY,
                x + treeHeight * 0.28, baseY);
            far.fillTriangle(x, baseY - treeHeight * 0.72,
                x - treeHeight * 0.38, baseY - treeHeight * 0.14,
                x + treeHeight * 0.38, baseY - treeHeight * 0.14);
        }
        near.fillStyle(0xeaf6f7, 0.78);
        near.fillRect(0, height * 0.91, width, height * 0.09);
        near.fillStyle(0x5e8091, 0.38);
        for (let i = 0; i < 90; i++)
        {
            const x = (i * 97 + 31) % width;
            const y = (i * 53 + 17) % height;
            const radius = 1 + (i % 3);
            near.fillCircle(x, y, radius);
        }
        near.fillStyle(0x0a1926, 0.74);
        const cabinX = width * 0.5;
        const cabinY = height * 0.82;
        near.fillRect(cabinX - 55, cabinY - 32, 110, 74);
        near.fillTriangle(cabinX - 76, cabinY - 30, cabinX, cabinY - 82,
            cabinX + 76, cabinY - 30);
        near.fillStyle(0xf2c978, 0.72);
        near.fillRect(cabinX - 34, cabinY - 12, 22, 26);
        near.fillRect(cabinX + 12, cabinY - 12, 22, 26);
    }

    drawDistantRuins (width: number, height: number)
    {
        const far = this.backgroundFar;
        far.fillStyle(0x172a29, 0.35);
        const baseY = height * 0.78;
        const templeWidth = Math.min(260, width * 0.24);
        const templeX = width * 0.5;
        far.fillTriangle(templeX - templeWidth * 0.62, baseY,
            templeX, baseY - templeWidth * 0.32, templeX + templeWidth * 0.62, baseY);
        far.fillRect(templeX - templeWidth * 0.48, baseY,
            templeWidth * 0.96, height * 0.13);
        far.fillRect(templeX - templeWidth * 0.36, baseY - height * 0.07,
            templeWidth * 0.72, height * 0.07);
        far.fillRect(templeX - templeWidth * 0.24, baseY - height * 0.12,
            templeWidth * 0.48, height * 0.05);
        far.fillStyle(0x0d1b20, 0.42);
        far.fillRect(templeX - templeWidth * 0.08, baseY - height * 0.045,
            templeWidth * 0.16, height * 0.09);
    }

    drawJungleSilhouettes (width: number, height: number)
    {
        const near = this.backgroundNear;
        near.fillStyle(0x101f20, 0.76);
        near.fillRect(0, height * 0.88, width, height * 0.12);
        near.fillStyle(0x172a24, 0.64);
        const fernCount = Math.max(5, Math.floor(width / 150));
        for (let i = 0; i < fernCount; i++)
        {
            const x = (i + 0.5) * width / fernCount;
            const baseY = height * (0.95 + (i % 2) * 0.025);
            const size = Math.min(130, width * 0.12);
            near.fillEllipse(x, baseY, size * 0.45, size * 0.16);
            near.fillEllipse(x - size * 0.22, baseY - size * 0.08,
                size * 0.42, size * 0.13);
            near.fillEllipse(x + size * 0.24, baseY - size * 0.06,
                size * 0.42, size * 0.13);
        }

        const drawPalm = (x: number, baseY: number, scale: number, flip: boolean) =>
        {
            const direction = flip ? -1 : 1;
            near.lineStyle(9 * scale, 0x132622, 0.88);
            near.beginPath();
            near.moveTo(x, baseY);
            near.lineTo(x + direction * 14 * scale, baseY - 120 * scale);
            near.lineTo(x + direction * 34 * scale, baseY - 220 * scale);
            near.strokePath();
            near.lineStyle(5 * scale, 0x1c3329, 0.82);
            const crownX = x + direction * 34 * scale;
            const crownY = baseY - 220 * scale;
            for (let i = 0; i < 8; i++)
            {
                const angle = -Math.PI * 0.92 + i * Math.PI * 0.26;
                const length = (72 + (i % 3) * 13) * scale;
                near.beginPath();
                near.moveTo(crownX, crownY);
                near.lineTo(crownX + Math.cos(angle) * length,
                    crownY + Math.sin(angle) * length);
                near.strokePath();
            }
        };
        drawPalm(width * 0.055, height, Math.max(0.72, width / 1200), false);
        drawPalm(width * 0.945, height, Math.max(0.72, width / 1200), true);
        drawPalm(width * 0.16, height * 0.93, 0.55, true);
        drawPalm(width * 0.84, height * 0.93, 0.55, false);

        near.lineStyle(3, 0x193128, 0.52);
        for (let i = 0; i < 4; i++)
        {
            const side = i < 2 ? 0 : width;
            const startY = height * (0.18 + i * 0.09);
            near.beginPath();
            near.moveTo(side, startY);
            near.lineTo(side + (side === 0 ? 1 : -1) * width * 0.12,
                startY + height * 0.16);
            near.strokePath();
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
        const buttonStartY = height * 0.44;
        const buttonSpacing = Math.min(76, height * 0.1);

        this.drawBackground(width, height);
        this.menuButtons.forEach((button, index) =>
        {
            button.setPosition(centerX, buttonStartY + index * buttonSpacing);
            button.setData('baseScale', scale);
            button.setScale(scale);
            button.setDepth(300);
            button.setVisible(false);
            button.setInteractive(
                new Phaser.Geom.Rectangle(-195, -29, 390, 58),
                Phaser.Geom.Rectangle.Contains
            );
            button.input!.cursor = 'pointer';
        });
        if (this.quitPanel)
        {
            this.quitPanel.setPosition(centerX, height / 2);
            (this.quitPanel.getAt(0) as GameObjects.Rectangle).setSize(width, height);
        }
    }

    createDomMenuButtons ()
    {
        const panel = document.createElement('div');
        panel.className = 'main-menu-actions';
        const title = document.createElement('div');
        title.className = 'main-menu-actions__title';
        const jungleLogo = document.createElement('img');
        jungleLogo.alt = 'Treasure Hunt';
        jungleLogo.decoding = 'async';
        jungleLogo.src = 'assets/logo_jungle.png';
        jungleLogo.addEventListener('error', () =>
        {
            jungleLogo.removeAttribute('src');
        });
        const christmasLogo = document.createElement('img');
        christmasLogo.alt = 'Treasure Hunt';
        christmasLogo.decoding = 'async';
        christmasLogo.src = 'assets/logo_christmas.png';
        christmasLogo.addEventListener('error', () =>
        {
            christmasLogo.removeAttribute('src');
        });
        title.append(jungleLogo, christmasLogo);
        this.logoImage = jungleLogo;
        this.christmasLogoImage = christmasLogo;
        const actions = document.createElement('div');
        actions.className = 'main-menu-actions__buttons';
        const handlers = [
            () => this.startGame('single'),
            () => this.startGame('multi'),
            () => this.openSettings(),
            () => this.quitGame()
        ];
        const labels = [
            t('menu.singleplayer'),
            t('menu.multiplayer'),
            t('menu.settings'),
            t('menu.quit')
        ];
        const icons = [
            '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="3.4"/><path d="M5.5 21v-3.2c0-3.5 2.9-6.3 6.5-6.3s6.5 2.8 6.5 6.3V21"/></svg>',
            '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M2.5 21v-3.3c0-3 2.4-5.4 5.5-5.4 1.7 0 3.2.8 4.2 2M21.5 21v-3.3c0-3-2.4-5.4-5.5-5.4-1.7 0-3.2.8-4.2 2M8 21v-2.5c0-2.2 1.8-4 4-4s4 1.8 4 4V21"/></svg>',
            '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/><circle cx="12" cy="12" r="7"/></svg>',
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 3H4v18h6M14 7l5 5-5 5M19 12H8"/></svg>'
        ];
        labels.forEach((label, index) =>
        {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = `main-menu-actions__button${index === 0
                ? ' main-menu-actions__button--primary'
                : ' main-menu-actions__button--secondary'}`;
            button.innerHTML = `<span class="main-menu-actions__icon">${icons[index]}</span>` +
                `<span class="main-menu-actions__label">${label}</span>`;
            button.addEventListener('pointerdown', event => event.stopPropagation());
            button.addEventListener('pointerup', event => event.stopPropagation());
            button.addEventListener('click', event =>
            {
                event.preventDefault();
                event.stopPropagation();
                playOptionalSound(this, 'ui_click');
                handlers[index]();
            });
            actions.append(button);
            this.menuDomButtons.push(button);
        });
        panel.append(title, actions);
        document.body.append(panel);
        this.menuDom = panel;
        this.refreshThemeToggle();

        const version = document.createElement('div');
        version.className = 'main-menu-version';
        version.textContent = 'V 0.9.6(bug fixes need more time to finish)';
        document.body.append(version);
        this.versionDom = version;
    }

    createMenuBackground ()
    {
        const container = document.createElement('div');
        container.className = 'menu-background';
        const jungleImage = document.createElement('img');
        jungleImage.className = 'menu-background__image';
        jungleImage.alt = '';
        jungleImage.decoding = 'async';
        jungleImage.src = 'assets/bg_jungle.png';
        jungleImage.addEventListener('error', () =>
        {
            jungleImage.removeAttribute('src');
        });
        const christmasImage = document.createElement('img');
        christmasImage.className = 'menu-background__image';
        christmasImage.alt = '';
        christmasImage.decoding = 'async';
        christmasImage.src = 'assets/bg_christmas.png';
        christmasImage.addEventListener('error', () =>
        {
            christmasImage.removeAttribute('src');
        });
        container.append(jungleImage, christmasImage);
        document.body.append(container);
        this.menuBackground = container;
        this.menuBackgroundImage = jungleImage;
        this.christmasMenuBackgroundImage = christmasImage;
        this.refreshMenuBackground();
    }

    createThemeToggle ()
    {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'theme-toggle';
        button.addEventListener('pointerdown', event => event.stopPropagation());
        button.addEventListener('click', event =>
        {
            event.preventDefault();
            event.stopPropagation();
            const nextTheme: Theme = getTheme() === 'christmas' ? 'jungle' : 'christmas';
            setTheme(nextTheme);
            playSceneMusic(this, 'menu', nextTheme === 'christmas');
            playOptionalSound(this, 'ui_click');
            playOptionalSound(this, 'THEME_TOGGLE');
            this.refreshThemeToggle();
        });
        document.body.append(button);
        this.themeToggle = button;
        this.refreshThemeToggle();
    }

    createSnowOverlay ()
    {
        this.snowDom = createChristmasSky(document.body, true);
    }

    refreshThemeToggle ()
    {
        if (!this.themeToggle) return;
        const christmas = getTheme() === 'christmas';
        document.body.classList.toggle('theme-christmas', christmas);
        document.body.classList.toggle('theme-jungle', !christmas);
        document.body.dataset.theme = christmas ? 'christmas' : 'jungle';
        this.refreshMenuBackground();
        this.logoImage?.classList.toggle('menu-logo--hidden', christmas);
        this.christmasLogoImage?.classList.toggle('menu-logo--hidden', !christmas);

        this.themeToggle.classList.toggle('theme-toggle--christmas', christmas);
        this.snowDom?.classList.toggle('main-menu-snow--visible', christmas);
        this.themeToggle.setAttribute('aria-pressed', String(christmas));
        this.themeToggle.setAttribute('aria-label',
            `${t('theme.toggle')}: ${christmas ? t('theme.christmas') : t('theme.jungle')}`);
        this.themeToggle.innerHTML =
            '<span class="theme-toggle__icon" aria-hidden="true">❄<i></i></span>' +
            `<span class="theme-toggle__label">${christmas ? t('theme.christmas') : t('theme.jungle')}</span>` +
            '<span class="theme-toggle__track"><i></i></span>';
    }

    refreshMenuBackground ()
    {
        const christmas = getTheme() === 'christmas';
        this.menuBackgroundImage?.classList.toggle('menu-background__image--hidden', christmas);
        this.christmasMenuBackgroundImage?.classList.toggle(
            'menu-background__image--hidden',
            !christmas
        );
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
            playOptionalSound(this, 'UI_HOVER');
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
            playOptionalSound(this, 'ui_click');
            action();
        });
        return container;
    }

    startGame (mode: 'single' | 'multi')
    {
        if (mode === 'multi')
        {
            this.scene.launch('Multiplayer');
            return;
        }

        this.registry.set('gameMode', mode);
        this.scene.launch('PreGame');
    }

    openSettings ()
    {
        if (this.settingsModal) return;
        playOptionalSound(this, 'MODAL_OPEN');
        this.settingsModal = createSettingsModal(
            this.registry.get('deviceMode') === 'mobile' ? 'mobile' : 'pc',
            this.refreshMenuLabels,
            () =>
            {
                playOptionalSound(this, 'MODAL_CLOSE');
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
        this.menuDomButtons.forEach((button, index) =>
        {
            const label = button.querySelector('.main-menu-actions__label');
            if (label) label.textContent = t(keys[index]);
        });
        this.refreshThemeToggle();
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
