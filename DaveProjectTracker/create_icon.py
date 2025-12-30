#!/usr/bin/env python3
from PIL import Image, ImageDraw, ImageFont
import os

# Create a 512x512 image with a blue background
size = 512
img = Image.new('RGB', (size, size), color='#0d6efd')

# Draw text
draw = ImageDraw.Draw(img)

# Try to use a system font
try:
    font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', 200)
except:
    font = ImageFont.load_default()

# Get text size and center it
text = "DPT"
bbox = draw.textbbox((0, 0), text, font=font)
text_width = bbox[2] - bbox[0]
text_height = bbox[3] - bbox[1]
position = ((size - text_width) // 2, (size - text_height) // 2 - 20)

# Draw white text
draw.text(position, text, fill='white', font=font)

# Save as PNG
output_path = '/Users/greaterebiz/Applications/DaveProjectTracker.app/Contents/Resources/icon.png'
img.save(output_path)
print(f"Icon saved to {output_path}")
