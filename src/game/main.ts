import { Boot } from './scenes/Boot';
import { GameOver } from './scenes/GameOver';
import { Game as MainGame } from './scenes/Game';
import { MainMenu } from './scenes/MainMenu';
import { AUTO, Game, Scale } from 'phaser';
import { Preloader } from './scenes/Preloader';
import { Multiplayer } from './scenes/Multiplayer';
import { PreGame } from './scenes/PreGame';
import { setDetectedDeviceMode } from './deviceMode';

//  Find out more information about the Game Config at:
//  https://docs.phaser.io/api-documentation/typedef/types-core#gameconfig
const config: Phaser.Types.Core.GameConfig = {
    type: AUTO,
    parent: 'game-container',
    backgroundColor: '#101b34',
    pixelArt: false,
    roundPixels: false,
    render: {
        antialias: true,
        antialiasGL: true,
        roundPixels: false
    },
    scale: {
        mode: Scale.NONE,
        width: 1024,
        height: 768,
        autoCenter: Scale.CENTER_BOTH
    },
    dom: {
        createContainer: true
    },
    physics: {
        default: 'arcade',
        arcade: {
            debug: false
        }
    },
    scene: [
        Boot,
        Preloader,
        MainMenu,
        PreGame,
        Multiplayer,
        MainGame,
        GameOver
    ]
};

const StartGame = (parent: string) => {

    const game = new Game({ ...config, parent });
    const resizeGame = () =>
    {
        const width = Math.max(1, window.innerWidth);
        const height = Math.max(1, window.innerHeight);

        setDetectedDeviceMode(game.registry);
        game.scale.resize(width, height);
        game.scene.getScenes<Phaser.Scene[]>(true).forEach(scene =>
        {
            scene.cameras.resize(width, height);
        });
    };

    window.addEventListener('resize', resizeGame);
    window.addEventListener('orientationchange', resizeGame);
    document.addEventListener('fullscreenchange', resizeGame);
    resizeGame();

    game.events.once('destroy', () =>
    {
        window.removeEventListener('resize', resizeGame);
        window.removeEventListener('orientationchange', resizeGame);
        document.removeEventListener('fullscreenchange', resizeGame);
    });

    return game;

}

export default StartGame;
