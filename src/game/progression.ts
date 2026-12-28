import { t } from './i18n';

export type GemKind = 'red' | 'blue' | 'emerald' | 'amber';

export type RunEconomy = {
    coins: number;
    mapUnlocked: boolean;
};

export type EconomyWidget = {
    update: (coins: number, gemCounts: Record<GemKind, number>, gemTarget: number) => void;
    destroy: () => void;
};

const economyStorageKey = 'treasureHunt.economy.v1';

export function loadRunEconomy (): RunEconomy
{
    try
    {
        const raw = window.localStorage.getItem(economyStorageKey);
        if (!raw) return { coins: 0, mapUnlocked: false };
        const parsed = JSON.parse(raw) as Partial<RunEconomy>;
        return {
            coins: Number.isFinite(parsed.coins) ? Math.max(0, Math.floor(parsed.coins!)) : 0,
            mapUnlocked: parsed.mapUnlocked === true
        };
    }
    catch (error)
    {
        console.warn('Unable to read Treasure Hunt economy state.', error);
        return { coins: 0, mapUnlocked: false };
    }
}

export function saveRunEconomy (economy: RunEconomy)
{
    try
    {
        window.localStorage.setItem(economyStorageKey, JSON.stringify({
            coins: Math.max(0, Math.floor(economy.coins)),
            mapUnlocked: economy.mapUnlocked
        }));
    }
    catch (error)
    {
        console.warn('Unable to save Treasure Hunt economy state.', error);
    }
}

export function createEconomyWidget (): EconomyWidget
{
    const widget = document.createElement('div');
    widget.className = 'economy-widget';
    widget.setAttribute('role', 'status');
    widget.setAttribute('aria-live', 'polite');

    const coin = document.createElement('span');
    coin.className = 'economy-widget__coin';
    coin.textContent = '●';
    const coinCount = document.createElement('span');
    coinCount.className = 'economy-widget__count';

    const gems = document.createElement('span');
    gems.className = 'economy-widget__gems';
    const gemElements = (['red', 'blue', 'emerald', 'amber'] as GemKind[]).map(kind =>
    {
        const item = document.createElement('span');
        item.className = `economy-widget__gem economy-widget__gem--${kind}`;
        item.textContent = '◆';
        const count = document.createElement('span');
        count.className = 'economy-widget__gem-count';
        item.append(count);
        gems.append(item);
        return { kind, count };
    });

    widget.append(coin, coinCount, gems);
    document.body.append(widget);

    const update = (coins: number, gemCounts: Record<GemKind, number>, gemTarget: number) =>
    {
        coinCount.textContent = String(coins);
        gemElements.forEach(({ kind, count }) =>
        {
            count.textContent = String(gemCounts[kind]);
        });
        const collected = Object.values(gemCounts).reduce((sum, value) => sum + value, 0);
        widget.setAttribute('aria-label',
            `${t('game.coins')}: ${coins}; ${t('game.gems')}: ${collected}/${gemTarget}`);
    };

    return {
        update,
        destroy: () => widget.remove()
    };
}

export function animateInventoryPickup (
    sourceRect: DOMRect,
    targetX: number,
    targetY: number
)
{
    const pickup = document.createElement('div');
    pickup.className = 'inventory-fly';
    pickup.textContent = '◆';
    pickup.style.left = `${sourceRect.left + sourceRect.width / 2}px`;
    pickup.style.top = `${sourceRect.top + sourceRect.height / 2}px`;
    document.body.append(pickup);
    const startX = sourceRect.left + sourceRect.width / 2;
    const startY = sourceRect.top + sourceRect.height / 2;
    pickup.animate([
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
        {
            transform: `translate(${targetX - startX - 10}px, ${targetY - startY - 10}px) scale(.35)`,
            opacity: .15
        }
    ], {
        duration: 720,
        easing: 'cubic-bezier(.2,.8,.2,1)'
    }).finished.then(() => pickup.remove(), () => pickup.remove());
}

export function openSequenceMiniGame (
    onComplete: (sourceRect: DOMRect) => void,
    onCancel: () => void,
    onFail?: () => void
): HTMLDivElement
{
    const overlay = document.createElement('div');
    overlay.className = 'clue-mini-game';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.innerHTML =
        '<section class="clue-mini-game__card">' +
        '<h2 class="clue-mini-game__title"></h2>' +
        '<p class="clue-mini-game__instructions"></p>' +
        '<div class="clue-mini-game__sequence" aria-live="polite"></div>' +
        '<div class="clue-mini-game__buttons"></div>' +
        '<button type="button" class="clue-mini-game__cancel"></button>' +
        '</section>';

    const title = overlay.querySelector<HTMLElement>('.clue-mini-game__title')!;
    const instructions = overlay.querySelector<HTMLElement>('.clue-mini-game__instructions')!;
    const sequenceElement = overlay.querySelector<HTMLElement>('.clue-mini-game__sequence')!;
    const buttonContainer = overlay.querySelector<HTMLElement>('.clue-mini-game__buttons')!;
    const cancel = overlay.querySelector<HTMLButtonElement>('.clue-mini-game__cancel')!;
    title.textContent = t('game.unlockClue');
    instructions.textContent = t('game.unlockClueInstructions');
    cancel.textContent = t('game.cancel');

    const sequence = Array.from({ length: 4 }, () => Math.floor(Math.random() * 4));
    let inputIndex = 0;
    let acceptingInput = false;
    let closed = false;

    const close = () =>
    {
        if (closed) return;
        closed = true;
        overlay.remove();
        onCancel();
    };

    const showSequence = () =>
    {
        if (closed) return;
        acceptingInput = false;
        inputIndex = 0;
        sequenceElement.textContent = t('game.watchSequence');
        sequence.forEach((step, index) =>
        {
            window.setTimeout(() =>
            {
                if (closed) return;
                sequenceElement.textContent = String(step + 1);
                sequenceElement.dataset.step = String(step);
                if (index === sequence.length - 1)
                {
                    window.setTimeout(() =>
                    {
                        if (closed) return;
                        sequenceElement.textContent = t('game.repeatSequence');
                        sequenceElement.dataset.step = '';
                        acceptingInput = true;
                    }, 520);
                }
            }, 520 * index);
        });
    };

    const colors = ['#df4d45', '#3a89db', '#39a96b', '#d6a336'];
    sequence.forEach((_, index) =>
    {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'clue-mini-game__button';
        button.style.background = colors[index];
        button.setAttribute('aria-label', `${index + 1}`);
        button.textContent = String(index + 1);
        button.addEventListener('pointerdown', event =>
        {
            event.preventDefault();
            event.stopPropagation();
            if (!acceptingInput || closed) return;
            if (sequence[inputIndex] !== index)
            {
                acceptingInput = false;
                onFail?.();
                sequenceElement.textContent = t('game.tryAgain');
                window.setTimeout(showSequence, 650);
                return;
            }
            inputIndex++;
            if (inputIndex === sequence.length)
            {
                closed = true;
                const sourceRect = overlay.querySelector<HTMLElement>('.clue-mini-game__card')!.getBoundingClientRect();
                overlay.remove();
                onComplete(sourceRect);
            }
        });
        buttonContainer.append(button);
    });

    cancel.addEventListener('click', event =>
    {
        event.preventDefault();
        event.stopPropagation();
        close();
    });
    overlay.addEventListener('pointerdown', event => event.stopPropagation());
    document.body.append(overlay);
    window.setTimeout(showSequence, 280);
    return overlay;
}
