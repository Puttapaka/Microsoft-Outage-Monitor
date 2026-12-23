import { useEffect, useRef } from "react";

export default function Landscape() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current!.getContext("2d")!;
    let seed = 113;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const paint = (
      color: string | CanvasGradient,
      x = 0,
      y = 0,
      w = 1400,
      h = 300,
    ) => {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    };
    const gradient = (g: CanvasGradient, ...colors: string[]) => {
      colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
      return g;
    };
    const poly = (color: string | CanvasGradient, ...points: number[]) => {
      c.fillStyle = color;
      c.beginPath();
      for (let i = 0; i < points.length; i += 2)
        c.lineTo(points[i], points[i + 1]);
      c.fill();
    };
    const dot = (
      color: string | CanvasGradient,
      x: number,
      y: number,
      r: number,
    ) => {
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.fill();
    };
    c.scale(2, 2);
    paint(
      gradient(
        c.createLinearGradient(0, 0, 0, 205),
        "#242360",
        "#6749ad",
        "#d269ac",
        "#ff966d",
        "#ffcb85",
      ),
    );
    paint(
      gradient(
        c.createRadialGradient(973, 164, 5, 973, 164, 330),
        "#ffda80",
        "#ff826467",
        "#ff684000",
      ),
    );
    for (let i = 0; i < 560; i++)
      dot(
        "rgba(255,255,255," + rand() * 0.8 + ")",
        rand() * 1400,
        rand() * 135,
        rand() * 0.92,
      );
    for (let i = 0; i < 90; i++) {
      const x = 500 + rand() * 900,
        y = 65 + rand() * 108;
      poly(
        "#ffbeaa23",
        x,
        y,
        x + rand() * 160,
        y - 2,
        x + rand() * 115,
        y + rand() * 3,
      );
    }
    c.shadowBlur = 55;
    c.shadowColor = "#fff294";
    dot(
      gradient(c.createLinearGradient(0, 95, 0, 175), "#fffbe2", "#ffd77c"),
      975,
      144,
      44,
    );
    c.shadowBlur = 0;
    function ridge(
      color: string,
      base: number,
      amp: number,
      phase: number,
      trees = false,
    ) {
      const pts = [0, 300];
      for (let x = 0; x <= 1400; x++) {
        let y =
          base +
          amp *
            (Math.sin(x / 65 + phase) * 0.6 +
              Math.cos(x / 35 + phase) * 0.25 +
              Math.sin(x / 13 + phase) * 0.09 +
              Math.sin(x / 4) * 0.047) +
          rand() * 2;
        pts.push(x, y);
        if (trees && rand() < 0.55) tree(x, y, rand() * 13 + 2, color);
      }
      poly(color, ...pts, 1400, 300);
    }
    function tree(x: number, y: number, h: number, col: string) {
      for (let i = 0; i < 5; i++) {
        const w = h * (0.05 + i * 0.026),
          t = y - h + i * h * 0.15;
        poly(col, x, t, x - w, t + h * 0.37, x + w, t + h * 0.37);
      }
    }
    ridge("#e88386", 163, 31, 1);
    ridge("#b35a91", 176, 36, 1.5);
    ridge("#794593", 190, 31, 2.1);
    paint(
      gradient(
        c.createLinearGradient(0, 200, 0, 300),
        "#ec879a",
        "#784699",
        "#29215e",
      ),
      0,
      203,
    );
    for (let i = 0; i < 1100; i++) {
      let x = rand() * 1400,
        y = 203 + rand() * 92;
      paint(
        Math.abs(x - 970) < rand() * 94 ? "#ffe49785" : "#ffbdcc44",
        x,
        y,
        rand() * 28,
        0.8,
      );
    }
    poly("#523677", 0, 128, 731, 169, 853, 216, 910, 221, 0, 230);
    poly("#392567", 0, 160, 756, 187, 918, 244, 0, 265);
    ridge("#241c50", 280, 44, 3, true);
    const cliff = "#111434";
    poly(
      cliff,
      940,
      300,
      1040,
      245,
      1082,
      217,
      1100,
      187,
      1150,
      185,
      1230,
      159,
      1400,
      117,
      1400,
      300,
    );
    for (let x = 1150; x < 1400; x += 2)
      tree(x, 193 - (x - 1150) * 0.29, rand() * (x - 1150) * 0.25 + 10, cliff);
    for (let x = 510; x < 865; x += 3)
      tree(x, 175 + (x - 510) * 0.35, rand() * 50 + 6, cliff);
    // Lighthouse, lantern and gallery
    const x = 1124;
    c.translate(x, 0);
    poly("#1a1941", -19, 193, -10, 91, 10, 91, 19, 193);
    poly("#ff9974", -19, 193, -10, 91, -5, 91, -9, 193);
    for (let i = 0; i < 3; i++) paint("#ffbe74", -4, 110 + i * 26, 3, 8);
    paint("#181435", -17, 87, 34, 6);
    paint("#ffc178", -10, 67, 20, 20);
    for (let i = -10; i <= 10; i += 5) paint("#321e46", i, 67, 1.5, 20);
    poly("#17153c", -15, 67, 0, 55, 15, 67);
    paint("#17153c", -1, 46, 2, 14);
    dot("#ffad86", 0, 46, 1.7);
    for (let i = -16; i <= 16; i += 4) paint("#181435", i, 80, 1, 8);
    paint("#181435", -16, 80, 33, 1);
    poly(
      gradient(c.createLinearGradient(-420, 0, 0, 0), "#fff4c400", "#fffacd90"),
      -420,
      23,
      0,
      73,
      0,
      79,
      -420,
      108,
    );
    dot(
      gradient(
        c.createRadialGradient(0, 76, 1, 0, 76, 42),
        "#ffffdc",
        "#ffb33355",
        "#ff930000",
      ),
      0,
      76,
      43,
    );
    dot("#fffde2", 0, 76, 5);
    c.translate(-x, 0);
    const img = c.getImageData(0, 0, 2800, 600);
    for (let i = 0; i < img.data.length; i += 4) {
      let n = (rand() - 0.5) * 16;
      for (let j = 0; j < 3; j++) img.data[i + j] += n;
    }
    c.putImageData(img, 0, 0);
    paint(
      gradient(
        c.createLinearGradient(40, 0, 900, 0),
        "#10132d",
        "#15163cf7",
        "#1c1b51c9",
        "#24195300",
      ),
    );
  }, []);
  return (
    <canvas className="landscape" ref={canvas} width="2800" height="600" />
  );
}
