export function playOptionalSound (
    scene: Phaser.Scene,
    key: string,
    loop = false
)
{
    if (!scene.cache.audio.exists(key))
    {
        return;
    }

    const existing = scene.sound.get(key);
    if (existing)
    {
        if (!existing.isPlaying)
        {
            existing.play();
        }
        return;
    }

    scene.sound.play(key, { loop });
}
