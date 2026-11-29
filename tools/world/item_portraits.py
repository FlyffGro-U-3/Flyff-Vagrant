"""Decode the legacy Flyff magenta key before packaging a portrait."""
from PIL import ImageOps

JEWEL_RAMP = {
    'life': ('#593012', '#e8a52a', '#fff3a3'),
    'soul': ('#580e2d', '#e41b65', '#ff9aca'),
    'bless': ('#401869', '#9457df', '#82edff'),
}

def portrait(image, jewel=None):
    rgba = image.convert('RGBA')
    if rgba.getpixel((0, 0)) == (255, 0, 255, 255):
        rgba.putdata([(0, 0, 0, 0) if r > 238 and g < 18 and b > 238 else (r, g, b, a)
                      for r, g, b, a in rgba.getdata()])
    if jewel in JEWEL_RAMP:
        alpha = rgba.getchannel('A')
        light = ImageOps.autocontrast(ImageOps.grayscale(rgba), mask=alpha)
        dark, mid, high = JEWEL_RAMP[jewel]
        rgba = ImageOps.colorize(light, dark, high, mid=mid, midpoint=125)
        rgba.putalpha(alpha)
    return rgba
