// Inline WebVTT keeps the two sample tracks available when opened from disk.
function subtitles(srclang, label, first, second, third) {
  const text = `WEBVTT

00:00.000 --> 00:03.000
${first}

00:03.000 --> 00:06.000
${second}

00:06.000 --> 00:09.300
${third}
`;
  const src = URL.createObjectURL(new Blob([text], { type: 'text/vtt' }));
  return { src, srclang, label };
}
const tracks = [
  subtitles('en', 'English', 'The last train crosses the valley.', 'Its windows glow in the dusk.', 'The moon hangs over the hills.'),
  subtitles('zh', '中文', '末班列车驶过山谷。', '暮色中，车窗亮着暖光。', '一轮明月悬在山间。')
];

const player = new Vido({
  el: '#player',
  lang: 'en',
  muted: true,
  tracks,
  preview: { src: '../docs/media/vido-frames.jpg', frames: 15, columns: 4 }
});
document.getElementById('tools').hidden = false;
if (location.protocol === 'file:') {
  document.getElementById('preview').textContent =
    'Hover or drag to preview a time. For thumbnails, serve the extracted folder over HTTP as shown in the README.';
}
let avatarURL;
document.getElementById('avatar').addEventListener('change', event => {
  const file = event.target.files?.[0];
  if (!file || !file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) return;
  if (avatarURL) URL.revokeObjectURL(avatarURL);
  avatarURL = URL.createObjectURL(file);
  player.setTheme({ avatar: avatarURL });
});
document.getElementById('motion').addEventListener('change', event => player.setTheme({ motion: event.target.checked }));
document.getElementById('reset').addEventListener('click', () => {
  player.setTheme({ avatar: false });
  if (avatarURL) URL.revokeObjectURL(avatarURL);
  avatarURL = undefined;
  document.getElementById('avatar').value = '';
});
window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  player.destroy();
  tracks.forEach(track => URL.revokeObjectURL(track.src));
  if (avatarURL) URL.revokeObjectURL(avatarURL);
});
