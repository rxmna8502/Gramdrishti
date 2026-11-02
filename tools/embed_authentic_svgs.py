import base64
import os

def png_to_svg(png_path, svg_path, w, h):
    with open(png_path, 'rb') as f:
        data = base64.b64encode(f.read()).decode('utf-8')
    svg_content = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">
  <image width="{w}" height="{h}" href="data:image/png;base64,{data}" />
</svg>'''
    with open(svg_path, 'w', encoding='utf-8') as f:
        f.write(svg_content)
    print(f'Wrote {svg_path} ({w}x{h})')

brand_dir = 'apps/web-portal/public/brand'

# 1. Emblem SVGs (4X Retina 1740x968)
png_to_svg(f'{brand_dir}/authentic_emblem_light_4x.png', f'{brand_dir}/gramdrishti-symbol.svg', 1740, 968)
png_to_svg(f'{brand_dir}/authentic_emblem_dark_4x.png', f'{brand_dir}/gramdrishti-symbol-dark.svg', 1740, 968)

# 2. Horizontal Logo SVGs (4X Retina 2041x329)
png_to_svg(f'{brand_dir}/authentic_horizontal_light_4x.png', f'{brand_dir}/gramdrishti-logo.svg', 2041, 329)
png_to_svg(f'{brand_dir}/authentic_horizontal_dark_4x.png', f'{brand_dir}/gramdrishti-logo-dark.svg', 2041, 329)

print('All 4X Retina SVGs updated successfully!')
