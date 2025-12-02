import os
from pathlib import Path

try:
  from PIL import Image, ImageDraw, ImageFilter
except ImportError:
  raise SystemExit("Pillow is required. Install with `pip install pillow`.")


def ensure_dir(path: Path):
  if not path.exists():
    path.mkdir(parents=True, exist_ok=True)


def create_marker(path: Path, base_color, accent_color):
  size = 120
  radius = size // 2
  img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
  draw = ImageDraw.Draw(img)

  gradient = Image.new("RGBA", (size, size), (0, 0, 0, 0))
  grad_draw = ImageDraw.Draw(gradient)
  for i in range(size):
    ratio = i / (size - 1)
    r = int(base_color[0] * (1 - ratio) + accent_color[0] * ratio)
    g = int(base_color[1] * (1 - ratio) + accent_color[1] * ratio)
    b = int(base_color[2] * (1 - ratio) + accent_color[2] * ratio)
    grad_draw.ellipse(
      (4, i, size - 4, i),
      fill=(r, g, b, 255)
    )
  gradient = gradient.filter(ImageFilter.GaussianBlur(1.5))

  glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
  glow_draw = ImageDraw.Draw(glow)
  glow_draw.ellipse((6, 6, size - 6, size - 6), fill=(base_color[0], base_color[1], base_color[2], 80))
  glow = glow.filter(ImageFilter.GaussianBlur(8))

  draw.ellipse((8, 8, size - 8, size - 8), fill=(255, 255, 255, 255))

  combined = Image.alpha_composite(glow, gradient)
  combined = Image.alpha_composite(Image.new("RGBA", (size, size), (0, 0, 0, 0)), combined)

  mask = Image.new("L", (size, size), 0)
  mask_draw = ImageDraw.Draw(mask)
  mask_draw.ellipse((10, 10, size - 10, size - 10), fill=255)

  final_img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
  final_img.paste(combined, (0, 0), mask)

  shine = Image.new("RGBA", (size, size), (255, 255, 255, 0))
  shine_draw = ImageDraw.Draw(shine)
  shine_draw.ellipse((20, 18, size - 40, size // 2), fill=(255, 255, 255, 60))
  shine = shine.filter(ImageFilter.GaussianBlur(4))

  final_img = Image.alpha_composite(final_img, shine)
  final_img.save(path, "PNG")


def main():
  root = Path(__file__).resolve().parents[1]
  assets_dir = root / "assets"
  ensure_dir(assets_dir)

  create_marker(
    assets_dir / "marker-spot.png",
    base_color=(69, 123, 255),
    accent_color=(31, 102, 255),
  )
  create_marker(
    assets_dir / "marker-focus.png",
    base_color=(255, 145, 104),
    accent_color=(255, 92, 70),
  )
  print("Marker icons generated in", assets_dir)


if __name__ == "__main__":
  main()

