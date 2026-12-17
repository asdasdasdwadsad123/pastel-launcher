"""파노라마 JPG 한 장을 런처 배경으로 적용합니다.
사용법:  python make_panorama_js.py  <파노라마.jpg>
  예)    python make_panorama_js.py ../../ui/assets/panorama_alt/baby_blue.jpg
"""
import base64, shutil, sys
from pathlib import Path
src = Path(sys.argv[1]); ui = Path(__file__).resolve().parents[2] / "ui"
if src.resolve() != (ui / "assets" / "panorama.jpg").resolve():
    shutil.copy2(src, ui / "assets" / "panorama.jpg")
b64 = base64.b64encode(src.read_bytes()).decode()
(ui / "panorama.js").write_text('window.PANORAMA_DATA = "data:image/jpeg;base64,' + b64 + '";\n')
print("적용 완료:", src.name)
