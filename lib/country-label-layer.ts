import source from "./country-labels.json";

// Arabic names, label positions, and label priority from Natural Earth Admin 0 (1:10m).
export const countries = source.map(([name, lat, lng]) => ({
  name: String(name),
  lat: Number(lat),
  lng: Number(lng),
}));

type Position = { x: number; y: number; priority?: number };
type Label = { name: string; ordinal: number; x: number; y: number };

export function countryLabelLayer(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  let width = 0;
  let height = 0;
  let pixelRatio = 0;
  let fontSize = 0;
  let textWidths: number[] = [];

  return (
    w: number,
    h: number,
    project: (country: (typeof countries)[number], index: number) => Position | null,
    zoom = 1,
  ) => {
    if (!w || !h) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (w !== width || h !== height || ratio !== pixelRatio) {
      width = w;
      height = h;
      pixelRatio = ratio;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }

    const size = Math.min(15, Math.max(11, Math.round(Math.min(width, height) / 52)));
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.font = `700 ${size}px Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    ctx.lineJoin = "round";
    ctx.lineWidth = 3.25;
    ctx.strokeStyle = "#06141d";
    ctx.fillStyle = "#f7f5df";
    if (fontSize !== size) {
      textWidths = countries.map(({ name }) => ctx.measureText(name).width);
      fontSize = size;
    }

    const candidates: (Label & { priority: number })[] = [];
    countries.forEach((country, ordinal) => {
      const point = project(country, ordinal);
      if (!point || point.x < 0 || point.x > width || point.y < 0 || point.y > height) return;
      candidates.push({ ...point, name: country.name, ordinal, priority: point.priority ?? 0 });
    });
    // At close range a country near the center takes precedence over a distant label.
    if (zoom > 1.4) candidates.sort((a, b) => a.priority - b.priority || a.ordinal - b.ordinal);

    const placed: { left: number; right: number; top: number; bottom: number }[] = [];
    for (const { name, ordinal, x, y } of candidates) {
      const half = textWidths[ordinal] / 2 + 3;
      const box = { left: x - half, right: x + half, top: y - size * .7, bottom: y + size * .7 };
      if (box.left < 0 || box.right > width || box.top < 0 || box.bottom > height) continue;
      if (placed.some((other) => box.left < other.right && box.right > other.left &&
        box.top < other.bottom && box.bottom > other.top)) continue;
      ctx.strokeText(name, x, y);
      ctx.fillText(name, x, y);
      placed.push(box);
    }
  };
}
