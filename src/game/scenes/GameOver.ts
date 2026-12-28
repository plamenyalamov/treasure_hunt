import { EventBus } from '../EventBus';
import { Scene } from 'phaser';
import { t } from '../i18n';
import { playOptionalSound, stopLoopingSfx, stopSceneMusic } from '../soundManager';

export class GameOver extends Scene
{
    camera: Phaser.Cameras.Scene2D.Camera;
    background: Phaser.GameObjects.Image;
    gameOverText : Phaser.GameObjects.Text;
    reasonText!: Phaser.GameObjects.Text;
    returnButton!: Phaser.GameObjects.Text;
    replayButton!: Phaser.GameObjects.Text;

    constructor ()
    {
        super('GameOver');
    }

    create ()
    {
        stopSceneMusic();
        stopLoopingSfx();
        this.camera = this.cameras.main;
        this.camera.setBackgroundColor(0x101b34);

        this.background = this.add.image(this.scale.width / 2, this.scale.height / 2, 'background');
        this.background.setAlpha(0.5).setDisplaySize(this.scale.width, this.scale.height);

        this.gameOverText = this.add.text(this.scale.width / 2, this.scale.height * 0.36, t('game.over'), {
            fontFamily: 'Arial Black', fontSize: 64, color: '#ffffff',
            stroke: '#000000', strokeThickness: 8,
            align: 'center'
        }).setOrigin(0.5).setDepth(100);
        this.reasonText = this.add.text(this.scale.width / 2, this.scale.height * 0.49,
            this.registry.get('gameOverReason') || t('game.deathReason', {
                reason: t('game.deathTrap')
            }), {
                fontFamily: 'Arial Black, sans-serif',
                fontSize: '28px',
                color: '#ffe28a',
                align: 'center',
                wordWrap: { width: Math.min(700, this.scale.width - 40) }
            }).setOrigin(0.5).setDepth(100);
        this.returnButton = this.createButton(
            this.scale.width * 0.38, this.scale.height * 0.66, t('game.mainMenu'), () => this.changeScene()
        );
        this.replayButton = this.createButton(
            this.scale.width * 0.62, this.scale.height * 0.66, t('game.restart'), () => this.playAgain()
        );
        playOptionalSound(this, 'player_death');

        this.scale.on('resize', this.handleResize, this);
        this.events.once('shutdown', () =>
        {
            this.scale.off('resize', this.handleResize, this);
        });
        EventBus.emit('current-scene-ready', this);
    }

    handleResize (gameSize: Phaser.Structs.Size)
    {
        this.background.setPosition(gameSize.width / 2, gameSize.height / 2);
        this.background.setDisplaySize(gameSize.width, gameSize.height);
        this.gameOverText.setPosition(gameSize.width / 2, gameSize.height * 0.36);
        this.reasonText.setPosition(gameSize.width / 2, gameSize.height * 0.49);
        this.returnButton.setPosition(gameSize.width * 0.38, gameSize.height * 0.66);
        this.replayButton.setPosition(gameSize.width * 0.62, gameSize.height * 0.66);
    }

    createButton (x: number, y: number, label: string, action: () => void)
    {
        const button = this.add.text(x, y, label, {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: '18px',
            color: '#17283b',
            backgroundColor: '#c5ad75',
            padding: { x: 18, y: 12 },
            align: 'center'
        }).setOrigin(0.5).setInteractive({ useHandCursor: true }).setDepth(100);
        button.on('pointerdown', () =>
        {
            playOptionalSound(this, 'ui_click');
            action();
        });
        return button;
    }

    playAgain ()
    {
        const mode = this.registry.get('gameMode');
        if (mode === 'multi')
        {
            this.scene.start('Multiplayer');
            return;
        }
        this.registry.set('gameMode', 'single');
        this.scene.start('Game');
    }

    changeScene ()
    {
        this.registry.set('gameMode', null);
        this.scene.start('MainMenu');
    }
}
