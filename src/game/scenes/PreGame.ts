import { Scene } from 'phaser';

import { t } from '../i18n';
import { playOptionalSound, playSceneMusic, stopSceneMusic } from '../soundManager';
import { createSettingsModal, SettingsModal } from '../settingsModal';
import { applyTheme, createChristmasSky, getTheme, setTheme, Theme } from '../theme';
import { adoptMenuShell, SharedMenuShell } from '../menuShell';

export type Difficulty = 'easy' | 'normal' | 'hard';

export class PreGame extends Scene
{
    panel?: HTMLElement;
    selectedDifficulty: Difficulty = 'normal';
    selectedCharacter: 'male' | 'female' = 'male';
    settingsModal?: SettingsModal;
    themeToggle?: HTMLButtonElement;
    sharedShell?: SharedMenuShell;

    constructor ()
    {
        super('PreGame');
    }

    create ()
    {
        applyTheme(getTheme());
        playSceneMusic(this, 'menu', getTheme() === 'christmas');
        const registryCharacter = this.registry.get('explorerCharacter');
        this.selectedCharacter = registryCharacter === 'female'
            ? 'female'
            : this.readStoredCharacter();
        this.setCharacter(this.selectedCharacter);

        const panel = document.createElement('section');
        panel.className = 'pre-game';
        panel.dataset.theme = getTheme();
        panel.setAttribute('aria-labelledby', 'pre-game-title');
        panel.innerHTML =
            '<div class="pre-game__backdrop"></div>' +
            '<div class="pre-game__shell">' +
            '<header class="pre-game__header">' +
            '<p class="pre-game__eyebrow"></p>' +
            '<h1 id="pre-game-title" class="pre-game__title"></h1>' +
            '</header>' +
            '<div class="pre-game__cards" role="radiogroup"></div>' +
            '<div class="pre-game__footer">' +
            '<div class="pre-game__gender" role="group">' +
            '<span class="pre-game__gender-label"></span>' +
            '<div class="pre-game__gender-options">' +
            '<button type="button" class="pre-game__gender-button" data-gender="male"></button>' +
            '<button type="button" class="pre-game__gender-button" data-gender="female"></button>' +
            '</div>' +
            '</div>' +
            '<div class="pre-game__actions">' +
            '<button type="button" class="pre-game__button pre-game__button--secondary" data-action="settings"></button>' +
            '<button type="button" class="pre-game__button pre-game__button--secondary" data-action="back"></button>' +
            '<button type="button" class="pre-game__button pre-game__button--primary" data-action="start"></button>' +
            '</div>' +
            '</div>' +
            '</div>';

        const cards = panel.querySelector('.pre-game__cards')!;
        const cardData: Array<{ difficulty: Difficulty; icon: string }> = [
            { difficulty: 'easy', icon: '<svg viewBox="0 0 24 24"><path d="M12 2 4 6v6c0 5 3.4 9.2 8 10 4.6-.8 8-5 8-10V6l-8-4Z"/><path d="m8.5 12 2.2 2.2 4.8-5"/></svg>' },
            { difficulty: 'normal', icon: '<svg viewBox="0 0 24 24"><path d="m12 2 7 5v10l-7 5-7-5V7l7-5Z"/><path d="m12 7 3.5 2.5v5L12 17l-3.5-2.5v-5L12 7Z"/></svg>' },
            { difficulty: 'hard', icon: '<svg viewBox="0 0 24 24"><path d="m14.5 3 6.5 6.5-9 9-6.5-6.5 9-9Z"/><path d="M8 14.5 3 19.5M14.5 3l2-2M19.5 8l2-2"/></svg>' }
        ];
        cardData.forEach(({ difficulty, icon }) =>
        {
            const card = document.createElement('button');
            card.type = 'button';
            card.className = `pre-game__card pre-game__card--${difficulty}`;
            card.dataset.difficulty = difficulty;
            card.setAttribute('role', 'radio');
            card.innerHTML =
                `<span class="pre-game__icon">${icon}</span>` +
                '<strong class="pre-game__card-title"></strong>' +
                '<span class="pre-game__card-description"></span>';
            card.addEventListener('pointerdown', event => event.stopPropagation());
            card.addEventListener('click', event =>
            {
                event.preventDefault();
                event.stopPropagation();
                playOptionalSound(this, 'ui_click');
                this.selectDifficulty(difficulty);
            });
            cards.append(card);
        });

        panel.querySelectorAll<HTMLButtonElement>('.pre-game__gender-button').forEach(button =>
        {
            button.addEventListener('pointerdown', event => event.stopPropagation());
            button.addEventListener('click', event =>
            {
                event.preventDefault();
                event.stopPropagation();
                playOptionalSound(this, 'ui_click');
                this.setCharacter(button.dataset.gender === 'female' ? 'female' : 'male');
                this.refreshCharacterButtons(panel);
            });
        });

        panel.querySelector<HTMLButtonElement>('[data-action="back"]')!.addEventListener('click', event =>
        {
            event.stopPropagation();
            playOptionalSound(this, 'ui_click');
            this.scene.stop();
        });
        panel.querySelector<HTMLButtonElement>('[data-action="settings"]')!.addEventListener('click', event =>
        {
            event.stopPropagation();
            playOptionalSound(this, 'ui_click');
            this.openSettings();
        });
        panel.querySelector<HTMLButtonElement>('[data-action="start"]')!.addEventListener('click', event =>
        {
            event.preventDefault();
            event.stopPropagation();
            playOptionalSound(this, 'ui_click');
            this.startGame();
        });

        const sharedShell = adoptMenuShell(
            panel.querySelector<HTMLElement>('.pre-game__shell')!,
            'main-menu-actions--pregame'
        );
        if (sharedShell)
        {
            this.sharedShell = sharedShell;
            this.panel = sharedShell.shell;
            panel.remove();
        }
        else
        {
            document.body.append(panel);
            this.createThemeToggle();
            createChristmasSky(panel);
            this.panel = panel;
        }
        this.refreshLabels();
        this.selectDifficulty(this.selectedDifficulty);
        this.refreshCharacterButtons(panel);
        this.events.once('shutdown', () =>
        {
            if (this.sharedShell)
            {
                this.sharedShell.restore();
                this.sharedShell = undefined;
            }
            else
            {
                stopSceneMusic();
            }
            this.settingsModal?.close();
            this.themeToggle?.remove();
            this.themeToggle = undefined;
            panel.remove();
            this.panel = undefined;
        });
    }

    createThemeToggle ()
    {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'theme-toggle';
        button.addEventListener('click', event =>
        {
            event.preventDefault();
            event.stopPropagation();
            const nextTheme: Theme = getTheme() === 'christmas' ? 'jungle' : 'christmas';
            setTheme(nextTheme);
            playSceneMusic(this, 'menu', nextTheme === 'christmas');
            playOptionalSound(this, 'THEME_TOGGLE');
            this.refreshThemeToggle();
        });
        document.body.append(button);
        this.themeToggle = button;
        this.refreshThemeToggle();
    }

    refreshThemeToggle ()
    {
        if (!this.themeToggle) return;
        const christmas = getTheme() === 'christmas';
        this.themeToggle.classList.toggle('theme-toggle--christmas', christmas);
        this.themeToggle.setAttribute('aria-pressed', String(christmas));
        this.themeToggle.setAttribute('aria-label',
            `${t('theme.toggle')}: ${christmas ? t('theme.christmas') : t('theme.jungle')}`);
        this.themeToggle.innerHTML =
            '<span class="theme-toggle__icon" aria-hidden="true">❄<i></i></span>' +
            `<span class="theme-toggle__label">${christmas ? t('theme.christmas') : t('theme.jungle')}</span>` +
            '<span class="theme-toggle__track"><i></i></span>';
    }

    selectDifficulty (difficulty: Difficulty)
    {
        this.selectedDifficulty = difficulty;
        this.panel?.querySelectorAll<HTMLButtonElement>('.pre-game__card').forEach(card =>
        {
            const selected = card.dataset.difficulty === difficulty;
            card.setAttribute('aria-checked', String(selected));
            card.classList.toggle('pre-game__card--selected', selected);
        });
    }

    refreshCharacterButtons (panel: HTMLElement)
    {
        panel.querySelectorAll<HTMLButtonElement>('.pre-game__gender-button').forEach(button =>
        {
            const selected = button.dataset.gender === this.selectedCharacter;
            button.classList.toggle('pre-game__gender-button--selected', selected);
            button.setAttribute('aria-pressed', String(selected));
        });
    }

    refreshLabels ()
    {
        if (!this.panel) return;
        this.refreshThemeToggle();
        const setText = (selector: string, text: string) =>
        {
            const element = this.panel?.querySelector(selector);
            if (element) element.textContent = text;
        };
        setText('.pre-game__eyebrow', t('preGame.eyebrow'));
        setText('.pre-game__title', t('preGame.title'));
        setText('.pre-game__gender-label', t('preGame.gender'));
        setText('[data-gender="male"]', t('preGame.male'));
        setText('[data-gender="female"]', t('preGame.female'));
        setText('[data-action="back"]', t('preGame.back'));
        setText('[data-action="settings"]', t('menu.settings'));
        setText('[data-action="start"]', t('preGame.start'));
        const difficultyKeys = {
            easy: 'preGame.easy',
            normal: 'preGame.normal',
            hard: 'preGame.hard'
        } as const;
        const descriptionKeys = {
            easy: 'preGame.easyDescription',
            normal: 'preGame.normalDescription',
            hard: 'preGame.hardDescription'
        } as const;
        (['easy', 'normal', 'hard'] as Difficulty[]).forEach(difficulty =>
        {
            setText(`[data-difficulty="${difficulty}"] .pre-game__card-title`, t(difficultyKeys[difficulty]));
            setText(`[data-difficulty="${difficulty}"] .pre-game__card-description`, t(descriptionKeys[difficulty]));
        });
    }

    openSettings ()
    {
        if (this.settingsModal) return;
        playOptionalSound(this, 'MODAL_OPEN');
        this.settingsModal = createSettingsModal(
            this.registry.get('deviceMode') === 'mobile' ? 'mobile' : 'pc',
            () => this.refreshLabels(),
            () =>
            {
                playOptionalSound(this, 'MODAL_CLOSE');
                this.settingsModal = undefined;
                this.game.canvas.focus();
            }
        );
    }

    setCharacter (character: 'male' | 'female')
    {
        this.selectedCharacter = character;
        this.registry.set('explorerCharacter', character);
        try
        {
            window.localStorage.setItem('explorerCharacter', character);
        }
        catch
        {
            // Registry preserves the selection for this session.
        }
    }

    readStoredCharacter (): 'male' | 'female'
    {
        try
        {
            return window.localStorage.getItem('explorerCharacter') === 'female'
                ? 'female'
                : 'male';
        }
        catch
        {
            return 'male';
        }
    }

    startGame ()
    {
        this.registry.set('gameMode', 'single');
        this.registry.set('difficulty', this.selectedDifficulty);
        this.scene.stop('MainMenu');
        this.scene.start('Game');
    }
}
