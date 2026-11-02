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
public_dir = 'apps/web-portal/public'

# 1. Emblem SVGs
png_to_svg(f'{brand_dir}/authentic_emblem_light.png', f'{brand_dir}/gramdrishti-symbol.svg', 435, 240)
png_to_svg(f'{brand_dir}/authentic_emblem_dark.png', f'{brand_dir}/gramdrishti-symbol-dark.svg', 435, 240)

# 2. Horizontal Logo SVGs
png_to_svg(f'{brand_dir}/authentic_horizontal_light.png', f'{brand_dir}/gramdrishti-logo.svg', 544, 83)
png_to_svg(f'{brand_dir}/authentic_horizontal_dark.png', f'{brand_dir}/gramdrishti-logo-dark.svg', 544, 83)

print('All authentic SVGs updated successfully!')
