import { getLanguage, Language, setLanguage, t } from './i18n';
import {
    getMusicVolume,
    getSfxVolume,
    setMusicVolume,
    setSfxVolume,
    toggleMusicMute,
    toggleSfxMute
} from './soundManager';

type LanguageOption = {
    language: Language;
    label: 'settings.english' | 'settings.bulgarian' | 'settings.italian' |
        'settings.greek' | 'settings.german' | 'settings.french' |
        'settings.korean' | 'settings.japanese';
};

const languageOptions: LanguageOption[] = [
    { language: 'en', label: 'settings.english' },
    { language: 'bg', label: 'settings.bulgarian' },
    { language: 'it', label: 'settings.italian' },
    { language: 'el', label: 'settings.greek' },
    { language: 'de', label: 'settings.german' },
    { language: 'fr', label: 'settings.french' },
    { language: 'ko', label: 'settings.korean' },
    { language: 'ja', label: 'settings.japanese' }
];

export type ModalController = {
    close: () => void;
};

export type SettingsModal = ModalController;

export function createSettingsModal (
    deviceMode: 'pc' | 'mobile',
    onLanguageChange: () => void,
    onClose: () => void
): SettingsModal
{
    const overlay = createOverlay('settings-modal');
    const card = createCard('settings-modal__card', t('settings.title'));
    const closeX = createButton('settings-modal__close-x', '×', t('settings.close'), () => close());
    const title = document.createElement('h2');
    title.className = 'game-modal__title';
    const controls = document.createElement('p');
    controls.className = 'settings-modal__controls';
    const languageLabel = document.createElement('h3');
    languageLabel.className = 'settings-modal__language-label';
    const options = document.createElement('div');
    options.className = 'settings-modal__languages';
    const closeButton = createButton('game-modal__button game-modal__button--secondary', '', '', () => close());
    const musicLabel = document.createElement('h3');
    musicLabel.className = 'settings-modal__music-label';
    const musicControls = document.createElement('div');
    musicControls.className = 'settings-modal__music-controls';
    const muteButton = createButton(
        'settings-modal__mute',
        '🔊',
        '',
        () =>
        {
            toggleMusicMute();
            refreshMusicControls();
        }
    );
    const volumeSlider = document.createElement('input');
    volumeSlider.type = 'range';
    volumeSlider.className = 'settings-modal__volume';
    volumeSlider.min = '0';
    volumeSlider.max = '1';
    volumeSlider.step = '0.01';
    volumeSlider.value = String(getMusicVolume());
    volumeSlider.setAttribute('aria-label', t('settings.musicVolume'));
    volumeSlider.addEventListener('input', () =>
    {
        setMusicVolume(Number(volumeSlider.value));
        refreshMusicControls();
    });
    const sfxLabel = document.createElement('h3');
    sfxLabel.className = 'settings-modal__music-label';
    const sfxControls = document.createElement('div');
    sfxControls.className = 'settings-modal__music-controls';
    const sfxMuteButton = createButton(
        'settings-modal__mute',
        '🔊',
        '',
        () =>
        {
            toggleSfxMute();
            refreshSfxControls();
        }
    );
    const sfxSlider = document.createElement('input');
    sfxSlider.type = 'range';
    sfxSlider.className = 'settings-modal__volume';
    sfxSlider.min = '0';
    sfxSlider.max = '1';
    sfxSlider.step = '0.01';
    sfxSlider.value = String(getSfxVolume());
    sfxSlider.setAttribute('aria-label', t('settings.sfxVolume'));
    sfxSlider.addEventListener('input', () =>
    {
        setSfxVolume(Number(sfxSlider.value));
        refreshSfxControls();
    });

    title.textContent = t('settings.title');
    controls.textContent = deviceMode === 'mobile'
        ? t('settings.controlsMobile')
        : t('settings.controlsPc');
    languageLabel.textContent = t('settings.language');

    const optionButtons = languageOptions.map(option =>
    {
        const button = createButton(
            'settings-modal__language-option',
            t(option.label),
            t(option.label),
            () =>
            {
                setLanguage(option.language);
                refreshLabels();
                onLanguageChange();
            }
        );
        button.dataset.language = option.language;
        options.append(button);
        return button;
    });

    closeButton.textContent = t('settings.close');
    closeButton.setAttribute('aria-label', t('settings.close'));
    card.append(
        closeX, title, controls,
        musicLabel, musicControls,
        sfxLabel, sfxControls,
        languageLabel, options, closeButton
    );
    overlay.append(card);

    let closed = false;
    const handleKeyDown = (event: KeyboardEvent) =>
    {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        close();
    };
    const handleBackdropClick = (event: MouseEvent) =>
    {
        event.stopPropagation();
        if (event.target === overlay) close();
    };
    overlay.addEventListener('keydown', handleKeyDown);
    overlay.addEventListener('pointerdown', stopPropagation);
    overlay.addEventListener('click', handleBackdropClick);
    document.body.append(overlay);
    closeButton.focus();
    refreshLabels();
    musicControls.append(muteButton, volumeSlider);
    sfxControls.append(sfxMuteButton, sfxSlider);
    refreshMusicControls();
    refreshSfxControls();

    function refreshLabels ()
    {
        title.textContent = t('settings.title');
        controls.textContent = deviceMode === 'mobile'
            ? t('settings.controlsMobile')
            : t('settings.controlsPc');
        languageLabel.textContent = t('settings.language');
        musicLabel.textContent = t('settings.musicVolume');
        sfxLabel.textContent = t('settings.sfxVolume');
        closeX.setAttribute('aria-label', t('settings.close'));
        closeButton.textContent = t('settings.close');
        closeButton.setAttribute('aria-label', t('settings.close'));
        optionButtons.forEach((button, index) =>
        {
            button.textContent = t(languageOptions[index].label);
            button.setAttribute('aria-pressed', String(getLanguage() === languageOptions[index].language));
        });
        refreshMusicControls();
        refreshSfxControls();
    }

    function refreshSfxControls ()
    {
        const volume = getSfxVolume();
        sfxSlider.value = String(volume);
        sfxSlider.setAttribute('aria-label', t('settings.sfxVolume'));
        sfxMuteButton.textContent = volume > 0 ? '🔊' : '🔇';
        const label = volume > 0 ? t('settings.muteSfx') : t('settings.restoreSfx');
        sfxMuteButton.setAttribute('aria-label', label);
        sfxMuteButton.title = label;
    }

    function refreshMusicControls ()
    {
        const volume = getMusicVolume();
        volumeSlider.value = String(volume);
        volumeSlider.setAttribute('aria-label', t('settings.musicVolume'));
        muteButton.textContent = volume > 0 ? '🔊' : '🔇';
        const label = volume > 0 ? t('settings.mute') : t('settings.restore');
        muteButton.setAttribute('aria-label', label);
        muteButton.title = label;
    }

    function close ()
    {
        if (closed) return;
        closed = true;
        overlay.removeEventListener('keydown', handleKeyDown);
        overlay.removeEventListener('pointerdown', stopPropagation);
        overlay.removeEventListener('click', handleBackdropClick);
        overlay.remove();
        onClose();
    }

    return { close };
}

export function createLeaveConfirmationModal (
    onConfirm: () => void,
    onClose: () => void
): ModalController
{
    const overlay = createOverlay('leave-modal');
    const card = createCard('leave-modal__card', t('leave.title'));
    const title = document.createElement('h2');
    title.className = 'game-modal__title';
    title.textContent = t('leave.title');
    const message = document.createElement('p');
    message.className = 'leave-modal__message';
    message.textContent = t('leave.message');

    const leaveButton = createButton(
        'game-modal__button game-modal__button--primary',
        t('leave.yes'),
        t('leave.yes'),
        () =>
        {
            close();
            onConfirm();
        }
    );
    const cancelButton = createButton(
        'game-modal__button game-modal__button--secondary',
        t('leave.cancel'),
        t('leave.cancel'),
        () => close()
    );
    const actions = document.createElement('div');
    actions.className = 'game-modal__actions';
    actions.append(leaveButton, cancelButton);
    card.append(title, message, actions);
    overlay.append(card);

    let closed = false;
    const handleKeyDown = (event: KeyboardEvent) =>
    {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        close();
    };
    const handleBackdropClick = (event: MouseEvent) =>
    {
        event.stopPropagation();
        if (event.target === overlay) close();
    };
    overlay.addEventListener('keydown', handleKeyDown);
    overlay.addEventListener('pointerdown', stopPropagation);
    overlay.addEventListener('click', handleBackdropClick);
    document.body.append(overlay);
    cancelButton.focus();

    function close ()
    {
        if (closed) return;
        closed = true;
        overlay.removeEventListener('keydown', handleKeyDown);
        overlay.removeEventListener('pointerdown', stopPropagation);
        overlay.removeEventListener('click', handleBackdropClick);
        overlay.remove();
        onClose();
    }

    return { close };
}

function createOverlay (className: string)
{
    const overlay = document.createElement('div');
    overlay.className = `game-modal ${className}`;
    overlay.setAttribute('role', 'presentation');
    return overlay;
}

function createCard (className: string, label: string)
{
    const card = document.createElement('section');
    card.className = `game-modal__card ${className}`;
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-label', label);
    card.addEventListener('click', stopPropagation);
    return card;
}

function createButton (
    className: string,
    label: string,
    accessibleLabel: string,
    action: () => void
)
{
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = label;
    button.setAttribute('aria-label', accessibleLabel);
    button.addEventListener('pointerdown', stopPropagation);
    button.addEventListener('click', event =>
    {
        event.stopPropagation();
        action();
    });
    return button;
}

function stopPropagation (event: Event)
{
    event.stopPropagation();
}
