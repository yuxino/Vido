import Vido, { type VidoPreview } from 'vido';

const player = new Vido({ el: '#player' });
const preview: VidoPreview = { src: 'frames.jpg', frames: 4, columns: 2 };
const tracks = [{ src: 'b.en.vtt', srclang: 'en', label: 'English' }];

player.src = 'a.mp4';
player.setSource('a.mp4');
player.setSource('a.mp4', 'a.jpg');
player.setSource('a.mp4', 'a.jpg', preview);
player.setSource('a.mp4', undefined);
player.setSource('a.mp4', undefined, preview);
player.setSource('a.mp4', undefined, undefined);

// Existing wrappers may forward the arguments or override the original method.
const args: Parameters<typeof player.setSource> = ['a.mp4', undefined, preview];
player.setSource.call(player, ...args);
player.setSource.apply(player, args);
class LegacyPlayer extends Vido {
  override setSource(src: string, poster?: string, preview?: VidoPreview) {
    super.setSource(src, poster, preview);
  }
}

player.setSource('b.mp4', { tracks });
player.setSource('b.mp4', { poster: 'b.jpg', preview, tracks });
player.setSource('b-hd.mp4', { preview });
player.setSource('c.mp4', { tracks: [] });

// @ts-expect-error Put preview inside the options, never in a third argument.
player.setSource('b.mp4', { tracks }, preview);
// @ts-expect-error Only a preview can follow a poster string.
player.setSource('b.mp4', 'b.jpg', { tracks });
// @ts-expect-error Tracks are not a fourth positional argument.
player.setSource('b.mp4', 'b.jpg', preview, tracks);
// @ts-expect-error Source options do not accept a full set of player settings.
player.setSource('b.mp4', { tracks, autoplay: true });
// @ts-expect-error A WebVTT track must include its language and label.
player.setSource('b.mp4', { tracks: [{ src: 'b.vtt' }] });
