import cv2
import numpy as np

def mask_to_svg_d(mask, epsilon=1.0, min_area=25):
    contours, hier = cv2.findContours(mask, cv2.RETR_TREE, cv2.CHAIN_APPROX_TC89_KCOS)
    d_list = []
    if hier is None:
        return ""
    
    # Sort contours by area
    valid = []
    for i, c in enumerate(contours):
        area = cv2.contourArea(c)
        if area >= min_area:
            valid.append((i, area, c))
            
    for i, area, c in valid:
        approx = cv2.approxPolyDP(c, epsilon, True)
        pts = approx.reshape(-1, 2)
        if len(pts) < 3:
            continue
        d = f"M {pts[0][0]},{pts[0][1]} " + " ".join([f"L {p[0]},{p[1]}" for p in pts[1:]]) + " Z"
        d_list.append(d)
        
    return " ".join(d_list)

# Load emblem
im = cv2.imread('apps/web-portal/public/brand/gramdrishti-emblem-source.png')
h, w = im.shape[:2]
rgb = cv2.cvtColor(im, cv2.COLOR_BGR2RGB)

# 1. Green elements (#173D32)
# R < 60, G in [35..100], B in [30..90]
green_mask = ((rgb[:, :, 0] < 65) & (rgb[:, :, 1] > 35) & (rgb[:, :, 1] < 105) & (rgb[:, :, 2] > 25) & (rgb[:, :, 2] < 95)).astype(np.uint8) * 255
# Remove isolated noise
kernel = np.ones((2,2), np.uint8)
green_clean = cv2.morphologyEx(green_mask, cv2.MORPH_OPEN, kernel)

# 2. Gold elements (#B7A16A)
# R in [130..220], G in [110..190], B in [50..130]
gold_mask = ((rgb[:, :, 0] > 120) & (rgb[:, :, 0] < 235) & 
             (rgb[:, :, 1] > 100) & (rgb[:, :, 1] < 205) & 
             (rgb[:, :, 2] > 40)  & (rgb[:, :, 2] < 145)).astype(np.uint8) * 255
gold_clean = cv2.morphologyEx(gold_mask, cv2.MORPH_OPEN, kernel)

# 3. White / Light elements (Seedling & Nodes)
# R > 200, G > 200, B > 190
white_mask = ((rgb[:, :, 0] > 195) & (rgb[:, :, 1] > 195) & (rgb[:, :, 2] > 185)).astype(np.uint8) * 255
# We only want white elements inside the iris (x in 200..365, y in 80..220)
iris_white_mask = np.zeros_like(white_mask)
iris_white_mask[70:220, 200:365] = white_mask[70:220, 200:365]
white_clean = cv2.morphologyEx(iris_white_mask, cv2.MORPH_OPEN, kernel)

# Generate paths
green_d = mask_to_svg_d(green_clean, epsilon=0.9, min_area=35)
gold_d = mask_to_svg_d(gold_clean, epsilon=0.9, min_area=20)
white_d = mask_to_svg_d(white_clean, epsilon=0.8, min_area=10)

svg_content = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">
  <defs>
    <linearGradient id="gold-fill" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#D4C28D" />
      <stop offset="50%" stop-color="#B7A16A" />
      <stop offset="100%" stop-color="#9A824A" />
    </linearGradient>
  </defs>
  <path d="{gold_d}" fill="url(#gold-fill)" />
  <path d="{green_d}" fill="#173D32" fill-rule="evenodd" />
  <path d="{white_d}" fill="#FFFFFF" fill-rule="evenodd" />
</svg>'''

with open('apps/web-portal/public/brand/gramdrishti-emblem-vector.svg', 'w') as f:
    f.write(svg_content)

print(f"Generated gramdrishti-emblem-vector.svg ({w}x{h}) successfully!")

