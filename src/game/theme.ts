export type Theme = 'christmas' | 'jungle';

const storageKey = 'treasureHunt.theme';

export function getTheme (): Theme
{
    if (typeof window === 'undefined') return 'christmas';
    return window.localStorage.getItem(storageKey) === 'jungle'
        ? 'jungle'
        : 'christmas';
}

export function setTheme (theme: Theme)
{
    if (typeof window !== 'undefined')
    {
        window.localStorage.setItem(storageKey, theme);
    }
    applyTheme(theme);
    if (typeof window !== 'undefined')
    {
        window.dispatchEvent(new CustomEvent('treasurehunt-theme-change', {
            detail: { theme }
        }));
    }
}

export function applyTheme (theme: Theme)
{
    if (typeof document === 'undefined') return;
    document.body.classList.toggle('theme-christmas', theme === 'christmas');
    document.body.classList.toggle('theme-jungle', theme === 'jungle');
    document.body.dataset.theme = theme;
}

export function createChristmasSky (target: HTMLElement, fixed = false): HTMLDivElement
{
    const sky = document.createElement('div');
    sky.className = `christmas-sky${fixed ? ' christmas-sky--fixed' : ''}`;
    sky.setAttribute('aria-hidden', 'true');
    sky.innerHTML =
        '<div class="christmas-sky__stars"></div>' +
        '<div class="christmas-sky__snow"></div>' +
        '<div class="christmas-sky__trail"></div>' +
        '<div class="christmas-sky__sleigh">' +
        '<svg viewBox="0 0 420 125" focusable="false">' +
        '<g class="christmas-sky__reindeer">' +
        '<path d="M42 47c20-12 45-10 59 6l12 13-12 8-20-15-22 4-17-16Z"/>' +
        '<path d="M96 53l21-15 13 7-14 15Z"/>' +
        '<path d="M112 42l9-22m-2 7 13-9m-17 13-12-11"/>' +
        '<path d="M65 68l-5 35m18-35 8 35m-39-39-12 25m65-18 12 24"/>' +
        '<path d="M147 54c18-10 39-8 51 5l11 12-11 8-17-14-20 4-14-15Z"/>' +
        '<path d="M193 57l19-14 12 7-13 14Z"/>' +
        '<path d="M209 47l8-21m-2 7 12-9m-16 13-11-11"/>' +
        '<path d="M167 69l-4 33m16-32 7 32m-36-36-11 23m59-16 11 22"/>' +
        '</g>' +
        '<g class="christmas-sky__harness">' +
        '<path d="M110 58c31 5 57 5 87 0M205 62c22 4 42 4 62-2"/>' +
        '</g>' +
        '<g class="christmas-sky__sled">' +
        '<path d="M258 30h96l26 42h-99Z"/>' +
        '<path d="M279 23h74l18 12h-96Z"/>' +
        '<path d="M272 72c30 20 76 22 122 7"/>' +
        '<path d="M380 43c17-10 24-9 33-2"/>' +
        '<circle cx="350" cy="16" r="11"/>' +
        '<path d="M343 13c9-18 20-19 28-1"/>' +
        '</g>' +
        '</svg></div>';

    const stars = sky.querySelector('.christmas-sky__stars')!;
    const snow = sky.querySelector('.christmas-sky__snow')!;
    for (let index = 0; index < 22; index++)
    {
        const star = document.createElement('i');
        star.style.left = `${(index * 47 + 3) % 100}%`;
        star.style.top = `${(index * 29 + 7) % 68}%`;
        star.style.animationDelay = `${-(index % 7) * 0.45}s`;
        stars.append(star);
    }
    for (let index = 0; index < 34; index++)
    {
        const flake = document.createElement('i');
        flake.style.left = `${(index * 37 + 11) % 100}%`;
        flake.style.animationDelay = `${-(index * 0.49) % 13}s`;
        flake.style.animationDuration = `${8 + (index % 6) * 1.15}s`;
        flake.style.opacity = `${0.34 + (index % 4) * 0.17}`;
        snow.append(flake);
    }
    target.append(sky);
    return sky;
}
