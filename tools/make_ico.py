
from PIL import Image
img = Image.open(r"C:\Users\saira\OneDrive\Desktop\MyProps\CSP\apps\web-portal\public\brand\apple-touch-icon.png")
img.save(r"C:\Users\saira\OneDrive\Desktop\MyProps\CSP\apps\web-portal\src\app\favicon.ico", format='ICO', sizes=[(16,16), (32,32), (48,48)])
img.save(r"C:\Users\saira\OneDrive\Desktop\MyProps\CSP\apps\web-portal\public\favicon.ico", format='ICO', sizes=[(16,16), (32,32), (48,48)])
print("Favicon ICO created successfully!")
