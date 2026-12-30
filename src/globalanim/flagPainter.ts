import type { CountryFillStyle } from "./types";

/**
 * Paint a country's bounding box with either a crisp vector National Flag
 * or a high-contrast geopolitical highlight palette (NATO Blue, Alert Red, etc.).
 * Called inside a canvas clip() of the country's Natural Earth polygon rings!
 */
export function fillCountryPolygon(
  ctx: CanvasRenderingContext2D,
  iso: string,
  style: CountryFillStyle,
  x0: number,
  y0: number,
  w: number,
  h: number,
): void {
  const solidColors: Record<Exclude<CountryFillStyle, "flag">, string> = {
    red: "#dc2626",
    blue: "#1d4ed8",
    emerald: "#059669",
    amber: "#d97706",
    purple: "#7c3aed",
  };

  if (style !== "flag") {
    ctx.fillStyle = solidColors[style];
    ctx.fillRect(x0, y0, w, h);
    // Subtle topographic hatch inside highlighted solid country
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.fillRect(x0, y0, w, h * 0.12);
    return;
  }

  const code = iso.toUpperCase();
  const rw = Math.max(2, w);
  const rh = Math.max(2, h);

  if (code === "US") {
    // 13 Red/White stripes + blue canton
    for (let i = 0; i < 13; i++) {
      ctx.fillStyle = i % 2 === 0 ? "#dc2626" : "#f8fafc";
      ctx.fillRect(x0, y0 + (i * rh) / 13, rw, rh / 13 + 0.5);
    }
    ctx.fillStyle = "#1e3a8a";
    ctx.fillRect(x0, y0, rw * 0.42, rh * (7 / 13));
    ctx.fillStyle = "#ffffff";
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 5; c++) {
        ctx.fillRect(
          x0 + rw * 0.04 + c * (rw * 0.075),
          y0 + rh * 0.05 + r * (rh * 0.11),
          Math.max(1, rw * 0.025),
          Math.max(1, rh * 0.03),
        );
      }
    }
    return;
  }

  if (code === "CU") {
    // 5 Blue/White stripes + red triangle
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 === 0 ? "#1d4ed8" : "#f8fafc";
      ctx.fillRect(x0, y0 + (i * rh) / 5, rw, rh / 5 + 0.6);
    }
    ctx.fillStyle = "#dc2626";
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + rw * 0.46, y0 + rh * 0.5);
    ctx.lineTo(x0, y0 + rh);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(x0 + rw * 0.16, y0 + rh * 0.5, Math.max(1.5, Math.min(rw, rh) * 0.12), 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (code === "PL") {
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(x0, y0, rw, rh * 0.5);
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(x0, y0 + rh * 0.5, rw, rh * 0.5);
    return;
  }

  if (code === "UA") {
    ctx.fillStyle = "#0284c7";
    ctx.fillRect(x0, y0, rw, rh * 0.5);
    ctx.fillStyle = "#facc15";
    ctx.fillRect(x0, y0 + rh * 0.5, rw, rh * 0.5);
    return;
  }

  if (code === "RU") {
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(x0, y0, rw, rh / 3);
    ctx.fillStyle = "#1d4ed8";
    ctx.fillRect(x0, y0 + rh / 3, rw, rh / 3);
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(x0, y0 + (rh * 2) / 3, rw, rh / 3);
    return;
  }

  if (code === "IN") {
    ctx.fillStyle = "#ff9933";
    ctx.fillRect(x0, y0, rw, rh / 3);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x0, y0 + rh / 3, rw, rh / 3);
    ctx.fillStyle = "#138808";
    ctx.fillRect(x0, y0 + (rh * 2) / 3, rw, rh / 3);
    ctx.strokeStyle = "#1e3a8a";
    ctx.lineWidth = Math.max(1, Math.min(rw, rh) * 0.04);
    ctx.beginPath();
    ctx.arc(x0 + rw * 0.5, y0 + rh * 0.5, Math.min(rw, rh) * 0.13, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }

  if (code === "BD") {
    ctx.fillStyle = "#006a4e";
    ctx.fillRect(x0, y0, rw, rh);
    ctx.fillStyle = "#f42a41";
    ctx.beginPath();
    ctx.arc(x0 + rw * 0.46, y0 + rh * 0.5, Math.min(rw, rh) * 0.24, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (code === "IR") {
    ctx.fillStyle = "#16a34a";
    ctx.fillRect(x0, y0, rw, rh / 3);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x0, y0 + rh / 3, rw, rh / 3);
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(x0, y0 + (rh * 2) / 3, rw, rh / 3);
    return;
  }

  if (code === "CN") {
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(x0, y0, rw, rh);
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.arc(x0 + rw * 0.2, y0 + rh * 0.25, Math.min(rw, rh) * 0.12, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (code === "FR" || code === "IT") {
    const c1 = code === "FR" ? "#1d4ed8" : "#16a34a";
    ctx.fillStyle = c1;
    ctx.fillRect(x0, y0, rw / 3, rh);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x0 + rw / 3, y0, rw / 3, rh);
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(x0 + (rw * 2) / 3, y0, rw / 3, rh);
    return;
  }

  if (code === "GB") {
    ctx.fillStyle = "#1e3a8a";
    ctx.fillRect(x0, y0, rw, rh);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x0 + rw * 0.42, y0, rw * 0.16, rh);
    ctx.fillRect(x0, y0 + rh * 0.4, rw, rh * 0.2);
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(x0 + rw * 0.45, y0, rw * 0.1, rh);
    ctx.fillRect(x0, y0 + rh * 0.44, rw, rh * 0.12);
    return;
  }

  if (code === "PK") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x0, y0, rw * 0.28, rh);
    ctx.fillStyle = "#15803d";
    ctx.fillRect(x0 + rw * 0.28, y0, rw * 0.72, rh);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(x0 + rw * 0.64, y0 + rh * 0.5, Math.min(rw, rh) * 0.18, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (code === "IL") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x0, y0, rw, rh);
    ctx.fillStyle = "#1d4ed8";
    ctx.fillRect(x0, y0 + rh * 0.14, rw, rh * 0.16);
    ctx.fillRect(x0, y0 + rh * 0.7, rw, rh * 0.16);
    return;
  }

  // Deterministic vibrant tricolor flag fallback for all remaining 230+ nations
  const palettes = [
    ["#ef4444", "#f8fafc", "#1d4ed8"],
    ["#16a34a", "#facc15", "#dc2626"],
    ["#0284c7", "#ffffff", "#0f766e"],
    ["#f97316", "#ffffff", "#15803d"],
    ["#dc2626", "#facc15", "#111827"],
  ];
  const hash = (code.charCodeAt(0) || 65) + (code.charCodeAt(1) || 66);
  const pal = palettes[hash % palettes.length];
  ctx.fillStyle = pal[0];
  ctx.fillRect(x0, y0, rw, rh / 3);
  ctx.fillStyle = pal[1];
  ctx.fillRect(x0, y0 + rh / 3, rw, rh / 3);
  ctx.fillStyle = pal[2];
  ctx.fillRect(x0, y0 + (rh * 2) / 3, rw, rh / 3);
}
