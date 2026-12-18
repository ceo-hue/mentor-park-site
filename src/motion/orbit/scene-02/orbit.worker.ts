import { constellation } from "./constellation";
import { discovery, fieldModels } from "./discovery";
import type { RenderMessage } from "./mobileRenderer";
import { ease, passage } from "./passage";
import { starfield } from "./starfield";

const surface = new OffscreenCanvas(1, 1);
const ctx = surface.getContext("2d")!;
const models = constellation(ctx);
const cloud = discovery(ctx, fieldModels(ctx, models.drawModel));
let orbit: ReturnType<typeof passage>;
let stars: ReturnType<typeof starfield> | undefined;

self.onmessage = ({ data }: MessageEvent<RenderMessage>) => {
  if ("globe" in data) {
    orbit = passage(ctx, data.globe);
    self.postMessage("ready");
    return;
  }
  const { width, height, dpi, w, h, origin, anchors, centers, p, t, advance, factor, tone, px, py } = data;
  if (surface.width !== width || surface.height !== height) {
    surface.width = width;
    surface.height = height;
  }
  ctx.setTransform(dpi, 0, 0, dpi, 0, 0);
  // transferToImageBitmap hands off the previous surface and leaves a blank one.
  stars ??= starfield(ctx, anchors.length);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  stars(p, advance, factor, w, h, t, px, py, origin, anchors, false);
  ctx.restore();
  orbit(w, h, origin, p, t, tone, px, py);
  if (p < .128) models.draw(origin, anchors, t, 1 - ease(.006, .128, p));
  else cloud(w, h, centers, p, t);
  const frame = surface.transferToImageBitmap();
  self.postMessage(frame, { transfer: [frame] });
};
