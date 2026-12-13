import { t } from './i18n';

export type GameHudControls = {
    destroy: () => void;
    refresh: () => void;
};

export function createGameHudControls (
    onHome: () => void,
    onSettings: () => void,
    onMap: () => void
): GameHudControls
{
    const controls = document.createElement('div');
    controls.className = 'hud-controls';
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', t('hud.controls'));

    const home = createIconButton('hud-controls__button--home', homeIcon, onHome);
    const map = createIconButton('hud-controls__button--map', mapIcon, onMap);
    const settings = createIconButton('hud-controls__button--settings', settingsIcon, onSettings);
    controls.append(home, map, settings);
    document.body.append(controls);
    const refresh = () =>
    {
        controls.setAttribute('aria-label', t('hud.controls'));
        home.setAttribute('aria-label', t('hud.home'));
        home.title = t('hud.home');
        map.setAttribute('aria-label', 'Open full map (M)');
        map.title = 'Open full map (M)';
        settings.setAttribute('aria-label', t('hud.settings'));
        settings.title = t('hud.settings');
    };
    refresh();

    return {
        destroy: () =>
        {
            controls.remove();
        },
        refresh
    };
}

function createIconButton (
    className: string,
    iconMarkup: string,
    action: () => void
)
{
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `hud-controls__button ${className}`;
    button.innerHTML = iconMarkup;
    button.addEventListener('pointerdown', event => event.stopPropagation());
    button.addEventListener('click', event =>
    {
        event.stopPropagation();
        action();
    });
    return button;
}

const homeIcon = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<path d="M3 10.5 12 3l9 7.5M5 9v12h14V9M9 21v-7h6v7" />' +
    '</svg>';

const settingsIcon = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<path d="M12 2.8v2.1M12 19.1v2.1M4.6 4.6l1.5 1.5M17.9 17.9l1.5 1.5' +
    'M2.8 12h2.1M19.1 12h2.1M4.6 19.4l1.5-1.5M17.9 6.1l1.5-1.5" />' +
    '<circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2.5" />' +
    '</svg>';

const mapIcon = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<path d="M3 6.5 8.5 4l7 2.5L21 4v13.5L15.5 20l-7-2.5L3 20V6.5Z" />' +
    '<path d="M8.5 4v13.5M15.5 6.5V20" />' +
    '<circle cx="12" cy="11" r="2.2" />' +
    '</svg>';
