import { EventBus } from '../EventBus';
import { Scene } from 'phaser';
import { t } from '../i18n';

export class GameOver extends Scene
{
    camera: Phaser.Cameras.Scene2D.Camera;
    background: Phaser.GameObjects.Image;
    gameOverText : Phaser.GameObjects.Text;

    constructor ()
    {
        super('GameOver');
    }

    create ()
    {
        this.camera = this.cameras.main;
        this.camera.setBackgroundColor(0x101b34);

        this.background = this.add.image(this.scale.width / 2, this.scale.height / 2, 'background');
        this.background.setAlpha(0.5);

        this.gameOverText = this.add.text(this.scale.width / 2, this.scale.height / 2, t('game.over'), {
            fontFamily: 'Arial Black', fontSize: 64, color: '#ffffff',
            stroke: '#000000', strokeThickness: 8,
            align: 'center'
        }).setOrigin(0.5).setDepth(100);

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
        this.gameOverText.setPosition(gameSize.width / 2, gameSize.height / 2);
    }

    changeScene ()
    {
        this.scene.start('MainMenu');
    }
}
