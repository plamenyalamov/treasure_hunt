import { EventBus } from '../EventBus';
import * as Phaser from 'phaser';
import { localizeServerMessage, t } from '../i18n';
import { playOptionalSound, playSceneMusic, stopSceneMusic } from '../soundManager';
import { createSettingsModal, SettingsModal } from '../settingsModal';
import { applyTheme, createChristmasSky, getTheme, setTheme, Theme } from '../theme';
import { adoptMenuShell, SharedMenuShell } from '../menuShell';

type MatchInfo = {
    roomId: string;
    seed: number;
    slot: number;
};

type ServerMessage = {
    type: string;
    count?: number;
    roomSize?: number;
    match?: MatchInfo;
    username?: string;
    text?: string;
    timestamp?: string;
};

export class Multiplayer extends Phaser.Scene
{
    socket?: WebSocket;
    panel?: HTMLElement;
    setupForm?: HTMLFormElement;
    chatSection?: HTMLElement;
    statusElement?: HTMLElement;
    errorElement?: HTMLElement;
    lobbyCountElement?: HTMLElement;
    lobbySlots?: HTMLElement;
    chatLogElement?: HTMLElement;
    chatInputElement?: HTMLInputElement;
    username = '';
    chatLines: string[] = [];
    matched = false;
    joining = false;
    messageHandler?: (event: MessageEvent<string>) => void;
    selectedCharacter: 'male' | 'female' = 'male';
    settingsModal?: SettingsModal;
    themeToggle?: HTMLButtonElement;
    sharedShell?: SharedMenuShell;

    constructor ()
    {
        super('Multiplayer');
    }

    create ()
    {
        applyTheme(getTheme());
        playSceneMusic(this, 'menu', getTheme() === 'christmas');
        const registryCharacter = this.registry.get('explorerCharacter');
        this.selectedCharacter = registryCharacter === 'male' || registryCharacter === 'female'
            ? registryCharacter
            : this.readStoredCharacter();
        this.setCharacter(this.selectedCharacter);

        this.cameras.main.setBackgroundColor(0x101b34);
        this.add.rectangle(
            this.scale.width / 2,
            this.scale.height / 2,
            this.scale.width,
            this.scale.height,
            0x101b34
        );
        this.createLobbyPanel();
        this.updateLobbyPreview(0, 5);

        this.input.keyboard?.on('keydown-ESC', this.returnToMenu, this);
        this.events.once('shutdown', this.cleanup, this);
        EventBus.emit('current-scene-ready', this);
    }

    createLobbyPanel ()
    {
        const panel = document.createElement('section');
        panel.className = 'multiplayer-lobby';
        panel.dataset.theme = getTheme();
        panel.setAttribute('aria-labelledby', 'multiplayer-title');
        panel.innerHTML =
            '<div class="multiplayer-lobby__backdrop" aria-hidden="true"></div>' +
            '<div class="multiplayer-lobby__shell">' +
            '<header class="multiplayer-lobby__header">' +
            '<p class="multiplayer-lobby__eyebrow"></p>' +
            '<h1 id="multiplayer-title" class="multiplayer-lobby__title"></h1>' +
            '<p class="multiplayer-lobby__subtitle"></p>' +
            '</header>' +
            '<form class="multiplayer-lobby__form" novalidate>' +
            '<label class="multiplayer-lobby__label" for="multiplayer-username"></label>' +
            '<input id="multiplayer-username" class="multiplayer-lobby__input" name="username" maxlength="20" ' +
            'required autocomplete="nickname" />' +
            '<span class="multiplayer-lobby__gender-label"></span>' +
            '<div class="multiplayer-lobby__gender" role="group">' +
            '<button type="button" class="multiplayer-lobby__gender-button" data-gender="male"></button>' +
            '<button type="button" class="multiplayer-lobby__gender-button" data-gender="female"></button>' +
            '</div>' +
            '<p class="multiplayer-lobby__status" role="status"></p>' +
            '<p class="multiplayer-lobby__error" role="alert"></p>' +
            '<div class="multiplayer-lobby__actions">' +
            '<button type="submit" class="multiplayer-lobby__button multiplayer-lobby__button--primary"></button>' +
            '<button type="button" class="multiplayer-lobby__button multiplayer-lobby__button--secondary" data-action="settings"></button>' +
            '<button type="button" class="multiplayer-lobby__button multiplayer-lobby__button--secondary" data-action="back"></button>' +
            '</div>' +
            '</form>' +
            '<section class="multiplayer-lobby__queue" aria-labelledby="multiplayer-lobby-label">' +
            '<div class="multiplayer-lobby__queue-heading">' +
            '<h2 id="multiplayer-lobby-label" class="multiplayer-lobby__queue-title"></h2>' +
            '<span class="multiplayer-lobby__queue-count"></span>' +
            '</div>' +
            '<div class="multiplayer-lobby__slots"></div>' +
            '</section>' +
            '<section class="multiplayer-lobby__chat" aria-label="Lobby chat">' +
            '<div class="multiplayer-lobby__chat-log"></div>' +
            '<form class="multiplayer-lobby__chat-form">' +
            '<input class="multiplayer-lobby__chat-input" name="message" maxlength="300" autocomplete="off" />' +
            '<button type="submit" class="multiplayer-lobby__chat-send"></button>' +
            '</form>' +
            '</section>' +
            '</div>';

        panel.addEventListener('pointerdown', event => event.stopPropagation());
        const sharedShell = adoptMenuShell(
            panel.querySelector<HTMLElement>('.multiplayer-lobby__shell')!,
            'main-menu-actions--lobby'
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
        this.setupForm = panel.querySelector('.multiplayer-lobby__form')!;
        this.chatSection = panel.querySelector('.multiplayer-lobby__chat')!;
        this.statusElement = panel.querySelector('.multiplayer-lobby__status')!;
        this.errorElement = panel.querySelector('.multiplayer-lobby__error')!;
        this.lobbyCountElement = panel.querySelector('.multiplayer-lobby__queue-count')!;
        this.lobbySlots = panel.querySelector('.multiplayer-lobby__slots')!;
        this.chatLogElement = panel.querySelector('.multiplayer-lobby__chat-log')!;
        this.chatInputElement = panel.querySelector('.multiplayer-lobby__chat-input')!;

        this.setupForm.addEventListener('submit', event =>
        {
            event.preventDefault();
            event.stopPropagation();
            if (this.joining) return;
            const input = this.setupForm?.elements.namedItem('username') as HTMLInputElement | null;
            this.joinQueue(input?.value.trim() || '');
        });
        panel.querySelector<HTMLButtonElement>('[data-action="back"]')!.addEventListener('click', event =>
        {
            event.preventDefault();
            event.stopPropagation();
            playOptionalSound(this, 'ui_click');
            this.returnToMenu();
        });
        panel.querySelector<HTMLButtonElement>('[data-action="settings"]')!.addEventListener('click', event =>
        {
            event.stopPropagation();
            playOptionalSound(this, 'ui_click');
            this.openSettings();
        });
        panel.querySelectorAll<HTMLButtonElement>('[data-gender]').forEach(button =>
        {
            button.addEventListener('pointerdown', event => event.stopPropagation());
            button.addEventListener('click', event =>
            {
                event.preventDefault();
                event.stopPropagation();
                playOptionalSound(this, 'ui_click');
                this.setCharacter(button.dataset.gender === 'female' ? 'female' : 'male');
                this.refreshCharacterButtons();
            });
        });
        panel.querySelector<HTMLFormElement>('.multiplayer-lobby__chat-form')!.addEventListener('submit', event =>
        {
            event.preventDefault();
            event.stopPropagation();
            const input = this.chatInputElement;
            this.sendChat(input?.value || '');
            if (input) input.value = '';
        });
        this.refreshLocalizedUi();
        this.refreshCharacterButtons();
    }

    refreshLocalizedUi ()
    {
        if (!this.panel) return;
        this.refreshThemeToggle();
        const setText = (selector: string, text: string) =>
        {
            const element = this.panel?.querySelector(selector);
            if (element) element.textContent = text;
        };
        setText('.multiplayer-lobby__eyebrow', t('multiplayer.eyebrow'));
        setText('.multiplayer-lobby__title', t('multiplayer.heading'));
        setText('.multiplayer-lobby__subtitle', t('multiplayer.subtitle'));
        setText('.multiplayer-lobby__label', t('multiplayer.usernameLabel'));
        setText('.multiplayer-lobby__gender-label', t('preGame.gender'));
        setText('[data-gender="male"]', t('preGame.male'));
        setText('[data-gender="female"]', t('preGame.female'));
        setText('.multiplayer-lobby__button--primary', t('multiplayer.join'));
        setText('[data-action="back"]', t('multiplayer.back'));
        setText('[data-action="settings"]', t('menu.settings'));
        setText('.multiplayer-lobby__queue-title', t('multiplayer.lobbyTitle'));
        setText('.multiplayer-lobby__chat-send', t('multiplayer.send'));
        const genderGroup = this.panel.querySelector('.multiplayer-lobby__gender');
        if (genderGroup) genderGroup.setAttribute('aria-label', t('preGame.gender'));
        if (this.chatSection) this.chatSection.setAttribute('aria-label', t('multiplayer.chatAria'));
        const usernameInput = this.panel.querySelector<HTMLInputElement>('#multiplayer-username');
        if (usernameInput) usernameInput.placeholder = t('multiplayer.usernamePlaceholder');
        if (this.chatInputElement) this.chatInputElement.placeholder = t('multiplayer.chatPlaceholder');
        if (this.statusElement && !this.statusElement.textContent)
        {
            this.statusElement.textContent = t('multiplayer.chooseUsername');
        }

        this.updateLobbyPreview(this.joining ? 1 : 0, 5);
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

    openSettings ()
    {
        if (this.settingsModal) return;
        playOptionalSound(this, 'MODAL_OPEN');
        this.settingsModal = createSettingsModal(
            this.registry.get('deviceMode') === 'mobile' ? 'mobile' : 'pc',
            () => this.refreshLocalizedUi(),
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

    refreshCharacterButtons ()
    {
        this.panel?.querySelectorAll<HTMLButtonElement>('[data-gender]').forEach(button =>
        {
            const selected = button.dataset.gender === this.selectedCharacter;
            button.classList.toggle('multiplayer-lobby__gender-button--selected', selected);
            button.setAttribute('aria-pressed', String(selected));
        });
    }

    joinQueue (username: string)
    {
        playOptionalSound(this, 'ui_click');
        if (!username)
        {
            if (this.errorElement) this.errorElement.textContent = t('multiplayer.enterUsername');
            return;
        }

        this.username = username.slice(0, 20);
        this.joining = true;
        if (this.errorElement) this.errorElement.textContent = '';
        if (this.statusElement) this.statusElement.textContent = t('multiplayer.connecting');
        this.updateLobbyPreview(1, 5);

        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const endpoint = import.meta.env.VITE_MULTIPLAYER_URL || `${protocol}//${window.location.hostname}:8081`;
        this.socket = new WebSocket(endpoint);
        this.socket.addEventListener('open', () =>
        {
            this.socket?.send(JSON.stringify({
                type: 'join',
                username: this.username,
                character: this.selectedCharacter
            }));
        });
        this.messageHandler = event =>
        {
            try
            {
                this.handleMessage(JSON.parse(event.data) as ServerMessage);
            }
            catch
            {
                if (this.errorElement) this.errorElement.textContent = t('multiplayer.unreadable');
            }
        };
        this.socket.addEventListener('message', this.messageHandler);
        this.socket.addEventListener('error', () =>
        {
            this.joining = false;
            if (this.errorElement)
            {
                this.errorElement.textContent = t('multiplayer.cannotConnect', { endpoint });
            }
            if (this.statusElement) this.statusElement.textContent = t('multiplayer.connectionFailed');
        });
        this.socket.addEventListener('close', () =>
        {
            if (!this.matched && this.joining)
            {
                this.joining = false;
                if (this.statusElement) this.statusElement.textContent = t('multiplayer.disconnected');
            }
        });
    }

    handleMessage (message: ServerMessage)
    {
        if (message.type === 'queue-state')
        {
            const count = message.count || 1;
            const roomSize = message.roomSize || 5;
            if (this.statusElement)
            {
                this.statusElement.textContent = t('multiplayer.waiting', { count, roomSize });
            }
            this.updateLobbyPreview(count, roomSize);
            this.showLobbyChat();
        }
        else if (message.type === 'match-start' && message.match)
        {
            this.matched = true;
            this.registry.set('gameMode', 'multi');
            this.registry.set('multiplayerUsername', this.username);
            this.registry.set('multiplayerMatch', message.match);
            this.registry.set('multiplayerSocket', this.socket);
            this.scene.stop('MainMenu');
            this.scene.start('Game');
        }
        else if (message.type === 'chat')
        {
            this.addChatLine(message.username || t('multiplayer.player'), message.text || '', message.timestamp);
        }
        else if (message.type === 'error')
        {
            if (this.errorElement)
            {
                this.errorElement.textContent = message.text
                    ? localizeServerMessage(message.text)
                    : t('multiplayer.serverRejected');
            }
        }
    }

    updateLobbyPreview (count: number, roomSize: number)
    {
        if (!this.lobbySlots || !this.lobbyCountElement) return;
        const safeCount = Math.max(0, Math.min(roomSize, count));
        this.lobbyCountElement.textContent = t('multiplayer.queueCount', {
            count: safeCount,
            roomSize
        });
        this.lobbySlots.replaceChildren();

        for (let index = 0; index < roomSize; index++)
        {
            const slot = document.createElement('div');
            slot.className = 'multiplayer-lobby__slot';
            const isCurrent = index === 0 && this.username;
            const isReady = index < safeCount;
            slot.classList.toggle('multiplayer-lobby__slot--current', Boolean(isCurrent));
            slot.classList.toggle('multiplayer-lobby__slot--ready', isReady);
            slot.classList.toggle('multiplayer-lobby__slot--waiting', isReady && !isCurrent);

            const marker = document.createElement('span');
            marker.className = 'multiplayer-lobby__slot-marker';
            const copy = document.createElement('span');
            copy.className = 'multiplayer-lobby__slot-copy';
            if (isCurrent)
            {
                const name = document.createElement('strong');
                name.textContent = this.username;
                const gender = document.createElement('small');
                gender.textContent = this.selectedCharacter === 'female'
                    ? t('preGame.female')
                    : t('preGame.male');
                copy.append(name, gender);
                slot.setAttribute('aria-label', t('multiplayer.slotYou', { username: this.username }));
            }
            else if (isReady)
            {
                copy.textContent = t('multiplayer.slotWaiting');
                slot.setAttribute('aria-label', t('multiplayer.slotWaiting'));
            }
            else
            {
                copy.textContent = t('multiplayer.slotEmpty');
                slot.setAttribute('aria-label', t('multiplayer.slotEmpty'));
            }
            slot.append(marker, copy);
            this.lobbySlots.append(slot);
        }
    }

    showLobbyChat ()
    {
        if (!this.setupForm || !this.chatSection) return;
        this.setupForm.classList.add('multiplayer-lobby__form--hidden');
        this.chatSection.classList.add('multiplayer-lobby__chat--visible');
    }

    sendChat (text: string)
    {
        const trimmed = text.trim();
        if (!trimmed || this.socket?.readyState !== WebSocket.OPEN) return;
        playOptionalSound(this, 'ui_click');
        this.socket.send(JSON.stringify({ type: 'chat', text: trimmed }));
    }

    addChatLine (username: string, text: string, timestamp?: string)
    {
        const time = timestamp
            ? new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : '';
        this.chatLines.push(`[${time}] ${username}: ${text}`);
        this.chatLines = this.chatLines.slice(-7);
        if (this.chatLogElement) this.chatLogElement.textContent = this.chatLines.join('\n');
    }

    returnToMenu ()
    {
        this.scene.stop();
    }

    cleanup ()
    {
        const sharedShell = this.sharedShell;
        if (sharedShell)
        {
            sharedShell.restore();
            this.sharedShell = undefined;
        }
        else
        {
            stopSceneMusic();
        }
        this.themeToggle?.remove();
        this.themeToggle = undefined;
        this.settingsModal?.close();
        this.input.keyboard?.off('keydown-ESC', this.returnToMenu, this);
        if (this.socket && !this.matched)
        {
            this.socket.close();
        }
        if (this.socket && this.messageHandler)
        {
            this.socket.removeEventListener('message', this.messageHandler);
        }
        this.socket = undefined;
        if (!sharedShell) this.panel?.remove();
        this.panel = undefined;
    }
}
