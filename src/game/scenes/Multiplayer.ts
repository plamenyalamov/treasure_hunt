import { EventBus } from '../EventBus';
import * as Phaser from 'phaser';
import { localizeServerMessage, t } from '../i18n';
import { playOptionalSound } from '../soundManager';
import { applyTheme, createChristmasSky, getTheme } from '../theme';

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

    constructor ()
    {
        super('Multiplayer');
    }

    create ()
    {
        applyTheme(getTheme());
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
            '<div class="multiplayer-lobby__backdrop" aria-hidden="true">' +
            '<svg viewBox="0 0 1400 900" preserveAspectRatio="xMidYMid slice">' +
            '<g class="multiplayer-lobby__ruins"><path d="M570 700h260l-34-70h-192Z"/>' +
            '<path d="M610 630h180v-54H610Zm45-54h90v-46h-90Z"/>' +
            '<path d="M670 520h50v-38h-50Z"/></g>' +
            '<g class="multiplayer-lobby__palms"><path d="M90 900C120 710 145 540 205 350"/>' +
            '<path d="M205 350c-95-55-142-36-188-5m188 5c-76-92-124-116-173-122m173 122c-25-120-3-169 29-208m-29 208c58-111 108-140 165-149m-165 149c91-67 151-68 206-42"/>' +
            '<path d="M1310 900c-30-190-55-360-115-550"/>' +
            '<path d="M1195 350c95-55 142-36 188-5m-188 5c76-92 124-116 173-122m-173 122c25-120 3-169-29-208m29 208c-58-111-108-140-165-149m165 149c-91-67-151-68-206-42"/></g>' +
            '<g class="multiplayer-lobby__ferns"><path d="M0 900c120-70 210-92 320-38M1400 900c-120-70-210-92-320-38"/>' +
            '<path d="M0 900c100-140 180-165 260-152M1400 900c-100-140-180-165-260-152"/></g>' +
            '</svg></div>' +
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
        document.body.append(panel);
        createChristmasSky(panel);
        this.panel = panel;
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
        this.scene.start('MainMenu');
    }

    cleanup ()
    {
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
        this.panel?.remove();
        this.panel = undefined;
    }
}
