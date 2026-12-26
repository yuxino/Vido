export interface VidoTheme {
    /** Image URL (SVG, raster or blob). Pass false for the plain progress dot. */
    avatar?: string | false;
    /** Any valid CSS color; defaults to neutral charcoal. */
    accent?: string;
    /** 2–6 concrete CSS colors for a segmented progress bar. False restores the accent. */
    colors?: string[] | false;
    /** Disable the small companion animation. System reduced-motion always wins. */
    motion?: boolean;
}
export interface VidoTrack {
    src: string;
    srclang: string;
    label: string;
    default?: boolean;
}
/** A single row-major sprite of equal-duration, equally sized frames. */
export interface VidoPreview {
    src: string;
    frames: number;
    columns: number;
}
export interface VidoOptions extends VidoTheme {
    el: HTMLElement | string;
    video?: HTMLVideoElement;
    src?: string;
    poster?: string;
    preview?: VidoPreview;
    autoplay?: boolean;
    muted?: boolean;
    loop?: boolean;
    playsinline?: boolean;
    lang?: 'zh' | 'en';
    labels?: Partial<Record<keyof typeof strings.en, string>>;
    tracks?: VidoTrack[];
    w?: string | number;
    h?: string | number;
}
type SourceOptions = Pick<VidoOptions, 'poster' | 'preview' | 'tracks'>;
declare const strings: {
    en: {
        player: string;
        play: string;
        pause: string;
        seek: string;
        seekHint: string;
        preview: string;
        mute: string;
        unmute: string;
        volume: string;
        fullscreen: string;
        exitFullscreen: string;
        speed: string;
        captions: string;
        off: string;
        pip: string;
        exitPip: string;
        error: string;
        playDenied: string;
        unavailable: string;
        loading: string;
        retry: string;
        live: string;
    };
    zh: {
        player: string;
        play: string;
        pause: string;
        seek: string;
        seekHint: string;
        preview: string;
        mute: string;
        unmute: string;
        volume: string;
        fullscreen: string;
        exitFullscreen: string;
        speed: string;
        captions: string;
        off: string;
        pip: string;
        exitPip: string;
        error: string;
        playDenied: string;
        unavailable: string;
        loading: string;
        retry: string;
        live: string;
    };
};
/** Enhance a native video. Importing the module is safe during server rendering. */
export declare class Vido {
    readonly el: HTMLElement;
    readonly video: HTMLVideoElement;
    private readonly doc;
    private readonly labels;
    private readonly overrides;
    private readonly timeline;
    private readonly cleanup;
    private readonly shell;
    private readonly surface;
    private readonly seek;
    private readonly volume;
    private readonly playButton;
    private readonly muteButton;
    private readonly fullButton;
    private readonly pipButton;
    private readonly speed;
    private readonly speedMenu;
    private menuObserver?;
    private readonly speedOptions;
    private readonly captions;
    private readonly elapsed;
    private readonly total;
    private readonly status;
    private readonly statusText;
    private readonly retry;
    private readonly marker;
    private readonly markerImage;
    private readonly supplied;
    private readonly placeholder?;
    private readonly originalVideoClass;
    private readonly originalRootAttributes;
    private readonly addedTracks;
    private captionChoice?;
    private destroyed;
    private playRequest;
    private pendingPlay;
    private generation;
    private statusKey;
    constructor(options: VidoOptions);
    get src(): string;
    set src(value: string);
    /** Switch the interface without reloading the media or changing text tracks. */
    setLanguage(lang: 'zh' | 'en'): void;
    /** Supply poster, preview and tracks together. Omit tracks to keep Vido's subtitles or pass { tracks: [] } to clear them. */
    setSource(src: string, posterOrOptions?: string | SourceOptions): void;
    /** Replace media, clearing the old poster and thumbnail sprite. */
    setSource(src: string, poster?: string, preview?: VidoPreview): void;
    setTheme(theme: VidoTheme): void;
    destroy(): void;
    private node;
    private icon;
    private button;
    private range;
    private select;
    private option;
    private on;
    private message;
    private play;
    private toggle;
    private syncProgress;
    private sync;
    private setSpeedMenu;
    private layoutSpeedMenu;
    private label;
    private captionTracks;
    private replaceTracks;
    private syncCaptions;
    private bindEvents;
    private fullscreen;
    private pictureInPicture;
    private exitPresentation;
}
export default Vido;
