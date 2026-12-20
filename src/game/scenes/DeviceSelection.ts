import { EventBus } from '../EventBus';
import * as Phaser from 'phaser';
import { t } from '../i18n';
import { playOptionalSound } from '../soundManager';

type DeviceOption = {
    mode: 'pc' | 'mobile';
    container: Phaser.GameObjects.Container;
    background: Phaser.GameObjects.Graphics;
    icon: Phaser.GameObjects.Graphics;
    title: Phaser.GameObjects.Text;
    subtitle: Phaser.GameObjects.Text;
};

export class DeviceSelection extends Phaser.Scene
{
    background!: Phaser.GameObjects.Graphics;
    heading!: Phaser.GameObjects.Text;
    prompt!: Phaser.GameObjects.Text;
    options: DeviceOption[] = [];

    constructor ()
    {
        super('DeviceSelection');
    }

    create ()
    {
        this.background = this.add.graphics().setDepth(-10);
        this.heading = this.add.text(0, 0, 'TREASURE HUNT', {
            fontFamily: 'Arial Black, Impact, sans-serif',
            fontSize: '56px',
            color: '#f4e9c7',
            stroke: '#c5ad75',
            strokeThickness: 6,
            align: 'center'
        }).setOrigin(0.5).setDepth(10);
        this.prompt = this.add.text(0, 0, t('device.prompt'), {
            fontFamily: 'Arial, sans-serif',
            fontSize: '26px',
            color: '#f0d7a0',
            align: 'center'
        }).setOrigin(0.5).setDepth(10);

        this.options = [
            this.createOption('pc', t('device.pc'), t('device.pcSubtitle')),
            this.createOption('mobile', t('device.mobile'), t('device.mobileSubtitle'))
        ];
        this.layout(this.scale.width, this.scale.height);
        this.scale.on('resize', this.handleResize, this);
        this.events.once('shutdown', () =>
        {
            this.scale.off('resize', this.handleResize, this);
        });

        EventBus.emit('current-scene-ready', this);
    }

    createOption (mode: 'pc' | 'mobile', title: string, subtitle: string): DeviceOption
    {
        const container = this.add.container(0, 0);
        const background = this.add.graphics();
        const icon = this.add.graphics();
        const titleText = this.add.text(0, 52, title, {
            fontFamily: 'Arial Black, sans-serif',
            fontSize: '22px',
            color: '#fff2d6',
            align: 'center'
        }).setOrigin(0.5);
        const subtitleText = this.add.text(0, 84, subtitle, {
            fontFamily: 'Arial, sans-serif',
            fontSize: '15px',
            color: '#dfcfad',
            align: 'center'
        }).setOrigin(0.5);

        container.add([background, icon, titleText, subtitleText]);
        const option = { mode, container, background, icon, title: titleText, subtitle: subtitleText };

        container.on('pointerover', () => this.drawOption(option, true));
        container.on('pointerout', () => this.drawOption(option, false));
        container.on('pointerdown', () =>
        {
            this.tweens.add({ targets: container, scale: 0.97, duration: 70, yoyo: true });
        });
        container.on('pointerup', () => this.selectDevice(mode));

        return option;
    }

    drawOption (option: DeviceOption, hovered: boolean)
    {
        const width = Math.min(360, (this.scale.width - 64) / 2);
        const height = Math.min(250, this.scale.height * 0.42);
        const radius = 22;

        option.background.clear();
        option.background.fillStyle(0x000000, 0.22);
        option.background.fillRoundedRect(-width / 2 + 3, -height / 2 + 8, width, height, radius);
        option.background.fillGradientStyle(
            hovered ? 0x455b70 : 0x293d54,
            hovered ? 0x344960 : 0x1d3046,
            hovered ? 0x927249 : 0x765d3f,
            hovered ? 0x796343 : 0x5b4935,
            0.96
        );
        option.background.fillRoundedRect(-width / 2, -height / 2, width, height, radius);
        option.background.lineStyle(hovered ? 3 : 2, hovered ? 0xffdf9a : 0xc5ad75, 0.95);
        option.background.strokeRoundedRect(-width / 2, -height / 2, width, height, radius);
        option.icon.clear();
        option.icon.lineStyle(5, 0xf4d9a8, 1);

        if (option.mode === 'pc')
        {
            option.icon.strokeRoundedRect(-35, -72, 70, 48, 6);
            option.icon.lineBetween(-14, -17, 14, -17);
            option.icon.lineBetween(0, -24, 0, -17);
            option.icon.lineBetween(-24, -12, 24, -12);
        }
        else
        {
            option.icon.strokeRoundedRect(-24, -79, 48, 73, 8);
            option.icon.lineBetween(-8, -16, 8, -16);
            option.icon.strokeCircle(0, -68, 2);
        }

        option.title.setY(22);
        option.subtitle.setY(54);
        option.container.setSize(width, height);
        option.container.setInteractive(
            new Phaser.Geom.Rectangle(-width / 2, -height / 2, width, height),
            Phaser.Geom.Rectangle.Contains
        );
        option.container.input!.cursor = 'pointer';
    }

    selectDevice (mode: 'pc' | 'mobile')
    {
        playOptionalSound(this, 'ui_click');
        this.registry.set('deviceMode', mode);
        this.scene.start('MainMenu');
    }

    handleResize (gameSize: Phaser.Structs.Size)
    {
        this.layout(gameSize.width, gameSize.height);
    }

    layout (width: number, height: number)
    {
        const centerX = width / 2;
        const centerY = height / 2;
        const cardWidth = Math.min(360, (width - 64) / 2);
        const gap = Math.min(28, width * 0.04);
        const offsetX = cardWidth / 2 + gap / 2;

        this.background.clear();
        this.background.fillGradientStyle(0x07152f, 0x101b34, 0x59351d, 0x9a6228, 1);
        this.background.fillRect(0, 0, width, height);
        this.heading.setPosition(centerX, height * 0.2)
            .setFontSize(Math.min(56, width * 0.085));
        this.prompt.setPosition(centerX, height * 0.34)
            .setFontSize(Math.min(26, width * 0.05));

        this.options.forEach((option, index) =>
        {
            option.container.setPosition(centerX + (index === 0 ? -offsetX : offsetX), centerY + height * 0.12);
            this.drawOption(option, false);
        });
    }
}
