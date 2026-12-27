import { grade } from "./colorGrade";
import type { Adjustments } from "./photoFilters";

self.onmessage = ({ data }: MessageEvent<{ image: ImageData; adjust: Adjustments }>) => {
  const { image, adjust } = data;
  grade(image.data, image.width, image.height, adjust);
  self.postMessage(image, { transfer: [image.data.buffer] });
};
