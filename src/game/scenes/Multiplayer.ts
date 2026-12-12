import { EventBus } from '../EventBus';
import * as Phaser from 'phaser';
import { localizeServerMessage, t } from '../i18n';
import { playOptionalSound } from '../soundManager';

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
    usernameInput!: Phaser.GameObjects.DOMElement;
    chatInput?: Phaser.GameObjects.DOMElement;
    heading!: Phaser.GameObjects.Text;
    statusText!: Phaser.GameObjects.Text;
    chatText!: Phaser.GameObjects.Text;
    username = '';
    chatLines: string[] = [];
    matched = false;
    joining = false;
    errorText?: Phaser.GameObjects.Text;
    messageHandler?: (event: MessageEvent<string>) => void;

    constructor ()
    {
        super('Multiplayer');
    }

    create ()
    {
        const { width, height } = this.scale;
        this.cameras.main.setBackgroundColor(0x101b34);
        this.add.rectangle(width / 2, height / 2, width, height, 0x101b34);
        this.heading = this.add.text(width / 2, height * 0.18, t('multiplayer.heading'), {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: '42px',
            color: '#f4e9c7',
            stroke: '#c5ad75',
            strokeThickness: 4
        }).setOrigin(0.5);
        const back = this.add.text(width / 2, height * 0.92, t('multiplayer.back'), {
            fontFamily: 'Arial, sans-serif',
            fontSize: '15px',
            color: '#c5ad75'
        }).setOrigin(0.5).setInteractive({ useHandCursor: true });
        back.on('pointerdown', this.returnToMenu, this);

        this.statusText = this.add.text(width / 2, height * 0.34, t('multiplayer.chooseUsername'), {
            fontFamily: 'Arial, sans-serif',
            fontSize: '21px',
            color: '#f0d7a0',
            align: 'center'
        }).setOrigin(0.5);
        this.errorText = this.add.text(width / 2, height * 0.42, '', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '16px',
            color: '#ff9b83',
            align: 'center'
        }).setOrigin(0.5);
        this.chatText = this.add.text(width / 2, height * 0.62, '', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '16px',
            color: '#edf1df',
            align: 'left',
            wordWrap: { width: Math.min(560, width - 48) }
        }).setOrigin(0.5);

        this.usernameInput = this.add.dom(width / 2, height * 0.51).createFromHTML(
            '<form style="display:flex;gap:8px;font:16px Arial,sans-serif">' +
            `<input name="username" maxlength="20" required autocomplete="nickname" placeholder="${t('multiplayer.usernamePlaceholder')}" ` +
            'style="width:250px;padding:12px;border:2px solid #c5ad75;border-radius:6px;background:#17283b;color:#fff">' +
            `<button style="padding:12px 18px;border:0;border-radius:6px;background:#c5ad75;color:#17283b;font-weight:bold;cursor:pointer">${t('multiplayer.join')}</button>` +
            '</form>'
        ).setOrigin(0.5).setDepth(10);

        this.usernameInput.addListener('submit');
        this.usernameInput.on('submit', (event: Event) =>
        {
            event.preventDefault();
            if (this.joining) return;
            const form = event.target as HTMLFormElement;
            const input = form.elements.namedItem('username') as HTMLInputElement | null;
            this.joinQueue(input?.value.trim() || '');
        });

        this.input.keyboard?.on('keydown-ESC', this.returnToMenu, this);
        this.scale.on('resize', this.handleResize, this);
        this.events.once('shutdown', this.cleanup, this);
        EventBus.emit('current-scene-ready', this);
    }

    joinQueue (username: string)
    {
        playOptionalSound(this, 'click');
        if (!username)
        {
            this.errorText?.setText(t('multiplayer.enterUsername'));
            return;
        }

        this.username = username.slice(0, 20);
        this.joining = true;
        this.statusText.setText(t('multiplayer.connecting'));
        this.errorText?.setText('');
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const endpoint = import.meta.env.VITE_MULTIPLAYER_URL || `${protocol}//${window.location.hostname}:8081`;
        this.socket = new WebSocket(endpoint);
        this.socket.addEventListener('open', () =>
        {
            this.socket?.send(JSON.stringify({
                type: 'join',
                username: this.username,
                character: this.registry.get('explorerCharacter') === 'female' ? 'female' : 'male'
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
                this.errorText?.setText(t('multiplayer.unreadable'));
            }
        };
        this.socket.addEventListener('message', this.messageHandler);
        this.socket.addEventListener('error', () =>
        {
            this.joining = false;
            this.errorText?.setText(t('multiplayer.cannotConnect', { endpoint }));
            this.statusText.setText(t('multiplayer.connectionFailed'));
        });
        this.socket.addEventListener('close', () =>
        {
            if (!this.matched && this.joining)
            {
                this.joining = false;
                this.statusText.setText(t('multiplayer.disconnected'));
            }
        });
    }

    handleMessage (message: ServerMessage)
    {
        if (message.type === 'queue-state')
        {
            this.statusText.setText(t('multiplayer.waiting', {
                count: message.count || 1,
                roomSize: message.roomSize || 5
            }));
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
            this.errorText?.setText(message.text
                ? localizeServerMessage(message.text)
                : t('multiplayer.serverRejected'));
        }
    }

    showLobbyChat ()
    {
        if (this.chatInput || !this.socket) return;

        this.usernameInput.setVisible(false);
        this.chatInput = this.add.dom(this.scale.width / 2, this.scale.height * 0.82).createFromHTML(
            '<form style="display:flex;gap:8px;font:15px Arial,sans-serif">' +
            `<input name="message" maxlength="300" autocomplete="off" placeholder="${t('multiplayer.chatPlaceholder')}" ` +
            'style="width:340px;padding:10px;border:2px solid #c5ad75;border-radius:6px;background:#17283b;color:#fff">' +
            `<button style="padding:10px 15px;border:0;border-radius:6px;background:#c5ad75;color:#17283b;font-weight:bold;cursor:pointer">${t('multiplayer.send')}</button>` +
            '</form>'
        ).setOrigin(0.5).setDepth(10);
        this.chatInput.addListener('submit');
        this.chatInput.on('submit', (event: Event) =>
        {
            event.preventDefault();
            event.stopPropagation();
            const form = event.target as HTMLFormElement;
            const input = form.elements.namedItem('message') as HTMLInputElement | null;
            this.sendChat(input?.value || '');
            if (input) input.value = '';
        });
    }

    sendChat (text: string)
    {
        const trimmed = text.trim();
        if (!trimmed || this.socket?.readyState !== WebSocket.OPEN) return;
        playOptionalSound(this, 'click');
        this.socket.send(JSON.stringify({ type: 'chat', text: trimmed }));
    }

    addChatLine (username: string, text: string, timestamp?: string)
    {
        const time = timestamp ? new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
        this.chatLines.push(`[${time}] ${username}: ${text}`);
        this.chatLines = this.chatLines.slice(-7);
        this.chatText.setText(this.chatLines.join('\n'));
    }

    handleResize (size: Phaser.Structs.Size)
    {
        this.heading.setPosition(size.width / 2, size.height * 0.18);
        this.statusText.setPosition(size.width / 2, size.height * 0.34);
        this.errorText?.setPosition(size.width / 2, size.height * 0.42);
        this.chatText.setPosition(size.width / 2, size.height * 0.62)
            .setWordWrapWidth(Math.min(560, size.width - 48));
        this.usernameInput.setPosition(size.width / 2, size.height * 0.51);
        this.chatInput?.setPosition(size.width / 2, size.height * 0.82);
    }

    returnToMenu ()
    {
        this.scene.start('MainMenu');
    }

    cleanup ()
    {
        this.scale.off('resize', this.handleResize, this);
        this.input.keyboard?.off('keydown-ESC', this.returnToMenu, this);
        if (this.socket && !this.matched)
        {
            this.socket.close();
        }
        this.socket?.removeEventListener('message', this.messageHandler!);
        this.socket = undefined;
    }
}
