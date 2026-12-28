export type SharedMenuShell = {
    shell: HTMLElement;
    restore: () => void;
};

export function adoptMenuShell (
    view: HTMLElement,
    viewClass: string
): SharedMenuShell | undefined
{
    const shell = document.querySelector<HTMLElement>('.main-menu-actions');
    if (!shell) return undefined;

    const originalNodes = Array.from(shell.childNodes);
    originalNodes.forEach(node => node.remove());
    shell.classList.add('main-menu-actions--view', viewClass);
    shell.append(view);
    let restored = false;

    return {
        shell,
        restore: () =>
        {
            if (restored) return;
            restored = true;
            view.remove();
            originalNodes.forEach(node => shell.append(node));
            shell.classList.remove('main-menu-actions--view', viewClass);
        }
    };
}
