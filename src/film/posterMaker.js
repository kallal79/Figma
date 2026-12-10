/**
 * Collectible Framed Poster Generator for "The Last Thought".
 * Composites the live WebGL frame into a framed 1280x880 cinema poster PNG.
 */
export function generateFilmPoster(webglCanvas, chapter) {
  const out = document.createElement('canvas');
  const w = 1280;
  const h = 880;
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');

  // Deep obsidian frame background
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#070812');
  bg.addColorStop(1, '#04040a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Draw centered 16:9 film still inside upper mat
  const frameX = 64;
  const frameY = 56;
  const frameW = w - 128;
  const frameH = 590;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(frameX, frameY, frameW, frameH, 16);
  ctx.clip();

  // Preserve aspect ratio cover-fit
  const srcRatio = webglCanvas.width / Math.max(1, webglCanvas.height);
  const dstRatio = frameW / frameH;
  let drawW = frameW;
  let drawH = frameH;
  let drawX = frameX;
  let drawY = frameY;
  if (srcRatio > dstRatio) {
    drawW = frameH * srcRatio;
    drawX = frameX - (drawW - frameW) * 0.5;
  } else {
    drawH = frameW / srcRatio;
    drawY = frameY - (drawH - frameH) * 0.5;
  }
  ctx.drawImage(webglCanvas, drawX, drawY, drawW, drawH);

  // Subtle bottom fade inside frame
  const vignette = ctx.createLinearGradient(0, frameY + frameH - 140, 0, frameY + frameH);
  vignette.addColorStop(0, 'rgba(5,6,12,0)');
  vignette.addColorStop(1, 'rgba(5,6,12,0.88)');
  ctx.fillStyle = vignette;
  ctx.fillRect(frameX, frameY, frameW, frameH);
  ctx.restore();

  // Golden border around film still
  ctx.strokeStyle = 'rgba(245, 184, 85, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(frameX, frameY, frameW, frameH, 16);
  ctx.stroke();

  // Poster Typography Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f5b855';
  ctx.font = '600 15px Inter, sans-serif';
  ctx.fillText(
    `${chapter.badge}  —  ${chapter.title.toUpperCase()}`,
    w * 0.5,
    frameY + frameH + 46
  );

  ctx.fillStyle = '#fff6e5';
  ctx.font = '500 44px Cinzel, Georgia, serif';
  ctx.fillText('THE LAST THOUGHT', w * 0.5, frameY + frameH + 98);

  ctx.fillStyle = 'rgba(246, 241, 231, 0.8)';
  ctx.font = 'italic 22px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(
    '“Life constantly changes shape, but every experience leaves a mark on the universe.”',
    w * 0.5,
    frameY + frameH + 140
  );

  const dataUrl = out.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `the-last-thought-poster-${chapter.id}.png`;
  link.click();
  return dataUrl;
}

